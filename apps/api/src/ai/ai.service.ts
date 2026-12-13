import Anthropic from '@anthropic-ai/sdk';
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AI_SYSTEM_PROMPT, AI_TOOLS, buildToolPrompt, getAiTool, type AiContextType, type AssessmentQuestion } from '@teacheros/shared';
import { AnalyticsService } from '../analytics/analytics.service';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import type { ChatDto } from './ai.dto';

/** Giá tham khảo (USD / 1 triệu token) để ước tính chi phí và chặn vượt ngân sách. */
const PRICES: Record<string, { in: number; out: number }> = {
  'claude-opus-5-5': { in: 4, out: 20 },
  'claude-sonnet-5-5': { in: 2, out: 10 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
  'claude-fable-5-2': { in: 8, out: 40 },
};
/** Các model nhận tham số `fallbacks` phía máy chủ (khi model chính từ chối, API tự chạy lại trên model dự phòng). */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1']);

const MAX_HISTORY = 30;
const MAX_MESSAGE_CHARS = 24_000;

export interface StreamSink {
  write(event: Record<string, unknown>): void;
  signal: AbortSignal;
}

interface PreparedChat {
  conversationId: string;
  pseudonyms: Record<string, string> | null;
  run: (sink: StreamSink) => Promise<void>;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private client: Anthropic | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private getClient(): Anthropic {
    if (!this.config.ai.enabled) throw new ServiceUnavailableException('Trợ lý AI chưa được bật. Quản trị cần đặt ANTHROPIC_API_KEY trong apps/api/.env.');
    // Khóa đọc từ biến môi trường ANTHROPIC_API_KEY, không bao giờ trả về trình duyệt.
    this.client ??= new Anthropic({ maxRetries: 2, timeout: 5 * 60_000 });
    return this.client;
  }

  // ───────────────────────── Trạng thái & hạn mức ─────────────────────────

  private startOfDay() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private startOfMonth() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }

  async status(user: AuthUser) {
    const [usedToday, month] = await Promise.all([
      this.prisma.aIUsageLog.count({ where: { userId: user.id, createdAt: { gte: this.startOfDay() } } }),
      this.prisma.aIUsageLog.aggregate({ where: { createdAt: { gte: this.startOfMonth() } }, _sum: { costMicroUsd: true } }),
    ]);
    return {
      enabled: this.config.ai.enabled,
      model: this.config.ai.model,
      usedToday,
      dailyLimit: this.config.ai.dailyRequestsPerUser,
      monthCostUsd: Math.round((month._sum.costMicroUsd ?? 0) / 10_000) / 100,
      monthlyBudgetUsd: this.config.ai.monthlyBudgetUsd,
      tools: AI_TOOLS,
    };
  }

  private async assertQuota(user: AuthUser) {
    const s = await this.status(user);
    if (s.usedToday >= s.dailyLimit) throw new HttpException(`Thầy/cô đã dùng hết ${s.dailyLimit} lượt hỏi AI hôm nay. Mai dùng tiếp nhé.`, HttpStatus.TOO_MANY_REQUESTS);
    if (s.monthCostUsd >= s.monthlyBudgetUsd) throw new HttpException('Đã chạm ngân sách AI của tháng này. Quản trị có thể tăng AI_MONTHLY_BUDGET_USD.', HttpStatus.TOO_MANY_REQUESTS);
  }

  // ───────────────────────── Hội thoại ─────────────────────────

  async list(user: AuthUser) {
    return this.prisma.aIConversation.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      select: { id: true, title: true, contextType: true, updatedAt: true },
    });
  }

  private async owned(user: AuthUser, id: string) {
    const c = await this.prisma.aIConversation.findFirst({ where: { id, userId: user.id } });
    if (!c) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    return c;
  }

  async get(user: AuthUser, id: string) {
    const c = await this.owned(user, id);
    const msgs = await this.prisma.aIMessage.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'asc' } });
    let pseudonyms: Record<string, string> = {};
    for (const m of msgs) if (m.role === 'SYSTEM') pseudonyms = { ...pseudonyms, ...this.parseMeta(m.content).pseudonyms };
    return {
      id: c.id,
      title: c.title,
      contextType: c.contextType,
      pseudonyms,
      messages: msgs.filter((m) => m.role !== 'SYSTEM').map((m) => ({ id: m.id, role: m.role, content: this.displayText(m.content), createdAt: m.createdAt })),
    };
  }

  async rename(user: AuthUser, id: string, title: string) {
    await this.owned(user, id);
    await this.prisma.aIConversation.update({ where: { id }, data: { title: title.trim().slice(0, 200) } });
  }

  async remove(user: AuthUser, id: string) {
    await this.owned(user, id);
    await this.prisma.aIConversation.delete({ where: { id } });
  }

  private parseMeta(content: string): { pseudonyms: Record<string, string> } {
    try {
      const j = JSON.parse(content) as { pseudonyms?: Record<string, string> };
      return { pseudonyms: j.pseudonyms ?? {} };
    } catch {
      return { pseudonyms: {} };
    }
  }

  /** Tin nhắn người dùng lưu kèm ngữ cảnh; khi hiển thị chỉ giữ phần yêu cầu. */
  private displayText(content: string): string {
    return content.replace(/<ngu_canh[\s\S]*?<\/ngu_canh>\s*/g, '').trim();
  }

  // ───────────────────────── Ngữ cảnh ─────────────────────────

  private async buildContext(user: AuthUser, type: AiContextType, id: string): Promise<{ text: string; pseudonyms: Record<string, string> | null; label: string }> {
    if (type === 'class') {
      const r = await this.analytics.classReport(user, id); // kiểm tra quyền với lớp
      const pseudonyms: Record<string, string> = {};
      const lines = r.students.map((s, i) => {
        const code = `HS${String(i + 1).padStart(2, '0')}`;
        pseudonyms[code] = s.fullName;
        const parts = [
          s.average !== null ? `ĐTB ${s.average}${s.averageComplete ? '' : ' (tạm)'}` : 'chưa có ĐTB',
          `${s.scores} đầu điểm`,
          s.attendanceRate !== null ? `chuyên cần ${s.attendanceRate}%` : null,
          s.absentUnexcused ? `vắng không phép ${s.absentUnexcused}` : null,
          s.absentExcused ? `vắng có phép ${s.absentExcused}` : null,
          s.missing ? `thiếu ${s.missing} bài` : null,
          s.lateSubmissions ? `nộp muộn ${s.lateSubmissions}` : null,
          s.flags.length ? `cần quan tâm: ${s.flags.join(', ')}` : null,
        ].filter(Boolean);
        return `[${code}] ${parts.join('; ')}`;
      });
      const a = r.assessments.map((x) => `- ${x.title} (${x.kind}): TB ${x.average10 ?? '—'}/10, ${x.graded} bài có điểm, ${x.below5} bài dưới 5`).join('\n');
      const text = `Lớp ${r.class.name} (khối ${r.class.gradeLevel}${r.class.termName ? `, ${r.class.termName}` : ''}), sĩ số ${r.studentCount}.
ĐTB lớp: ${r.summary.classAverage ?? '—'}; chuyên cần ${r.summary.attendanceRate ?? '—'}%; tỉ lệ nộp bài ${r.summary.submissionRate ?? '—'}%.
Các bài có điểm:
${a || '(chưa có)'}
Học sinh (ẩn danh):
${lines.join('\n')}`;
      return { text, pseudonyms, label: `lớp ${r.class.name}` };
    }
    if (type === 'lesson_plan') {
      const p = await this.prisma.lessonPlan.findFirst({
        where: { id, deletedAt: null, ...(user.teacherId ? { teacherId: user.teacherId } : { id: '00000000-0000-0000-0000-000000000000' }) },
        include: { activities: { orderBy: { order: 'asc' } } },
      });
      if (!p) throw new NotFoundException('Không tìm thấy giáo án');
      const acts = p.activities
        .map((a) => `### ${a.title} (${a.phase}, ${a.durationMinutes} phút)\nMục tiêu: ${a.objective ?? ''}\nNội dung: ${a.content ?? ''}\nSản phẩm: ${a.product ?? ''}\nTổ chức: ${a.organization ?? ''}`)
        .join('\n\n');
      const text = `Giáo án: ${p.title} — ${p.subject} lớp ${p.gradeLevel}, ${p.durationMinutes} phút.
Mục tiêu: ${p.objectives ?? ''}\nKiến thức: ${p.knowledge ?? ''}\nNăng lực: ${p.competencies ?? ''}\nPhẩm chất: ${p.qualities ?? ''}\nThiết bị: ${p.equipment ?? ''}
${acts}`;
      return { text: text.slice(0, 20_000), pseudonyms: null, label: `giáo án “${p.title}”` };
    }
    const a = await this.prisma.assignment.findFirst({ where: { id, deletedAt: null, teacherId: user.teacherId ?? '00000000-0000-0000-0000-000000000000' } });
    if (!a) throw new NotFoundException('Không tìm thấy bài kiểm tra');
    const qs = (Array.isArray(a.questionData) ? (a.questionData as unknown as AssessmentQuestion[]) : []).map((q, i) => {
      const L = (k: number) => String.fromCharCode(65 + k);
      switch (q.type) {
        case 'SINGLE_CHOICE':
          return `Câu ${i + 1}. ${q.prompt}\n${q.options.map((o, k) => `${L(k)}. ${o}`).join('\n')}\nĐáp án: ${L(q.answer)}`;
        case 'MULTIPLE_CHOICE':
          return `Câu ${i + 1}. ${q.prompt}\n${q.options.map((o, k) => `${L(k)}. ${o}`).join('\n')}\nĐáp án: ${q.answers.map(L).join(', ')}`;
        case 'TRUE_FALSE':
          return `Câu ${i + 1}. ${q.prompt}\n${q.statements.map((s, k) => `${String.fromCharCode(97 + k)}) ${s.text} [${s.answer ? 'Đ' : 'S'}]`).join('\n')}`;
        case 'FILL_BLANK':
          return `Câu ${i + 1}. ${q.prompt}\n${q.text}`;
        case 'SHORT_ANSWER':
          return `Câu ${i + 1}. ${q.prompt}\nĐáp án: ${q.accepted.join(' | ')}`;
        default:
          return `Câu ${i + 1} [Tự luận]. ${q.prompt}${q.guide ? `\nHướng dẫn chấm: ${q.guide}` : ''}`;
      }
    });
    return { text: `Bài: ${a.title} (${a.assessmentKind ?? 'TX'}, thang ${Number(a.totalPoints)} điểm)\n\n${qs.join('\n\n') || '(chưa có câu hỏi)'}`.slice(0, 20_000), pseudonyms: null, label: `bài “${a.title}”` };
  }

  // ───────────────────────── Gửi tin nhắn (stream) ─────────────────────────

  /** Kiểm tra mọi thứ TRƯỚC khi mở luồng phản hồi (lỗi ở đây trả về JSON như bình thường). */
  async prepare(user: AuthUser, dto: ChatDto): Promise<PreparedChat> {
    if (!user.teacherId) throw new ForbiddenException('Trợ lý AI dành cho giáo viên');
    const client = this.getClient();
    await this.assertQuota(user);

    let request = dto.message?.trim() ?? '';
    if (dto.tool) {
      const tool = getAiTool(dto.tool);
      const built = tool ? buildToolPrompt(tool.id, dto.values ?? {}) : null;
      if (!tool || !built) throw new BadRequestException('Hãy điền đủ các ô bắt buộc của công cụ');
      if (tool.context?.required && !dto.context) throw new BadRequestException(`Công cụ “${tool.label}” cần chọn ${tool.context.type === 'class' ? 'lớp' : 'ngữ cảnh'}`);
      request = request ? `${built}\n\nGhi chú của giáo viên: ${request}` : built;
    }
    if (!request) throw new BadRequestException('Hãy nhập câu hỏi');
    if (request.length > MAX_MESSAGE_CHARS) throw new BadRequestException('Tin nhắn quá dài');

    const ctx = dto.context ? await this.buildContext(user, dto.context.type, dto.context.id) : null;
    const content = ctx ? `<ngu_canh nguon="${ctx.label}">\n${ctx.text}\n</ngu_canh>\n\n${request}` : request;

    const conv = dto.conversationId
      ? await this.owned(user, dto.conversationId)
      : await this.prisma.aIConversation.create({
          data: {
            userId: user.id,
            title: (dto.tool ? `${getAiTool(dto.tool)!.label}: ${String(dto.values?.topic ?? ctx?.label ?? '').slice(0, 80)}` : request.slice(0, 80)).replace(/\s+/g, ' ').trim() || 'Cuộc trò chuyện mới',
            contextType: dto.context?.type ?? null,
            contextId: dto.context?.id ?? null,
          },
        });
    if (ctx?.pseudonyms) await this.prisma.aIMessage.create({ data: { conversationId: conv.id, role: 'SYSTEM', content: JSON.stringify({ pseudonyms: ctx.pseudonyms }) } });

    const history = await this.prisma.aIMessage.findMany({
      where: { conversationId: conv.id, role: { in: ['USER', 'ASSISTANT'] } },
      orderBy: { createdAt: 'desc' },
      take: MAX_HISTORY,
    });
    await this.prisma.aIMessage.create({ data: { conversationId: conv.id, role: 'USER', content } });
    const messages: Anthropic.Beta.BetaMessageParam[] = [];
    for (const m of history.reverse()) {
      const role = m.role === 'USER' ? 'user' : 'assistant';
      // Gộp tin cùng vai liên tiếp (ví dụ lượt trước bị lỗi không có câu trả lời)
      const last = messages[messages.length - 1];
      if (last && last.role === role) last.content = `${String(last.content)}\n\n${m.content}`;
      else messages.push({ role, content: m.content });
    }
    if (messages[0]?.role === 'assistant') messages.shift();
    const last = messages[messages.length - 1];
    if (last?.role === 'user') last.content = `${String(last.content)}\n\n${content}`;
    else messages.push({ role: 'user', content });

    const model = this.config.ai.model;
    const run = async (sink: StreamSink) => {
      let text = '';
      let inputTokens = 0;
      let outputTokens = 0;
      let success = false;
      try {
        const stream = client.beta.messages.stream(
          {
            model,
            max_tokens: 16_000,
            ...(FALLBACK_MODELS.has(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
            output_config: { effort: dto.tool === 'questions' || dto.tool === 'lesson' ? 'medium' : 'low' },
            system: [{ type: 'text', text: AI_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
            messages,
          },
          { signal: sink.signal },
        );
        for await (const ev of stream) {
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
            text += ev.delta.text;
            sink.write({ t: 'delta', v: ev.delta.text });
          }
        }
        const final = await stream.finalMessage();
        inputTokens = (final.usage.input_tokens ?? 0) + (final.usage.cache_creation_input_tokens ?? 0) + (final.usage.cache_read_input_tokens ?? 0);
        outputTokens = final.usage.output_tokens ?? 0;
        if (final.stop_reason === 'refusal') {
          sink.write({ t: 'error', message: 'AI từ chối yêu cầu này. Thầy/cô thử diễn đạt lại nhé.' });
        } else {
          if (final.stop_reason === 'max_tokens') sink.write({ t: 'delta', v: '\n\n_(Câu trả lời dài quá giới hạn và đã bị cắt.)_' });
          success = true;
        }
      } catch (err) {
        if (sink.signal.aborted) {
          if (text) text += '\n\n_(Đã dừng.)_';
        } else {
          this.logger.warn(`AI lỗi: ${(err as Error).message}`);
          sink.write({ t: 'error', message: this.errorMessage(err) });
        }
      } finally {
        if (text) await this.prisma.aIMessage.create({ data: { conversationId: conv.id, role: 'ASSISTANT', content: text } });
        await this.prisma.aIConversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
        const price = PRICES[model] ?? PRICES['claude-opus-5-5'];
        await this.prisma.aIUsageLog.create({
          data: {
            userId: user.id,
            provider: 'anthropic',
            model,
            feature: dto.tool ?? 'chat',
            inputTokens,
            outputTokens,
            costMicroUsd: Math.round(inputTokens * price.in + outputTokens * price.out),
            success,
          },
        });
        sink.write({ t: 'done', conversationId: conv.id });
      }
    };
    return { conversationId: conv.id, pseudonyms: ctx?.pseudonyms ?? null, run };
  }

  private errorMessage(err: unknown): string {
    if (err instanceof Anthropic.AuthenticationError) return 'Khóa API của AI không hợp lệ. Quản trị kiểm tra lại ANTHROPIC_API_KEY.';
    if (err instanceof Anthropic.RateLimitError) return 'AI đang quá tải, thầy/cô thử lại sau ít phút.';
    if (err instanceof Anthropic.BadRequestError) return 'Yêu cầu không hợp lệ với AI (có thể cuộc trò chuyện quá dài). Thầy/cô mở cuộc trò chuyện mới nhé.';
    if (err instanceof Anthropic.APIConnectionError) return 'Không kết nối được tới dịch vụ AI. Kiểm tra mạng của máy chủ.';
    if (err instanceof Anthropic.APIError) return 'Dịch vụ AI đang gặp sự cố, thầy/cô thử lại sau.';
    return 'Có lỗi khi tạo câu trả lời.';
  }
}
