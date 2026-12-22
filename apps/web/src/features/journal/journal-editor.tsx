'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BookOpenText, ClipboardCheck, History, Plus, Trash2, Wand2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { dayMonth, dmy, dowLong } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import { useDeleteJournal, useJournalEntry, useLessonBoard, useSaveJournal, type JournalDetail, type LessonBoard, type Rating } from './api';

export const RATING_INFO: Record<Rating, { name: string; solid: string; chip: string }> = {
  A: { name: 'Tốt', solid: 'border-leaf-600 bg-leaf-600 text-white', chip: 'bg-leaf-100 text-leaf-600' },
  B: { name: 'Khá', solid: 'border-sky-600 bg-sky-600 text-white', chip: 'bg-sky-100 text-sky-600' },
  C: { name: 'Trung bình', solid: 'border-amber-600 bg-amber-600 text-white', chip: 'bg-amber-100 text-amber-600' },
  D: { name: 'Yếu', solid: 'border-coral-600 bg-coral-600 text-white', chip: 'bg-coral-100 text-coral-600' },
};

/** Câu nhận xét hay dùng — bấm để thêm, đỡ gõ trên điện thoại. */
const QUICK_OBS = ['Lớp học sôi nổi, tích cực phát biểu.', 'Lớp nắm được bài.', 'Một số em chưa hiểu bài.', 'Lớp còn ồn, chưa tập trung.', 'Thực hành tốt, hoàn thành sản phẩm.'];
const QUICK_ISSUES = ['Thiếu thời gian, chưa xong bài.', 'Một số máy tính bị hỏng.', 'Mất mạng Internet.', 'Nhiều em chưa làm bài tập về nhà.'];

const join = (old: string, add: string) => (old.includes(add) ? old : old.trim() ? `${old.trim()} ${add}` : add);

function Quick({ items, onPick }: { items: string[]; onPick: (s: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <button key={s} type="button" onClick={() => onPick(s)} className="rounded-full border border-ivory-300 bg-white px-2.5 py-0.5 text-[12.5px] text-muted hover:border-navy-300 hover:text-ink">
          {s}
        </button>
      ))}
    </div>
  );
}

function Form({ d, draft, nextSteps, onClose, onNext }: { d: JournalDetail; draft?: LessonBoard['draft']; nextSteps?: string; onClose: () => void; onNext?: () => void }) {
  const save = useSaveJournal();
  const del = useDeleteJournal();
  const j = d.journal;
  const [v, setV] = useState({
    contentTaught: j?.contentTaught ?? d.suggestion,
    observations: j ? (j.observations ?? '') : (draft?.observations ?? ''),
    issues: j ? (j.issues ?? '') : (draft?.issues ?? ''),
    nextSteps: j ? (j.nextSteps ?? '') : (nextSteps ?? ''),
    homework: j ? (j.homework ?? '') : (draft?.homework ?? ''),
    rating: j?.rating ?? (null as Rating | null),
  });
  const [notes, setNotes] = useState<{ studentId: string; fullName: string; note: string }[]>(j?.studentNotes ?? draft?.studentNotes ?? []);
  const filled = !j && !!(draft?.observations || draft?.issues || draft?.homework || draft?.studentNotes.length || nextSteps);
  const [confirm, setConfirm] = useState(false);
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const free = d.roster.filter((r) => !notes.some((n) => n.studentId === r.id));

  const submit = async (next: boolean) => {
    if (!v.contentTaught.trim()) return void toast.error('Hãy ghi nội dung đã dạy');
    try {
      await save.mutateAsync({ id: d.id, ...v, studentNotes: notes.filter((n) => n.note.trim()).map(({ studentId, note }) => ({ studentId, note })) });
      toast.success('Đã lưu nhật ký');
      if (next && onNext) onNext();
      else onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được nhật ký'));
    }
  };

  return (
    <div className="space-y-5">
      {filled && (
        <p className="flex items-start gap-2 rounded-sm bg-leaf-100 px-3 py-2 text-[13.5px] text-navy-900">
          <Wand2 aria-hidden className="mt-0.5 size-4 shrink-0 text-leaf-600" /> Đã điền sẵn từ những gì thầy cô ghi trong tiết. Xem lại, sửa nếu cần rồi bấm Lưu nhật ký.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-sm border border-ivory-300 bg-white p-3 text-[13.5px]">
          <h3 className="flex items-center gap-1.5 font-semibold text-navy-900">
            <History aria-hidden className="size-4 text-amber-600" /> Tiết trước
          </h3>
          {d.previous ? (
            <div className="mt-1.5 space-y-1 text-muted">
              <p>
                {dayMonth(d.previous.date)}, tiết {d.previous.period}: <span className="text-ink">{d.previous.contentTaught}</span>
              </p>
              {d.previous.homework && (
                <p>
                  Bài về nhà: <span className="text-ink">{d.previous.homework}</span>
                </p>
              )}
              {d.previous.nextSteps && (
                <p className="rounded-xs bg-sun-100 px-2 py-1 text-navy-900">
                  <b>Đã dặn cho tiết này:</b> {d.previous.nextSteps}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-1.5 text-muted">Chưa có nhật ký nào trước tiết này.</p>
          )}
        </section>
        <section className="rounded-sm border border-ivory-300 bg-white p-3 text-[13.5px]">
          <h3 className="flex items-center gap-1.5 font-semibold text-navy-900">
            <ClipboardCheck aria-hidden className="size-4 text-leaf-600" /> Sĩ số
          </h3>
          {d.attendance ? (
            <div className="mt-1.5 space-y-1 text-muted">
              <p>
                Có mặt <b className="text-ink">{d.attendance.present}</b>/{d.attendance.total}
              </p>
              {d.attendance.absent.length > 0 && <p>Vắng: {d.attendance.absent.join(', ')}</p>}
              {d.attendance.late.length > 0 && <p>Muộn: {d.attendance.late.join(', ')}</p>}
            </div>
          ) : (
            <p className="mt-1.5 text-muted">
              Chưa điểm danh tiết này.{' '}
              <Link href={`/teacher/attendance/${d.class.id}?date=${d.date}&entry=${d.id}`} className="font-medium text-navy-700 underline">
                Điểm danh
              </Link>
            </p>
          )}
          {d.lessonPlan && (
            <p className="mt-2 flex items-center gap-1.5 border-t border-ivory-200 pt-2">
              <BookOpenText aria-hidden className="size-4 shrink-0 text-sky-600" />
              <Link href={`/teacher/lesson-plans/${d.lessonPlan.id}`} className="min-w-0 truncate font-medium text-navy-700 underline">
                {d.lessonPlan.title}
              </Link>
            </p>
          )}
        </section>
      </div>

      <Field label="Nội dung đã dạy" required hint={!j && d.suggestion ? 'Đã điền sẵn theo bài gắn trong thời khóa biểu.' : undefined}>
        {(p) => <Textarea {...p} rows={2} className="!min-h-16" value={v.contentTaught} maxLength={4000} onChange={(e) => set({ contentTaught: e.target.value })} />}
      </Field>

      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium">Xếp loại tiết học</legend>
        <div className="grid grid-cols-4 gap-2 sm:max-w-md">
          {(Object.keys(RATING_INFO) as Rating[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={v.rating === r}
              onClick={() => set({ rating: v.rating === r ? null : r })}
              className={cn('rounded-xs border py-1.5 text-center', v.rating === r ? RATING_INFO[r].solid : 'border-ivory-300 bg-white hover:border-navy-300')}
            >
              <span className="block font-serif text-[18px] font-semibold leading-6">{r}</span>
              <span className="block text-[12px] leading-4">{RATING_INFO[r].name}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Field label="Nhận xét về lớp">{(p) => <Textarea {...p} rows={2} className="!min-h-16" value={v.observations} maxLength={4000} onChange={(e) => set({ observations: e.target.value })} />}</Field>
        <Quick items={QUICK_OBS} onPick={(s) => set({ observations: join(v.observations, s) })} />
      </div>
      <div className="space-y-2">
        <Field label="Vấn đề phát sinh">{(p) => <Textarea {...p} rows={2} className="!min-h-16" value={v.issues} maxLength={4000} onChange={(e) => set({ issues: e.target.value })} />}</Field>
        <Quick items={QUICK_ISSUES} onPick={(s) => set({ issues: join(v.issues, s) })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bài về nhà">{(p) => <Textarea {...p} rows={2} className="!min-h-16" value={v.homework} maxLength={4000} onChange={(e) => set({ homework: e.target.value })} />}</Field>
        <Field label="Cần làm ở tiết sau" hint="Hiện lại khi thầy cô ghi nhật ký tiết kế tiếp của lớp.">
          {(p) => <Textarea {...p} rows={2} className="!min-h-16" value={v.nextSteps} maxLength={4000} onChange={(e) => set({ nextSteps: e.target.value })} />}
        </Field>
      </div>

      <section>
        <h3 className="mb-1.5 text-[13px] font-medium">Học sinh cần lưu ý</h3>
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.studentId} className="flex flex-wrap items-center gap-2 rounded-xs border border-ivory-300 bg-white p-2 sm:flex-nowrap">
              <span className="w-full shrink-0 truncate text-[13.5px] font-medium sm:w-44">{n.fullName}</span>
              <Input
                aria-label={`Ghi chú về ${n.fullName}`}
                className="min-w-0 flex-1"
                value={n.note}
                maxLength={500}
                placeholder="Ví dụ: chưa nộp bài, cần kèm thêm"
                onChange={(e) => setNotes((x) => x.map((y) => (y.studentId === n.studentId ? { ...y, note: e.target.value } : y)))}
              />
              <Button variant="ghost" size="sm" className="px-2" aria-label={`Bỏ ghi chú về ${n.fullName}`} onClick={() => setNotes((x) => x.filter((y) => y.studentId !== n.studentId))}>
                <X aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
        {free.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <Plus aria-hidden className="size-4 text-subtle" />
            <Select
              aria-label="Thêm học sinh cần lưu ý"
              className="!w-auto max-w-full"
              value=""
              onChange={(e) => {
                const s = d.roster.find((r) => r.id === e.target.value);
                if (s) setNotes((x) => [...x, { studentId: s.id, fullName: s.fullName, note: '' }]);
              }}
            >
              <option value="">Chọn học sinh…</option>
              {free.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.number ? `${r.number}. ` : ''}
                  {r.fullName}
                </option>
              ))}
            </Select>
          </div>
        )}
        <p className="mt-2 text-[12px] text-subtle">Chỉ thầy cô đọc được. Ghi chú cũng hiện trong hồ sơ của học sinh.</p>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-ivory-200 pt-4">
        <Button loading={save.isPending} onClick={() => submit(false)}>
          Lưu nhật ký
        </Button>
        {onNext && (
          <Button variant="secondary" disabled={save.isPending} onClick={() => submit(true)}>
            Lưu và ghi tiết còn thiếu tiếp theo
          </Button>
        )}
        {j && (
          <Button variant="ghost" className="ml-auto text-critical" onClick={() => setConfirm(true)}>
            <Trash2 aria-hidden className="size-4" /> Xóa
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        tone="danger"
        title="Xóa nhật ký tiết này?"
        confirmLabel="Xóa"
        loading={del.isPending}
        description="Tiết dạy vẫn còn trong thời khóa biểu, chỉ phần nhật ký bị xóa."
        onConfirm={async () => {
          try {
            await del.mutateAsync(d.id);
            toast.success('Đã xóa nhật ký');
            onClose();
          } catch (e) {
            toast.error(errMsg(e, 'Không xóa được'));
          }
        }}
      />
    </div>
  );
}

export function JournalDialog({ entryId, nextSteps, onClose, onNext }: { entryId: string | null; /** Gợi ý việc cho tiết sau (phần giáo án chưa dạy tới) */ nextSteps?: string; onClose: () => void; onNext?: () => void }) {
  const q = useJournalEntry(entryId);
  const d = q.data;
  // Tiết chưa có nhật ký: chờ bản nháp mới nhất; máy chủ không trả được thì mở phiếu trống như thường
  const wants = !!d && !d.journal && !d.future;
  const board = useLessonBoard(wants ? entryId : null);
  const waiting = wants && board.isFetching;
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    if (!entryId) setReady(null);
    else if (d && d.id === entryId && !waiting) setReady(entryId);
  }, [entryId, d, waiting]);
  return (
    <Dialog
      open={!!entryId}
      onClose={onClose}
      size="lg"
      title={d ? `Lớp ${d.class.name}, tiết ${d.period}` : 'Nhật ký tiết dạy'}
      description={d && `${dowLong(d.date)} ${dmy(d.date)} · ${d.startTime} – ${d.endTime} · ${d.subject}`}
    >
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {(q.isPending || (d && !d.future && ready !== d.id)) && <ListSkeleton rows={5} />}
      {d && (d.future || ready === d.id) && (d.future ? <p className="text-muted">Tiết này chưa diễn ra. Thầy cô ghi nhật ký từ ngày {dmy(d.date)}.</p> : <Form key={d.id} d={d} draft={board.data?.draft} nextSteps={nextSteps} onClose={onClose} onNext={onNext} />)}
    </Dialog>
  );
}
