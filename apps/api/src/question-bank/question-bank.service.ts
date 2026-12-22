import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  bankFingerprint,
  matrixOrder,
  pickByMatrix,
  QUESTION_TYPE_INFO,
  roundScore,
  toBankContent,
  validateMatrix,
  validateQuestions,
  type AssessmentQuestion,
  type AssessmentQuestionType,
  type BankLevel,
  type MatrixCell,
} from '@teacheros/shared';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import type { AddBankDto, BankMetaDto, BankQueryDto, BulkBankDto, CreateFromMatrixDto, MatrixDto, RenameTopicDto, UpdateBankDto } from './question-bank.dto';

const hashOf = (q: AssessmentQuestion) => createHash('sha256').update(bankFingerprint(q)).digest('hex');
const newQid = () => `b${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;

interface UseStat {
  seen: number;
  /** Tỉ lệ điểm đạt trung bình, 0–100 */
  rate: number;
}

@Injectable()
export class QuestionBankService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentsService,
    private readonly audit: AuditService,
  ) {}

  private owner(user: AuthUser): string {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên có ngân hàng câu hỏi');
    return user.teacherId;
  }

  private where(user: AuthUser, q: BankQueryDto): Prisma.QuestionWhereInput {
    return {
      ownerTeacherId: this.owner(user),
      deletedAt: null,
      type: q.type,
      level: q.level,
      gradeLevel: q.gradeLevel,
      subject: q.subject || undefined,
      topic: q.topic === '-' ? null : q.topic || undefined,
      ...(q.tag ? { tags: { has: q.tag } } : {}),
      ...(q.search ? { prompt: { contains: q.search, mode: 'insensitive' as const } } : {}),
    };
  }

  async list(user: AuthUser, q: BankQueryDto) {
    const where = this.where(user, q);
    const orderBy: Prisma.QuestionOrderByWithRelationInput[] =
      q.sort === 'used' ? [{ usedCount: 'desc' }, { id: 'asc' }] : q.sort === 'unused' ? [{ usedCount: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] : [{ createdAt: 'desc' }, { id: 'asc' }];
    const [total, rows] = await this.prisma.$transaction([this.prisma.question.count({ where }), this.prisma.question.findMany({ where, orderBy, ...skipTake(q) })]);
    const stats = await this.useStats(user, rows.map((r) => r.id));
    return paginate(
      rows.map((r) => this.view(r, stats.get(r.id))),
      total,
      q,
    );
  }

  private view(r: Prisma.QuestionGetPayload<object>, stat?: UseStat) {
    return {
      id: r.id,
      question: { ...(r.data as unknown as AssessmentQuestion), id: r.id },
      type: r.type as AssessmentQuestionType,
      level: r.level as BankLevel,
      gradeLevel: r.gradeLevel,
      topic: r.topic,
      subject: r.subject,
      tags: r.tags,
      source: r.source,
      usedCount: r.usedCount,
      lastUsedAt: r.lastUsedAt,
      createdAt: r.createdAt,
      seen: stat?.seen ?? 0,
      rate: stat?.rate ?? null,
    };
  }

  /** Độ khó thực tế: tỉ lệ điểm đạt của câu trong lượt làm đầu tiên của từng học sinh, qua mọi đề đã dùng câu đó. */
  private async useStats(user: AuthUser, ids: string[]): Promise<Map<string, UseStat>> {
    const out = new Map<string, UseStat>();
    if (!ids.length) return out;
    const used = await this.prisma.$queryRaw<{ id: string; qid: string; bankId: string }[]>`
      SELECT a.id::text AS id, e->>'id' AS qid, e->>'bankId' AS "bankId"
      FROM assignments a CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(a.questions) = 'array' THEN a.questions ELSE '[]'::jsonb END) e
      WHERE a."teacherId" = ${this.owner(user)}::uuid AND a."deletedAt" IS NULL AND e->>'bankId' = ANY(${ids})`;
    if (!used.length) return out;
    const subs = await this.prisma.submission.findMany({
      where: { assignmentId: { in: [...new Set(used.map((u) => u.id))] }, status: { not: 'IN_PROGRESS' }, attemptNo: 1 },
      select: { assignmentId: true, result: true },
    });
    const sums = new Map<string, { seen: number; sum: number }>();
    for (const s of subs) {
      const items = (s.result as { items?: Record<string, { auto: number | null; manual?: number | null; max: number }> } | null)?.items;
      if (!items) continue;
      for (const u of used) {
        const it = u.id === s.assignmentId ? items[u.qid] : undefined;
        const v = it?.manual ?? it?.auto;
        if (!it || v === null || v === undefined || !(it.max > 0)) continue;
        const x = sums.get(u.bankId) ?? { seen: 0, sum: 0 };
        x.seen++;
        x.sum += v / it.max;
        sums.set(u.bankId, x);
      }
    }
    for (const [k, v] of sums) out.set(k, { seen: v.seen, rate: Math.round((v.sum / v.seen) * 100) });
    return out;
  }

  /** Số câu theo khối, chủ đề, dạng, mức độ — cho bộ lọc và bảng ma trận. */
  async facets(user: AuthUser) {
    const base = { ownerTeacherId: this.owner(user), deletedAt: null };
    const [groups, tags] = await this.prisma.$transaction([
      this.prisma.question.groupBy({ by: ['subject', 'gradeLevel', 'topic', 'type', 'level'], where: base, _count: { _all: true }, orderBy: { topic: 'asc' } }),
      this.prisma.$queryRaw<{ tag: string; count: number }[]>`
        SELECT t AS tag, count(*)::int AS count FROM questions q, unnest(q.tags) t
        WHERE q."ownerTeacherId" = ${base.ownerTeacherId}::uuid AND q."deletedAt" IS NULL GROUP BY t ORDER BY 2 DESC, 1 LIMIT 40`,
    ]);
    return {
      cells: groups.map((g) => ({ subject: g.subject, gradeLevel: g.gradeLevel, topic: g.topic, type: g.type as AssessmentQuestionType, level: g.level as BankLevel, count: (g._count as { _all: number })._all })),
      tags,
    };
  }

  private assertQuestions(qs: unknown[]) {
    const errors = validateQuestions(qs);
    if (errors.length) throw new BadRequestException(errors.slice(0, 10));
  }

  /** Thêm câu; câu trùng nội dung với câu đã có (hoặc trùng nhau trong cùng lượt) được bỏ qua và báo lại. */
  async add(user: AuthUser, dto: AddBankDto, meta: RequestMeta) {
    const ownerTeacherId = this.owner(user);
    // Câu khung chưa soạn không đưa vào ngân hàng
    const incoming = (dto.questions as AssessmentQuestion[]).filter((q) => !q?.draft);
    if (!incoming.length) throw new BadRequestException('Các câu đã chọn đều là câu khung chưa soạn nội dung');
    this.assertQuestions(incoming.map((q, i) => ({ ...q, id: `n${i}` })));
    const items = incoming.map((q) => ({ content: toBankContent(q), hash: hashOf(q) }));
    const existing = new Set(
      (await this.prisma.question.findMany({ where: { ownerTeacherId, deletedAt: null, contentHash: { in: items.map((x) => x.hash) } }, select: { contentHash: true } })).map((x) => x.contentHash),
    );
    const fresh: typeof items = [];
    for (const it of items) {
      if (existing.has(it.hash)) continue;
      existing.add(it.hash);
      fresh.push(it);
    }
    if (fresh.length) {
      await this.prisma.question.createMany({
        data: fresh.map(({ content, hash }) => ({ id: randomUUID(), ownerTeacherId, contentHash: hash, source: dto.source || null, ...this.columns(content), ...this.meta(dto) })),
      });
      await this.audit.log({ actorId: user.id, action: 'bank.add', entityType: 'question', metadata: { added: fresh.length }, ip: meta.ip });
    }
    return { added: fresh.length, duplicates: items.length - fresh.length, drafts: dto.questions.length - incoming.length };
  }

  private columns(q: AssessmentQuestion) {
    const text = q.type === 'FILL_BLANK' ? `${q.prompt} ${q.text}` : q.prompt;
    return { type: q.type, prompt: text, explanation: q.explain ?? null, defaultPoints: q.points, data: { ...q, id: '' } as unknown as Prisma.InputJsonValue };
  }

  private meta(dto: BankMetaDto) {
    return { level: dto.level, gradeLevel: dto.gradeLevel, topic: dto.topic, subject: dto.subject, tags: dto.tags };
  }

  private async getOwned(user: AuthUser, id: string) {
    const q = await this.prisma.question.findFirst({ where: { id, ownerTeacherId: this.owner(user), deletedAt: null } });
    if (!q) throw new NotFoundException('Không tìm thấy câu hỏi');
    return q;
  }

  async update(user: AuthUser, id: string, dto: UpdateBankDto) {
    await this.getOwned(user, id);
    let content = {};
    if (dto.question) {
      const q = dto.question as unknown as AssessmentQuestion;
      this.assertQuestions([{ ...q, id: 'x' }]);
      const hash = hashOf(q);
      const same = await this.prisma.question.findFirst({ where: { ownerTeacherId: this.owner(user), deletedAt: null, contentHash: hash, id: { not: id } }, select: { id: true } });
      if (same) throw new BadRequestException('Ngân hàng đã có một câu giống hệt nội dung này');
      content = { ...this.columns(toBankContent(q)), contentHash: hash };
    }
    const r = await this.prisma.question.update({ where: { id }, data: { ...content, ...this.meta(dto) } });
    return this.view(r, (await this.useStats(user, [id])).get(id));
  }

  async bulk(user: AuthUser, dto: BulkBankDto, meta: RequestMeta) {
    const where = { id: { in: dto.ids }, ownerTeacherId: this.owner(user), deletedAt: null };
    if (dto.remove) {
      const r = await this.prisma.question.updateMany({ where, data: { deletedAt: new Date() } });
      await this.audit.log({ actorId: user.id, action: 'bank.delete', entityType: 'question', metadata: { count: r.count }, ip: meta.ip });
      return { count: r.count };
    }
    const data = this.meta(dto);
    let count = 0;
    if (Object.values(data).some((v) => v !== undefined)) count = (await this.prisma.question.updateMany({ where, data })).count;
    if (dto.addTags?.length) {
      const rows = await this.prisma.question.findMany({ where, select: { id: true, tags: true } });
      await this.prisma.$transaction(rows.map((r) => this.prisma.question.update({ where: { id: r.id }, data: { tags: [...new Set([...r.tags, ...dto.addTags!])].slice(0, 10) } })));
      count = rows.length;
    }
    return { count };
  }

  /** Khôi phục các câu vừa xóa (nút Hoàn tác). */
  async restore(user: AuthUser, ids: string[]) {
    const r = await this.prisma.question.updateMany({ where: { id: { in: ids }, ownerTeacherId: this.owner(user), deletedAt: { gt: new Date(Date.now() - 24 * 3600 * 1000) } }, data: { deletedAt: null } });
    return { count: r.count };
  }

  async renameTopic(user: AuthUser, dto: RenameTopicDto) {
    const r = await this.prisma.question.updateMany({ where: { ownerTeacherId: this.owner(user), deletedAt: null, topic: dto.from, gradeLevel: dto.gradeLevel }, data: { topic: dto.to } });
    return { count: r.count };
  }

  // ───────────────────────── Đưa câu vào đề ─────────────────────────

  /** Bản sao câu để chèn vào đề (mã câu mới, giữ liên kết bankId); ghi nhận lượt dùng. */
  async take(user: AuthUser, ids: string[]): Promise<AssessmentQuestion[]> {
    const ownerTeacherId = this.owner(user);
    const rows = await this.prisma.question.findMany({ where: { id: { in: ids }, ownerTeacherId, deletedAt: null } });
    const by = new Map(rows.map((r) => [r.id, r]));
    const list = [...new Set(ids)].flatMap((id) => (by.has(id) ? [by.get(id)!] : []));
    if (!list.length) throw new NotFoundException('Không tìm thấy câu hỏi đã chọn');
    await this.prisma.question.updateMany({ where: { id: { in: list.map((r) => r.id) } }, data: { usedCount: { increment: 1 }, lastUsedAt: new Date() } });
    return list.map((r) => ({ ...(r.data as unknown as AssessmentQuestion), id: newQid(), points: Number(r.defaultPoints), bankId: r.id }));
  }

  private async pick(user: AuthUser, dto: MatrixDto) {
    const errors = validateMatrix(dto.cells);
    if (errors.length) throw new BadRequestException(errors.slice(0, 10));
    const cells = dto.cells as MatrixCell[];
    const pool = await this.prisma.question.findMany({
      where: { ownerTeacherId: this.owner(user), deletedAt: null, gradeLevel: dto.gradeLevel, subject: dto.subject || undefined, type: { in: [...new Set(cells.map((c) => c.type))] } },
      select: { id: true, type: true, topic: true, level: true, usedCount: true },
      orderBy: { id: 'asc' },
    });
    const seed = dto.seed || randomBytes(6).toString('hex');
    const r = pickByMatrix(pool.map((p) => ({ ...p, type: p.type as AssessmentQuestionType, level: p.level as BankLevel })), cells, seed);
    return { cells, seed, ...r };
  }

  /** Xem trước: ô nào thiếu câu, và các câu sẽ được rút. */
  async preview(user: AuthUser, dto: MatrixDto) {
    const { picked, shortages, seed } = await this.pick(user, dto);
    const rows = await this.prisma.question.findMany({ where: { id: { in: picked.flat() } } });
    const by = new Map(rows.map((r) => [r.id, r]));
    return { seed, shortages, picked: picked.map((ids) => ids.map((id) => this.view(by.get(id)!))) };
  }

  async createExam(user: AuthUser, dto: CreateFromMatrixDto, meta: RequestMeta) {
    const { cells, picked, shortages } = await this.pick(user, dto);
    if (shortages.length) {
      throw new BadRequestException(
        shortages.slice(0, 6).map((s) => `Dòng ${s.cell + 1} (${QUESTION_TYPE_INFO[cells[s.cell].type].short}): cần ${s.need} câu, ngân hàng chỉ còn ${s.have}`),
      );
    }
    const order = matrixOrder(cells);
    const points = new Map(order.flatMap((i) => picked[i].map((id) => [id, cells[i].points] as const)));
    const questions = (await this.take(user, [...points.keys()])).map((q) => ({ ...q, points: points.get(q.bankId!)! }));
    const total = roundScore(questions.reduce((t, q) => t + q.points, 0));
    return this.assignments.create(
      user,
      { title: dto.title, mode: dto.mode, assessmentKind: dto.assessmentKind, timeLimitMinutes: dto.mode === 'ONLINE' ? dto.timeLimitMinutes : undefined, totalPoints: dto.totalPoints ?? total, questions },
      meta,
    );
  }
}
