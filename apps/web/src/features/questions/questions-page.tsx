'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, ExternalLink, MessagesSquare, Search, Send, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useQuestionInbox, useRemoveMessage, useReply, useSetPublic, useThread, type QuestionThread } from '@/features/assignments/extras-api';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';

const QUICK = ['Em đọc lại đề và thử thêm một lần nữa nhé.', 'Em xem lại phần lý thuyết của bài này trong sách.', 'Đúng rồi, em làm tốt lắm.', 'Thầy cô sẽ giải thích ở tiết học tới.'];
const keyOf = (t: { assignmentId: string; studentId: string }) => `${t.assignmentId}.${t.studentId}`;

export function QuestionsPage() {
  const q = useQuestionInbox();
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<'waiting' | 'all'>('all');
  const [work, setWork] = useState('');
  const [find, setFind] = useState('');
  const current = params.get('thread');
  const [assignmentId, studentId] = current?.split('.') ?? [];
  const open = (key: string | null) => router.replace(key ? `/teacher/questions?thread=${key}` : '/teacher/questions', { scroll: false });

  const threads = useMemo(() => q.data?.threads ?? [], [q.data]);
  const works = [...new Map(threads.map((t) => [t.assignmentId, t.title])).entries()];
  const word = find.trim().toLowerCase();
  const shown = threads.filter(
    (t) => (tab === 'all' || t.waiting) && (!work || t.assignmentId === work) && (!word || `${t.student} ${t.title} ${t.className} ${t.last.body}`.toLowerCase().includes(word)),
  );

  return (
    <div>
      <PageHeader
        eyebrow="Liên lạc"
        title="Hỏi đáp"
        description="Câu hỏi học sinh gửi dưới từng bài tập. Trả lời riêng cho một em, hoặc cho cả lớp cùng xem mà không hiện tên người hỏi."
      />
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {q.isSuccess && !threads.length && !current && (
        <EmptyState
          className="mt-8"
          icon={<MessagesSquare aria-hidden />}
          title="Chưa có câu hỏi nào"
          description="Học sinh thấy ô “Hỏi thầy cô” ở cuối mỗi bài tập. Thầy cô tắt hoặc bật phần này trong thẻ Cài đặt của từng bài."
          action={
            <Link href="/teacher/assignments" className={buttonClass('secondary', 'sm')}>
              Tới Bài tập và kiểm tra
            </Link>
          }
        />
      )}
      {q.isSuccess && (threads.length > 0 || current) && (
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className={cn(current && 'hidden lg:block')}>
            <div className="flex rounded-sm border border-ivory-300 bg-white p-0.5" role="group" aria-label="Lọc câu hỏi">
              {(
                [
                  ['all', `Tất cả ${threads.length}`],
                  ['waiting', `Chờ trả lời ${q.data.waiting}`],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={tab === k}
                  onClick={() => setTab(k)}
                  className={cn('h-9 flex-1 rounded-xs text-[14px] font-medium', tab === k ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:text-ink')}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative mt-2">
              <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Tìm câu hỏi" placeholder="Tìm tên học sinh, bài tập" value={find} onChange={(e) => setFind(e.target.value)} className="pl-9" />
            </div>
            {works.length > 1 && (
              <Select aria-label="Lọc theo bài" value={work} onChange={(e) => setWork(e.target.value)} className="mt-2">
                <option value="">Mọi bài tập</option>
                {works.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </Select>
            )}
            {shown.length ? (
              <ul className="mt-3 divide-y divide-ivory-200 overflow-hidden rounded-sm border border-ivory-300 bg-white lg:max-h-[calc(100dvh-280px)] lg:overflow-y-auto">
                {shown.map((t) => (
                  <ThreadRow key={keyOf(t)} t={t} on={current === keyOf(t)} onOpen={() => open(keyOf(t))} />
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-sm border border-dashed border-ivory-300 px-4 py-6 text-center text-[14px] text-muted">
                {tab === 'waiting' && !word && !work ? 'Thầy cô đã trả lời hết các câu hỏi.' : 'Không có câu hỏi nào khớp.'}
              </p>
            )}
          </div>
          {assignmentId && studentId ? (
            <ThreadPanel key={current} assignmentId={assignmentId} studentId={studentId} onBack={() => open(null)} />
          ) : (
            <div className="hidden min-h-80 place-items-center rounded-sm border border-dashed border-ivory-300 text-muted lg:grid">
              <p className="text-center">
                <MessagesSquare aria-hidden className="mx-auto mb-2 size-8 text-subtle" /> Chọn một câu hỏi để đọc và trả lời.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ThreadRow({ t, on, onOpen }: { t: QuestionThread; on: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" aria-current={on || undefined} onClick={onOpen} className={cn('block w-full px-4 py-3 text-left', on ? 'bg-navy-100' : 'hover:bg-ivory-100')}>
        <span className="flex items-baseline gap-2">
          <span className={cn('min-w-0 flex-1 truncate', t.unread ? 'font-semibold text-navy-900' : 'font-medium text-ink')}>{t.student}</span>
          <span className="shrink-0 text-[12px] text-subtle">{relativeTime(t.last.createdAt)}</span>
        </span>
        <span className="block truncate text-[12.5px] text-muted">
          {t.className && `${t.className} · `}
          {t.title}
        </span>
        <span className={cn('mt-1 line-clamp-2 break-words text-[13.5px]', t.unread ? 'text-ink' : 'text-muted')}>
          {t.last.fromTeacher && 'Thầy cô: '}
          {t.last.body}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
          {t.waiting && <Badge tone="warning">Chờ trả lời</Badge>}
          {t.isPublic && <Badge tone="positive">Cả lớp xem được</Badge>}
        </span>
      </button>
    </li>
  );
}

function ThreadPanel({ assignmentId, studentId, onBack }: { assignmentId: string; studentId: string; onBack: () => void }) {
  const q = useThread(assignmentId, studentId);
  const reply = useReply(assignmentId, studentId);
  const setPublic = useSetPublic(assignmentId, studentId);
  const remove = useRemoveMessage(assignmentId, studentId);
  const [text, setText] = useState('');
  const [everyone, setEveryone] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const count = q.data?.messages.length;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [count]);

  if (q.isError)
    return (
      <div>
        <Button variant="ghost" size="sm" onClick={onBack} className="mb-2 lg:hidden">
          <ArrowLeft aria-hidden className="size-4" /> Danh sách
        </Button>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (q.isPending) return <ListSkeleton rows={5} />;
  const d = q.data;

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      await reply.mutateAsync({ body, isPublic: everyone });
      setText('');
      setEveryone(false);
      toast.success(everyone ? 'Đã trả lời cho cả lớp cùng xem' : `Đã trả lời ${d.student.fullName}`);
    } catch (e) {
      toast.error(errMsg(e, 'Không gửi được'));
    }
  };

  return (
    <section aria-label={`Hỏi đáp với ${d.student.fullName}`} className="flex flex-col rounded-sm border border-ivory-300 bg-white lg:max-h-[calc(100dvh-190px)]">
      <header className="flex items-start gap-2 border-b border-ivory-200 px-4 py-3">
        <Button variant="ghost" size="sm" onClick={onBack} aria-label="Về danh sách" className="-ml-2 px-2 lg:hidden">
          <ArrowLeft aria-hidden className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[18px] font-semibold text-navy-900">{d.student.fullName}</h2>
          <p className="break-words text-[13.5px] text-muted">{d.assignment.title}</p>
        </div>
        <Link href={`/teacher/assignments/${d.assignment.id}`} className={buttonClass('ghost', 'sm')}>
          <ExternalLink aria-hidden className="size-4" /> <span className="hidden sm:inline">Mở bài</span>
        </Link>
      </header>
      <ul ref={list} className="min-h-40 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {d.messages.length === 0 && <li className="py-6 text-center text-muted">Chưa có tin nhắn nào.</li>}
        {d.messages.map((m) => (
          <li key={m.id} className={cn('flex flex-col', m.fromTeacher ? 'items-end' : 'items-start')}>
            <div className={cn('max-w-[85%] rounded-lg px-3.5 py-2.5 text-[14.5px]', m.fromTeacher ? 'bg-leaf-100' : 'bg-sky-100')}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 text-[12px] text-subtle">
              <span title={dateTime(m.createdAt)}>{relativeTime(m.createdAt)}</span>
              {m.fromTeacher && m.readAt && (
                <span className="inline-flex items-center gap-1 text-leaf-600">
                  <CheckCheck aria-hidden className="size-3.5" /> Em đã đọc
                </span>
              )}
              <button
                type="button"
                disabled={setPublic.isPending}
                onClick={() => setPublic.mutate({ id: m.id, isPublic: !m.isPublic }, { onError: (e) => toast.error(errMsg(e, 'Không đổi được')) })}
                className={cn('inline-flex items-center gap-1 py-1 hover:underline', m.isPublic ? 'font-medium text-leaf-600' : 'text-navy-700')}
              >
                <Users aria-hidden className="size-3.5" /> {m.isPublic ? 'Cả lớp đang xem, bấm để ẩn' : 'Cho cả lớp xem'}
              </button>
              <button type="button" onClick={() => setDel(m.id)} className="inline-flex items-center gap-1 py-1 text-muted hover:text-critical" aria-label="Xóa tin nhắn">
                <Trash2 aria-hidden className="size-3.5" /> Xóa
              </button>
            </div>
          </li>
        ))}
      </ul>
      <form
        className="border-t border-ivory-200 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {!text && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK.map((s) => (
              <button key={s} type="button" onClick={() => setText(s)} className="rounded-full border border-ivory-300 px-3 py-1 text-left text-[13px] text-muted hover:border-navy-300 hover:text-ink">
                {s}
              </button>
            ))}
          </div>
        )}
        <Textarea
          aria-label="Câu trả lời"
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Viết câu trả lời"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send();
          }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-[13.5px]">
            <input type="checkbox" className="size-4 shrink-0 accent-navy-700" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />
            Cho cả lớp cùng xem câu hỏi và câu trả lời (ẩn tên em)
          </label>
          <Button type="submit" loading={reply.isPending} disabled={!text.trim()}>
            <Send aria-hidden className="size-4" /> Trả lời
          </Button>
        </div>
      </form>
      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        tone="danger"
        title="Xóa tin nhắn này?"
        description="Tin nhắn biến mất ở cả phía thầy cô và học sinh."
        confirmLabel="Xóa"
        loading={remove.isPending}
        onConfirm={() =>
          del &&
          remove.mutate(del, {
            onSuccess: () => {
              setDel(null);
              toast.success('Đã xóa');
            },
            onError: (e) => toast.error(errMsg(e, 'Không xóa được')),
          })
        }
      />
    </section>
  );
}
