'use client';

import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, Send, Undo2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { ErrorState } from '@/components/ui/states';
import { useAsk, useMyQuestions, useWithdraw, type StudentMessage } from '@/features/assignments/extras-api';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';

const STARTERS = ['Em chưa hiểu yêu cầu của câu ', 'Thầy cô giải thích giúp em cách làm câu ', 'Em nghĩ điểm câu này chưa đúng: câu '];

function Bubble({ m, onUndo }: { m: StudentMessage; onUndo?: () => void }) {
  return (
    <li className={cn('flex flex-col', m.fromTeacher ? 'items-start' : 'items-end')}>
      <div className={cn('max-w-[85%] rounded-lg px-3.5 py-2.5 text-[14.5px]', m.fromTeacher ? 'bg-leaf-100 text-navy-950' : 'bg-sky-100 text-navy-950')}>
        <p className="whitespace-pre-wrap break-words">{m.body}</p>
      </div>
      <p className="mt-1 flex items-center gap-2 text-[12px] text-subtle">
        {m.author} · {relativeTime(m.createdAt)}
        {onUndo && (
          <button type="button" onClick={onUndo} className="inline-flex items-center gap-1 text-navy-700 hover:underline">
            <Undo2 aria-hidden className="size-3" /> Rút lại
          </button>
        )}
      </p>
    </li>
  );
}

/** Hỏi đáp dưới bài tập: câu hỏi riêng của em, và các câu thầy cô đã trả lời chung cho cả lớp. */
export function StudentQuestions({ id }: { id: string }) {
  const q = useMyQuestions(id);
  const ask = useAsk(id);
  const undo = useWithdraw(id);
  const [text, setText] = useState('');
  const box = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const ready = q.isSuccess;

  // Mở từ thông báo "Thầy cô trả lời": cuộn tới đúng chỗ khi nội dung đã có
  useEffect(() => {
    if (ready && window.location.hash === '#hoi-dap') box.current?.scrollIntoView({ block: 'start' });
  }, [ready]);

  if (q.isPending) return null;
  if (q.isError) return <ErrorState className="mt-8" error={q.error} onRetry={() => q.refetch()} />;
  const { allow, mine, shared } = q.data;
  if (!allow && !mine.length && !shared.length) return null;

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    try {
      await ask.mutateAsync(body);
      setText('');
      toast.success('Đã gửi câu hỏi cho thầy cô');
    } catch (e) {
      toast.error(errMsg(e, 'Không gửi được, em thử lại nhé'));
    }
  };

  return (
    <section ref={box} id="hoi-dap" className="mt-10 scroll-mt-20">
      <SectionRule title="Hỏi thầy cô" />
      <div className="rounded-sm border border-ivory-300 bg-white p-4 sm:p-5">
        {mine.length > 0 ? (
          <ul className="space-y-4">
            {mine.map((m) => (
              <Bubble
                key={m.id}
                m={m}
                onUndo={
                  m.canDelete
                    ? () => undo.mutate(m.id, { onSuccess: () => toast.success('Đã rút lại câu hỏi'), onError: (e) => toast.error(errMsg(e, 'Không rút lại được')) })
                    : undefined
                }
              />
            ))}
          </ul>
        ) : (
          allow && (
            <p className="flex items-center gap-2 text-[14px] text-muted">
              <MessagesSquare aria-hidden className="size-5 text-sky-600" /> Có chỗ nào chưa hiểu, em viết câu hỏi ở đây. Chỉ thầy cô đọc được.
            </p>
          )
        )}
        {allow ? (
          <form
            className={cn('mt-4', mine.length > 0 && 'border-t border-ivory-200 pt-4')}
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            {!text && (
              <div className="mb-2 flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setText(s);
                      input.current?.focus();
                    }}
                    className="rounded-full border border-ivory-300 px-3 py-1 text-[13px] text-muted hover:border-navy-300 hover:text-ink"
                  >
                    {s.trim()}…
                  </button>
                ))}
              </div>
            )}
            <Textarea ref={input} aria-label="Câu hỏi của em" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Viết câu hỏi của em" />
            <div className="mt-2 flex justify-end">
              <Button type="submit" loading={ask.isPending} disabled={!text.trim()}>
                <Send aria-hidden className="size-4" /> Gửi câu hỏi
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-4 text-[13.5px] text-muted">Thầy cô đã đóng phần hỏi đáp của bài này.</p>
        )}
      </div>
      {shared.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-navy-900">
            <Users aria-hidden className="size-4 text-leaf-600" /> Thầy cô giải đáp chung cho cả lớp
          </h3>
          <div className="space-y-3">
            {shared.map((t) => (
              <ul key={t[0].id} className="space-y-3 rounded-sm border border-ivory-300 bg-white p-4">
                {t.map((m) => (
                  <Bubble key={m.id} m={m} />
                ))}
              </ul>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
