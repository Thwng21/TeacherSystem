'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpenText,
  Check,
  ClipboardCopy,
  FileQuestion,
  Gamepad2,
  KeyRound,
  Lightbulb,
  Megaphone,
  MessageSquarePlus,
  MessagesSquare,
  PenLine,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { AI_CONTEXT_LABELS, AI_TOOLS, parseAssessmentText, revealPseudonyms, splitAnnouncement, type AiContextType, type AiTool } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useCreateAssignment, useAssignments } from '@/features/assignments/api';
import { useClasses } from '@/features/classes/api';
import { useLessonPlans } from '@/features/lesson-plans/api';
import { AnnounceDialog } from '@/features/notifications/notification-ui';
import { ApiError, apiStream } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import { aiKeys, useAiConversation, useAiConversations, useAiStatus, useDeleteConversation, type AiStreamEvent, type ChatInput } from './api';
import { Markdown } from './markdown';

const TOOL_ICON: Record<string, LucideIcon> = {
  questions: FileQuestion,
  lesson: BookOpenText,
  explain: Lightbulb,
  comments: PenLine,
  announcement: Megaphone,
  game: Gamepad2,
};

const TINT: Record<AiTool['tint'], string> = {
  sun: 'bg-sun-100 text-amber-600',
  sky: 'bg-sky-100 text-sky-600',
  coral: 'bg-coral-100 text-coral-600',
  leaf: 'bg-leaf-100 text-leaf-600',
  grape: 'bg-grape-100 text-grape-600',
  teal: 'bg-teal-100 text-teal-600',
};

interface UiMessage {
  key: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  tool?: string;
  error?: string;
  streaming?: boolean;
}

const ANNOUNCE_MARK = 'Soạn một thông báo gửi học sinh';
const QUESTIONS_MARK = 'BẮT BUỘC trình bày đúng mẫu nhập đề';

export function AiAssistantPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const status = useAiStatus();
  const convs = useAiConversations();
  const convId = params.get('c');
  const conv = useAiConversation(convId);
  const del = useDeleteConversation();

  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [pseudonyms, setPseudonyms] = useState<Record<string, string>>({});
  const [showNames, setShowNames] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [toolId, setToolId] = useState<string | null>(params.get('tool'));
  const [values, setValues] = useState<Record<string, string>>({});
  const [ctxType, setCtxType] = useState<AiContextType | ''>(params.get('class') ? 'class' : '');
  const [ctxId, setCtxId] = useState(params.get('class') ?? '');
  const [text, setText] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<{ title: string; body: string; n: number } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const activeConv = useRef<string | null>(convId);

  const tool = AI_TOOLS.find((t) => t.id === toolId) ?? null;

  // Nạp hội thoại đã lưu (không ghi đè khi đang nhận câu trả lời)
  useEffect(() => {
    if (!convId) {
      if (!streaming) {
        setMessages([]);
        setPseudonyms({});
      }
      return;
    }
    if (conv.data && !streaming && conv.data.id === convId) {
      setMessages(conv.data.messages.map((m) => ({ key: m.id, role: m.role, content: m.content })));
      setPseudonyms(conv.data.pseudonyms);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId, conv.data]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  // Giá trị mặc định của ô nhập khi đổi công cụ
  useEffect(() => {
    if (!tool) return;
    setValues(Object.fromEntries(tool.fields.map((f) => [f.name, f.default ?? ''])));
    if (tool.context) setCtxType((t) => t || tool.context!.type);
  }, [tool]);

  const go = (c: string | null) => {
    activeConv.current = c;
    router.replace(c ? `${pathname}?c=${c}` : pathname, { scroll: false });
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (streaming) return;
    const input: ChatInput = { conversationId: activeConv.current ?? undefined };
    let shown = text.trim();
    if (tool) {
      const missing = tool.fields.find((f) => f.required && !values[f.name]?.trim());
      if (missing) return toast.error(`Hãy điền “${missing.label}”`);
      if (tool.context?.required && !(ctxType === tool.context.type && ctxId)) return toast.error(tool.context.type === 'class' ? 'Hãy chọn lớp' : 'Hãy chọn ngữ cảnh');
      input.tool = tool.id;
      input.values = values;
      const main = values.topic || (ctxType === 'class' ? 'lớp đã chọn' : '');
      shown = `**${tool.label}**${main ? ` — ${main}` : ''}${shown ? `\n${shown}` : ''}`;
    }
    if (text.trim()) input.message = text.trim();
    if (!input.tool && !input.message) return;
    if (ctxType && ctxId) input.context = { type: ctxType, id: ctxId };

    const asstKey = `a${Date.now()}`;
    setMessages((m) => [...m, { key: `u${Date.now()}`, role: 'USER', content: shown, tool: tool?.id }, { key: asstKey, role: 'ASSISTANT', content: '', tool: tool?.id, streaming: true }]);
    setText('');
    setToolId(null);
    setStreaming(true);
    const ac = new AbortController();
    abort.current = ac;
    const patch = (fn: (m: UiMessage) => UiMessage) => setMessages((ms) => ms.map((m) => (m.key === asstKey ? fn(m) : m)));
    try {
      await apiStream<AiStreamEvent>(
        '/ai/chat',
        input,
        (ev) => {
          if (ev.t === 'meta') {
            if (ev.pseudonyms) setPseudonyms((p) => ({ ...p, ...ev.pseudonyms }));
            if (activeConv.current !== ev.conversationId) go(ev.conversationId);
          } else if (ev.t === 'delta') patch((m) => ({ ...m, content: m.content + ev.v }));
          else if (ev.t === 'error') patch((m) => ({ ...m, error: ev.message }));
        },
        ac.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof ApiError ? err.message : 'Không gửi được yêu cầu';
        patch((m) => ({ ...m, error: msg }));
      }
    } finally {
      patch((m) => ({ ...m, streaming: false }));
      setStreaming(false);
      abort.current = null;
      void qc.invalidateQueries({ queryKey: aiKeys.list });
      void qc.invalidateQueries({ queryKey: aiKeys.status });
    }
  };

  const newChat = () => {
    if (streaming) abort.current?.abort();
    setToolId(null);
    setCtxType('');
    setCtxId('');
    go(null);
  };

  const s = status.data;
  const disabled = s && !s.enabled;

  return (
    <div>
      <PageHeader
        eyebrow="Đánh giá"
        title={
          <span className="inline-flex items-center gap-2">
            <Sparkles aria-hidden className="size-6 text-grape-600" /> Trợ lý AI
          </span>
        }
        description="Soạn câu hỏi, gợi ý giáo án, giải thích bài khó, viết lời nhận xét… Mọi kết quả là bản nháp — thầy/cô đọc lại trước khi dùng."
        actions={
          <>
            {s?.enabled && (
              <span className="self-center text-[12.5px] text-subtle">
                Hôm nay: <span className="tabular font-medium text-ink">{s.usedToday}</span>/{s.dailyLimit} lượt
              </span>
            )}
            <Button variant="secondary" onClick={newChat}>
              <MessageSquarePlus aria-hidden className="size-4" /> Cuộc trò chuyện mới
            </Button>
          </>
        }
      />

      {status.isError && <ErrorState className="mt-6" error={status.error} onRetry={() => status.refetch()} />}
      {disabled && <SetupNotice />}

      <div className="mt-6 grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Danh sách hội thoại */}
        <aside className="min-w-0">
          <details className="group rounded-sm border border-ivory-300 bg-white lg:open:border-ivory-300" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-[13px] font-semibold text-navy-800 lg:cursor-default">
              <MessagesSquare aria-hidden className="size-4 text-grape-600" /> Đã trò chuyện
              <span className="ml-auto text-[12px] font-normal text-subtle">{convs.data?.length ?? 0}</span>
            </summary>
            <ul className="max-h-[50vh] overflow-y-auto border-t border-ivory-200 lg:max-h-[calc(100vh-280px)]">
              {convs.isPending && <li className="px-3 py-3 text-[13px] text-subtle">Đang tải…</li>}
              {convs.data?.length === 0 && <li className="px-3 py-3 text-[13px] text-subtle">Chưa có cuộc trò chuyện nào.</li>}
              {convs.data?.map((c) => (
                <li key={c.id} className={cn('group/item flex items-center border-b border-ivory-100 last:border-0', c.id === convId && 'bg-grape-100/50')}>
                  <button type="button" className="min-w-0 flex-1 px-3 py-2 text-left" onClick={() => !streaming && go(c.id)} disabled={streaming}>
                    <span className="line-clamp-2 break-words text-[13px] leading-[18px] text-ink">{c.title}</span>
                    <span className="text-[11px] text-subtle" suppressHydrationWarning>
                      {relativeTime(c.updatedAt)}
                    </span>
                  </button>
                  <button type="button" aria-label="Xóa cuộc trò chuyện" onClick={() => setConfirmDel(c.id)} className="mr-1 rounded-xs p-1.5 text-subtle opacity-60 hover:text-critical group-hover/item:opacity-100">
                    <Trash2 aria-hidden className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </details>
          <p className="mt-3 flex gap-1.5 text-[11.5px] leading-4 text-subtle">
            <ShieldCheck aria-hidden className="size-3.5 shrink-0 text-leaf-600" />
            Tên học sinh không được gửi cho AI: hệ thống thay bằng mã [HS01]… và chỉ hiện lại tên trên máy của thầy/cô.
          </p>
        </aside>

        {/* Khung chính */}
        <section className="min-w-0 rounded-sm border border-ivory-300 bg-white">
          <div className="min-h-[320px] px-4 py-4 md:px-6">
            {convId && conv.isPending && <ListSkeleton rows={4} />}
            {!messages.length && !(convId && conv.isPending) && <ToolGrid active={toolId} onPick={(id) => setToolId(id === toolId ? null : id)} />}
            {messages.length > 0 && (
              <div className="space-y-5">
                {Object.keys(pseudonyms).length > 0 && (
                  <label className="flex items-center gap-2 text-[12.5px] text-muted">
                    <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} /> Hiện tên thật thay cho mã [HSxx]
                  </label>
                )}
                {messages.map((m, idx) => (
                  <Bubble
                    key={m.key}
                    m={m}
                    names={showNames ? pseudonyms : {}}
                    prev={messages[idx - 1]}
                    title={conv.data?.title}
                    onAnnounce={(t, b) => setAnnounce({ title: t, body: b, n: Date.now() })}
                  />
                ))}
              </div>
            )}
            <div ref={bottom} />
          </div>

          {/* Soạn yêu cầu */}
          <form onSubmit={send} className="border-t border-ivory-200 bg-ivory-50/60 px-4 py-3 md:px-6">
            {messages.length > 0 && !tool && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {AI_TOOLS.map((t) => {
                  const Icon = TOOL_ICON[t.id] ?? Sparkles;
                  return (
                    <button key={t.id} type="button" onClick={() => setToolId(t.id)} className="inline-flex items-center gap-1 rounded-full border border-ivory-300 bg-white px-2.5 py-1 text-[12px] hover:border-navy-300">
                      <Icon aria-hidden className="size-3.5 text-subtle" /> {t.label}
                    </button>
                  );
                })}
              </div>
            )}
            {tool && <ToolForm tool={tool} values={values} onChange={setValues} onClose={() => setToolId(null)} />}
            <ContextPicker type={ctxType} id={ctxId} onType={(t) => { setCtxType(t); setCtxId(''); }} onId={setCtxId} />
            <div className="mt-2 flex items-end gap-2">
              <Textarea
                aria-label="Câu hỏi cho trợ lý"
                value={text}
                rows={2}
                maxLength={12000}
                disabled={disabled || streaming}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={tool ? 'Ghi chú thêm (không bắt buộc)…' : 'Hỏi bất cứ điều gì về soạn giảng… (Enter để gửi, Shift+Enter xuống dòng)'}
                className="min-h-[52px] flex-1 resize-y"
              />
              {streaming ? (
                <Button type="button" variant="secondary" onClick={() => abort.current?.abort()} aria-label="Dừng">
                  <Square aria-hidden className="size-4" /> Dừng
                </Button>
              ) : (
                <Button type="submit" disabled={disabled || (!tool && !text.trim())} aria-label="Gửi">
                  <Send aria-hidden className="size-4" /> {tool ? 'Tạo' : 'Gửi'}
                </Button>
              )}
            </div>
            {disabled && (
              <p role="status" className="mt-2 rounded-xs border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                Nút {tool ? '“Tạo”' : '“Gửi”'} đang khóa vì trợ lý AI chưa được bật trên máy chủ: cần thêm khóa Claude API (
                <code className="font-mono text-[12px]">ANTHROPIC_API_KEY</code>) vào file <code className="font-mono text-[12px]">apps/api/.env</code> rồi khởi động lại API.
              </p>
            )}
          </form>
        </section>
      </div>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title="Xóa cuộc trò chuyện?"
        description="Toàn bộ tin nhắn của cuộc trò chuyện này sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa"
        tone="danger"
        loading={del.isPending}
        onConfirm={() =>
          confirmDel &&
          del.mutate(confirmDel, {
            onSuccess: () => {
              if (confirmDel === convId) newChat();
              setConfirmDel(null);
            },
          })
        }
      />
      {announce && <AnnounceDialog key={announce.n} open onClose={() => setAnnounce(null)} initial={announce} />}
    </div>
  );
}

function SetupNotice() {
  return (
    <div className="mt-6 flex gap-3 rounded-sm border border-amber-600/30 bg-amber-100/50 p-4 text-[13.5px]">
      <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <p className="font-semibold text-ink">Trợ lý AI chưa được bật trên máy chủ</p>
        <p className="mt-1 text-muted">
          Quản trị thêm khóa Claude API vào <code className="rounded bg-white px-1">apps/api/.env</code>:{' '}
          <code className="break-all rounded bg-white px-1">ANTHROPIC_API_KEY=sk-ant-…</code> rồi khởi động lại API. Có thể chỉnh{' '}
          <code className="rounded bg-white px-1">AI_DAILY_REQUESTS_PER_USER</code> và <code className="rounded bg-white px-1">AI_MONTHLY_BUDGET_USD</code> để giới hạn chi phí.
        </p>
      </div>
    </div>
  );
}

function ToolGrid({ active, onPick }: { active: string | null; onPick: (id: string) => void }) {
  return (
    <div>
      <p className="mb-3 text-[13.5px] text-muted">Chọn một công cụ để bắt đầu nhanh, hoặc gõ câu hỏi tự do ở ô bên dưới.</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {AI_TOOLS.map((t) => {
          const Icon = TOOL_ICON[t.id] ?? Sparkles;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t.id)}
              aria-pressed={active === t.id}
              className={cn('flex gap-3 rounded-sm border bg-white p-3 text-left transition-colors hover:border-navy-300', active === t.id ? 'border-navy-700 ring-2 ring-navy-100' : 'border-ivory-300')}
            >
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', TINT[t.tint])}>
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{t.label}</span>
                <span className="mt-0.5 block text-[12.5px] leading-[18px] text-muted">{t.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ToolForm({ tool, values, onChange, onClose }: { tool: AiTool; values: Record<string, string>; onChange: (v: Record<string, string>) => void; onClose: () => void }) {
  const set = (k: string, v: string) => onChange({ ...values, [k]: v });
  return (
    <div className="mb-2 rounded-sm border border-ivory-300 bg-white p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className={cn('grid size-7 place-items-center rounded-full', TINT[tool.tint])}>
          <Sparkles aria-hidden className="size-3.5" />
        </span>
        <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{tool.label}</p>
        <button type="button" onClick={onClose} className="text-[12px] text-subtle hover:text-ink">
          Bỏ công cụ
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {tool.fields.map((f) => (
          <Field key={f.name} label={f.label} required={f.required} className={f.kind === 'textarea' ? 'sm:col-span-2' : undefined}>
            {(p) =>
              f.kind === 'select' ? (
                <Select {...p} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
                  {f.options!.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </Select>
              ) : f.kind === 'textarea' ? (
                <Textarea {...p} rows={2} className="min-h-14" value={values[f.name] ?? ''} placeholder={f.placeholder} maxLength={1500} onChange={(e) => set(f.name, e.target.value)} />
              ) : (
                <Input
                  {...p}
                  type={f.kind === 'number' ? 'number' : 'text'}
                  min={f.min}
                  max={f.max}
                  value={values[f.name] ?? ''}
                  placeholder={f.placeholder}
                  maxLength={200}
                  onChange={(e) => set(f.name, e.target.value)}
                />
              )
            }
          </Field>
        ))}
      </div>
    </div>
  );
}

function ContextPicker({ type, id, onType, onId }: { type: AiContextType | ''; id: string; onType: (t: AiContextType | '') => void; onId: (id: string) => void }) {
  const classes = useClasses();
  const plans = useLessonPlans();
  const assignments = useAssignments();
  const options = useMemo(() => {
    if (type === 'class') return (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent).map((c) => ({ id: c.id, label: `Lớp ${c.name}` }));
    if (type === 'lesson_plan') return (plans.data ?? []).map((p) => ({ id: p.id, label: p.title }));
    if (type === 'assignment') return (assignments.data ?? []).map((a) => ({ id: a.id, label: a.title }));
    return [];
  }, [type, classes.data, plans.data, assignments.data]);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
      <span className="text-subtle">Ngữ cảnh:</span>
      <Select aria-label="Loại ngữ cảnh" className="!h-8 w-auto text-[12.5px]" value={type} onChange={(e) => onType(e.target.value as AiContextType | '')}>
        <option value="">Không dùng</option>
        {(Object.keys(AI_CONTEXT_LABELS) as AiContextType[]).map((k) => (
          <option key={k} value={k}>
            {AI_CONTEXT_LABELS[k]}
          </option>
        ))}
      </Select>
      {type && (
        <Select aria-label="Chọn mục" className="!h-8 w-auto min-w-0 max-w-full flex-1 text-[12.5px] sm:max-w-xs" value={id} onChange={(e) => onId(e.target.value)}>
          <option value="">— Chọn —</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}

function Bubble({ m, names, prev, title, onAnnounce }: { m: UiMessage; names: Record<string, string>; prev?: UiMessage; title?: string; onAnnounce: (title: string, body: string) => void }) {
  const router = useRouter();
  const create = useCreateAssignment();
  const [copied, setCopied] = useState(false);
  const [expand, setExpand] = useState(false);
  const content = revealPseudonyms(m.content, names);

  if (m.role === 'USER') {
    const long = content.length > 280;
    return (
      <div className="flex justify-end">
        <div className="max-w-[90%] rounded-sm rounded-br-none bg-navy-900 px-3.5 py-2 text-[13.5px] text-ivory-50 sm:max-w-[80%]">
          <div className={cn('whitespace-pre-line break-words', long && !expand && 'line-clamp-4')}>{content.replace(/\*\*/g, '')}</div>
          {long && (
            <button type="button" className="mt-1 text-[12px] text-navy-100 underline" onClick={() => setExpand((x) => !x)}>
              {expand ? 'Thu gọn' : 'Xem yêu cầu đầy đủ'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const isQuestions = m.tool === 'questions' || !!prev?.content.includes(QUESTIONS_MARK) || prev?.content.startsWith('**Soạn câu hỏi');
  const isAnnounce = m.tool === 'announcement' || !!prev?.content.includes(ANNOUNCE_MARK) || prev?.content.startsWith('**Soạn thông báo');
  const done = !m.streaming && !!m.content;

  const toAssessment = () => {
    const r = parseAssessmentText(m.content);
    if (!r.questions.length) return toast.error('Không đọc được câu hỏi nào từ câu trả lời này');
    create.mutate(
      { title: (r.title || title || 'Câu hỏi do AI gợi ý').slice(0, 200), mode: 'ONLINE', assessmentKind: 'TX', questions: r.questions },
      {
        onSuccess: (a) => {
          toast.success(`Đã tạo bài nháp với ${r.questions.length} câu${r.warnings.length ? ` (${r.warnings.length} lưu ý)` : ''}`);
          router.push(`/teacher/assignments/${a.id}`);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Không tạo được bài'),
      },
    );
  };

  return (
    <div className="flex gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-grape-100 text-grape-600">
        <Sparkles aria-hidden className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        {m.content ? <Markdown text={content} /> : m.streaming ? <TypingDots /> : null}
        {m.streaming && m.content && <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-grape-600 align-middle" />}
        {m.error && (
          <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {m.error}
          </p>
        )}
        {done && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void navigator.clipboard.writeText(content).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? <Check aria-hidden className="size-4 text-leaf-600" /> : <ClipboardCopy aria-hidden className="size-4" />} {copied ? 'Đã chép' : 'Chép'}
            </Button>
            {isQuestions && (
              <Button size="sm" variant="secondary" onClick={toAssessment} loading={create.isPending}>
                <FileQuestion aria-hidden className="size-4" /> Tạo bài kiểm tra nháp
              </Button>
            )}
            {isAnnounce && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const a = splitAnnouncement(m.content);
                  onAnnounce(a.title, a.body);
                }}
              >
                <Megaphone aria-hidden className="size-4" /> Gửi thành thông báo lớp
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-2" aria-label="Đang soạn câu trả lời">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-2 animate-bounce rounded-full bg-grape-600/70" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </span>
  );
}
