'use client';

import { useState } from 'react';
import { Search, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useColleagues, useShareItem, useUpdateShare, type SharedItem, type SharedKind } from './api';

export const KIND_LABEL: Record<SharedKind, string> = { EXAM: 'Đề', GAME: 'Trò chơi', LESSON_PLAN: 'Giáo án' };

/** Chia sẻ mới (item) hoặc sửa phần đã chia sẻ (edit). */
export function ShareDialog({ onClose, item, edit }: { onClose: () => void; item?: { kind: SharedKind; id: string; title: string; subject?: string; gradeLevel?: number }; edit?: SharedItem }) {
  const teachers = useColleagues();
  const share = useShareItem();
  const update = useUpdateShare();
  const [description, setDescription] = useState(edit?.description ?? '');
  const [subject, setSubject] = useState(edit?.subject ?? item?.subject ?? 'Tin học');
  const [grade, setGrade] = useState(String(edit?.gradeLevel ?? item?.gradeLevel ?? ''));
  const [everyone, setEveryone] = useState(edit ? edit.everyone : true);
  const [ids, setIds] = useState<string[]>(edit?.teacherIds ?? []);
  const [find, setFind] = useState('');
  const [notify, setNotify] = useState(true);
  const busy = share.isPending || update.isPending;
  const list = (teachers.data ?? []).filter((t) => t.fullName.toLowerCase().includes(find.trim().toLowerCase()));

  const save = async () => {
    if (!everyone && !ids.length) return toast.error('Chọn ít nhất một đồng nghiệp');
    const meta = { description: description.trim() || null, subject: subject.trim() || undefined, gradeLevel: grade ? Number(grade) : null, teacherIds: everyone ? [] : ids, notify };
    try {
      if (edit) await update.mutateAsync({ id: edit.id, ...meta });
      else await share.mutateAsync({ kind: item!.kind, itemId: item!.id, ...meta });
      toast.success(edit ? 'Đã lưu' : 'Đã chia sẻ', edit ? undefined : { description: 'Xem lại ở trang Chia sẻ đồng nghiệp, thẻ Của tôi.' });
      onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không chia sẻ được'));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title={edit ? 'Sửa phần chia sẻ' : 'Chia sẻ với đồng nghiệp'}
      description={edit?.title ?? item?.title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button loading={busy} onClick={save}>
            {edit ? 'Lưu' : 'Chia sẻ'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Ai xem được?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                [true, 'Mọi giáo viên trong trường'],
                [false, 'Chỉ người được chọn'],
              ] as const
            ).map(([v, label]) => (
              <label key={label} className={cn('flex cursor-pointer items-center gap-2 rounded-xs border px-3 py-2.5 text-[14px]', everyone === v ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 bg-white')}>
                <input type="radio" name="who" className="accent-navy-700" checked={everyone === v} onChange={() => setEveryone(v)} /> {label}
              </label>
            ))}
          </div>
        </fieldset>
        {!everyone && (
          <div className="rounded-xs border border-ivory-300 bg-white">
            {(teachers.data?.length ?? 0) > 6 && (
              <div className="relative border-b border-ivory-200 p-2">
                <Search aria-hidden className="absolute left-5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <Input aria-label="Tìm giáo viên" placeholder="Tìm giáo viên" value={find} onChange={(e) => setFind(e.target.value)} className="pl-9" />
              </div>
            )}
            <ul className="max-h-52 overflow-y-auto p-1">
              {teachers.isPending && <li className="px-3 py-2 text-[13.5px] text-muted">Đang tải…</li>}
              {teachers.isError && <li className="px-3 py-2 text-[13.5px] text-critical">Không tải được danh sách giáo viên</li>}
              {teachers.data?.length === 0 && <li className="px-3 py-2 text-[13.5px] text-muted">Trường chưa có giáo viên nào khác dùng hệ thống.</li>}
              {list.map((t) => (
                <li key={t.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xs px-3 py-2 text-[14px] hover:bg-ivory-100">
                    <input type="checkbox" className="size-4 accent-navy-700" checked={ids.includes(t.id)} onChange={() => setIds((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))} />
                    <span className="min-w-0 flex-1 truncate">{t.fullName}</span>
                    <span className="truncate text-[12.5px] text-subtle">{t.subjects.join(', ')}</span>
                  </label>
                </li>
              ))}
            </ul>
            <label className="flex items-center gap-2 border-t border-ivory-200 px-4 py-2.5 text-[13.5px]">
              <input type="checkbox" className="size-4 accent-navy-700" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Gửi thông báo cho người được chọn
            </label>
          </div>
        )}
        <Field label="Giới thiệu" hint="Dạy bài nào, phù hợp với lớp nào, lưu ý khi dùng.">
          {(p) => <Textarea {...p} rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Môn">{(p) => <Input {...p} maxLength={60} value={subject} onChange={(e) => setSubject(e.target.value)} />}</Field>
          <Field label="Khối lớp">
            {(p) => (
              <Select {...p} value={grade} onChange={(e) => setGrade(e.target.value)}>
                <option value="">Không ghi khối</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <p className="text-[13px] text-muted">Đồng nghiệp xem trước và chép về dùng riêng. Bản gốc của thầy cô không bị thay đổi, điểm và bài làm của học sinh không được chia sẻ.</p>
      </div>
    </Dialog>
  );
}

export function ShareButton({ kind, id, title, subject, gradeLevel }: { kind: SharedKind; id: string; title: string; subject?: string; gradeLevel?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Share2 aria-hidden className="size-4" /> Chia sẻ
      </Button>
      {open && <ShareDialog item={{ kind, id, title, subject, gradeLevel }} onClose={() => setOpen(false)} />}
    </>
  );
}
