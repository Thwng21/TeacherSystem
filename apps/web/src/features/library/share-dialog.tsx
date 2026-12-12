'use client';

import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useShareLesson, useShareResource, useUnshare, type LibResource } from './api';

/**
 * Giao cho lớp: một bài trong danh mục (lessonSlug) hoặc một tài liệu riêng (resource).
 * Lớp cùng khối với bài được đưa lên đầu.
 */
export function ShareDialog({
  open,
  onClose,
  title,
  grade,
  lessonSlug,
  resource,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  grade?: number | null;
  lessonSlug?: string;
  resource?: LibResource | null;
}) {
  const classes = useClasses();
  const shareLesson = useShareLesson();
  const shareRes = useShareResource();
  const unshare = useUnshare();
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const assigned = resource?.classes ?? [];
  const ids = new Set(assigned.map((c) => c.id));
  const available = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent && !ids.has(c.id)).sort((a, b) => Number(b.gradeLevel === grade) - Number(a.gradeLevel === grade) || a.name.localeCompare(b.name, 'vi'));
  const busy = shareLesson.isPending || shareRes.isPending;
  const noteValue = note ?? resource?.description ?? '';

  const submit = async () => {
    if (!picked.length) return toast.error('Chọn ít nhất một lớp');
    try {
      if (lessonSlug) await shareLesson.mutateAsync({ slug: lessonSlug, classIds: picked, note: noteValue });
      else if (resource) await shareRes.mutateAsync({ id: resource.id, classIds: picked, note: noteValue });
      toast.success(`Đã giao cho ${picked.length} lớp — học sinh xem ở mục “Tài liệu”`);
      setPicked([]);
      onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không giao được'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Giao cho lớp"
      description={title}
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={submit} loading={busy} disabled={!picked.length}>
            <Send aria-hidden className="size-4" /> Giao cho {picked.length || ''} lớp
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {assigned.length > 0 && (
          <div>
            <p className="mb-1.5 text-[13px] font-medium">Đã giao cho</p>
            <ul className="flex flex-wrap gap-2">
              {assigned.map((c) => (
                <li key={c.id} className="inline-flex items-center gap-1 rounded-full border border-leaf-600/30 bg-leaf-100 py-0.5 pl-3 pr-1 text-[13px] text-leaf-600">
                  {c.name}
                  <button
                    type="button"
                    aria-label={`Thu hồi khỏi lớp ${c.name}`}
                    disabled={unshare.isPending}
                    onClick={async () => {
                      try {
                        await unshare.mutateAsync({ id: resource!.id, classId: c.id });
                        toast.success(`Đã thu hồi khỏi lớp ${c.name}`);
                      } catch (e) {
                        toast.error(errMsg(e, 'Không thu hồi được'));
                      }
                    }}
                    className="grid size-5 place-items-center rounded-full hover:bg-leaf-600 hover:text-white"
                  >
                    <X aria-hidden className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {classes.isPending ? (
          <ListSkeleton rows={2} />
        ) : available.length === 0 ? (
          <p className="text-sm text-muted">{ids.size ? 'Đã giao cho tất cả các lớp năm học hiện tại.' : 'Chưa có lớp nào trong năm học hiện tại — tạo lớp ở mục “Lớp học”.'}</p>
        ) : (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium">Chọn lớp {grade ? <span className="font-normal text-subtle">(lớp khối {grade} xếp lên đầu)</span> : null}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {available.map((c) => {
                const on = picked.includes(c.id);
                return (
                  <label key={c.id} className={cn('flex min-w-0 cursor-pointer items-center gap-2 rounded-xs border px-3 py-2 text-sm', on ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 hover:border-navy-300', grade && c.gradeLevel !== grade && 'opacity-70')}>
                    <input type="checkbox" className="size-4 shrink-0 accent-navy-700" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} />
                    <span className="min-w-0 truncate font-medium">{c.name}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <Field label="Lời dặn cho học sinh" hint="Không bắt buộc. Ví dụ: “Xem mô phỏng, làm nhiệm vụ 1–2 vào vở trước tiết sau”.">
          {(p) => <Textarea {...p} rows={3} maxLength={3000} value={noteValue} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}
