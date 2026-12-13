'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { TIMETABLE_STATUS_LABELS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { TimetableStatus } from '@/types/api';
import type { TimetableLesson } from '@/types/teaching';
import { useBulkDeleteLessons, useBulkUpdateLessons, type BulkLessonInput } from './api';
import { ColorPicker } from './lesson-dialogs';
import { classColor } from './week-utils';

const errMsg = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Ô tiết xem trước, dùng đúng quy tắc tô màu của lưới thời khóa biểu. */
export function lessonSwatch(l: Pick<TimetableLesson, 'color' | 'labelColor'> & { class: { id: string } }) {
  const c = classColor(l.class.id);
  return {
    className: l.color ? '' : cn(c.bg, c.border),
    style: l.color ? { background: `${l.color}26`, borderColor: l.color } : undefined,
    labelStyle: l.labelColor ? { color: l.labelColor } : undefined,
  };
}

function Preview({ lessons, color, labelColor, field }: { lessons: TimetableLesson[]; color?: string | null; labelColor?: string | null; field: 'color' | 'labelColor' }) {
  // Tối đa 4 lớp khác nhau để xem trước
  const sample = [...new Map(lessons.map((l) => [l.class.id, l])).values()].slice(0, 4);
  return (
    <div className="flex flex-wrap gap-2">
      {sample.map((l) => {
        const s = lessonSwatch({
          ...l,
          ...(field === 'color' ? { color: color ?? null } : { labelColor: labelColor ?? null }),
        });
        return (
          <div key={l.id} className={cn('w-24 rounded-[4px] border-l-[3px] px-2 py-1.5', s.className)} style={s.style}>
            <div className="truncate font-serif text-[15px] font-semibold leading-5 text-navy-900" style={s.labelStyle}>
              {l.class.name}
            </div>
            <div className="tabular text-[11px] text-muted">
              {l.startTime}–{l.endTime}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Đổi màu ô hoặc màu tên lớp cho mọi tiết đang chọn. */
export function BulkColorDialog({
  field,
  lessons,
  ids,
  onClose,
  onDone,
}: {
  field: 'color' | 'labelColor' | null;
  lessons: TimetableLesson[];
  ids: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const bulk = useBulkUpdateLessons();
  const [value, setValue] = useState('#1c7ed6');
  useEffect(() => {
    if (field) setValue(field === 'color' ? '#1c7ed6' : '#d6336c');
  }, [field]);

  const apply = async (v: string | null) => {
    if (!field) return;
    try {
      const r = await bulk.mutateAsync({ ids, [field]: v });
      toast.success(`${v ? 'Đã đổi' : 'Đã trả về mặc định'} ${field === 'color' ? 'màu ô' : 'màu tên lớp'} cho ${r.updated} tiết`);
      onDone();
    } catch (err) {
      toast.error(errMsg(err, 'Không đổi được màu'));
    }
  };

  return (
    <Dialog
      open={!!field}
      onClose={onClose}
      dismissible={!bulk.isPending}
      title={field === 'color' ? `Màu ô cho ${ids.length} tiết` : `Màu tên lớp cho ${ids.length} tiết`}
      description={field === 'color' ? 'Tô màu nền và viền của các ô tiết đã chọn.' : 'Đổi màu chữ tên lớp trong các ô tiết đã chọn.'}
      footer={
        <>
          <Button variant="secondary" onClick={() => apply(null)} disabled={bulk.isPending}>
            Về mặc định
          </Button>
          <Button onClick={() => apply(value)} loading={bulk.isPending}>
            Áp dụng
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <ColorPicker value={value} onChange={setValue} />
        <div>
          <div className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-subtle">Xem trước</div>
          <Preview lessons={lessons} field={field ?? 'color'} color={value} labelColor={value} />
        </div>
      </div>
    </Dialog>
  );
}

const STATUS_CHOICES: TimetableStatus[] = ['SCHEDULED', 'TAUGHT', 'CANCELLED', 'MAKEUP'];

/** Sửa thông tin chung cho nhiều tiết: ô để trống = giữ nguyên. */
export function BulkEditDialog({ open, ids, onClose, onDone }: { open: boolean; ids: string[]; onClose: () => void; onDone: () => void }) {
  const bulk = useBulkUpdateLessons();
  const [status, setStatus] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [room, setRoom] = useState('');
  const [clearRoom, setClearRoom] = useState(false);
  const [note, setNote] = useState('');
  const [clearNote, setClearNote] = useState(false);
  const [subject, setSubject] = useState('');

  useEffect(() => {
    if (!open) return;
    setStatus('');
    setStartTime('');
    setEndTime('');
    setRoom('');
    setClearRoom(false);
    setNote('');
    setClearNote(false);
    setSubject('');
  }, [open]);

  const body: BulkLessonInput = {
    status: (status || undefined) as TimetableStatus | undefined,
    startTime: startTime || undefined,
    endTime: endTime || undefined,
    subject: subject.trim() || undefined,
    room: clearRoom ? null : room.trim() || undefined,
    note: clearNote ? null : note.trim() || undefined,
  };
  const changes = Object.values(body).filter((v) => v !== undefined).length;

  const submit = async () => {
    try {
      const r = await bulk.mutateAsync({ ids, ...body });
      toast.success(`Đã cập nhật ${r.updated} tiết${r.skippedStatus ? ` (${r.skippedStatus} tiết đã đổi đi giữ nguyên trạng thái)` : ''}`);
      onDone();
    } catch (err) {
      toast.error(errMsg(err, 'Không cập nhật được'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!bulk.isPending}
      title={`Sửa ${ids.length} tiết cùng lúc`}
      description="Chỉ những mục thầy điền mới được thay đổi; để trống là giữ nguyên như cũ."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={bulk.isPending}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={bulk.isPending} disabled={!changes}>
            Lưu {changes ? `${changes} thay đổi` : ''}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Trạng thái" className="sm:col-span-2">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">— Giữ nguyên —</option>
              {STATUS_CHOICES.map((s) => (
                <option key={s} value={s}>
                  {TIMETABLE_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Giờ bắt đầu" hint="Để trống = giữ nguyên">
          {(p) => <Input {...p} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />}
        </Field>
        <Field label="Giờ kết thúc" hint="Để trống = giữ nguyên">
          {(p) => <Input {...p} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />}
        </Field>
        <div className="grid gap-1.5">
          <Field label="Phòng học">
            {(p) => <Input {...p} value={room} disabled={clearRoom} placeholder="Giữ nguyên" maxLength={40} onChange={(e) => setRoom(e.target.value)} />}
          </Field>
          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <input type="checkbox" checked={clearRoom} onChange={(e) => setClearRoom(e.target.checked)} className="size-4 accent-navy-900" />
            Xoá phòng ở các tiết này
          </label>
        </div>
        <Field label="Môn">{(p) => <Input {...p} value={subject} placeholder="Giữ nguyên" maxLength={60} onChange={(e) => setSubject(e.target.value)} />}</Field>
        <div className="grid gap-1.5 sm:col-span-2">
          <Field label="Ghi chú">
            {(p) => <Input {...p} value={note} disabled={clearNote} placeholder="Giữ nguyên" maxLength={500} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <input type="checkbox" checked={clearNote} onChange={(e) => setClearNote(e.target.checked)} className="size-4 accent-navy-900" />
            Xoá ghi chú ở các tiết này
          </label>
        </div>
      </div>
    </Dialog>
  );
}

export function BulkDeleteDialog({ open, ids, taught, onClose, onDone }: { open: boolean; ids: string[]; taught: number; onClose: () => void; onDone: () => void }) {
  const del = useBulkDeleteLessons();
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      loading={del.isPending}
      tone="danger"
      title={`Xoá ${ids.length} tiết đã chọn?`}
      description={
        taught > 0
          ? `Trong đó có ${taught} tiết đã dạy — nhật ký dạy học của các tiết này cũng bị xoá (điểm danh vẫn được giữ). Không thể hoàn tác.`
          : 'Các tiết sẽ bị gỡ khỏi thời khóa biểu. Không thể hoàn tác.'
      }
      confirmLabel={`Xoá ${ids.length} tiết`}
      onConfirm={async () => {
        try {
          const r = await del.mutateAsync(ids);
          toast.success(`Đã xoá ${r.deleted} tiết`);
          onDone();
        } catch (err) {
          toast.error(errMsg(err, 'Không xoá được'));
        }
      }}
    />
  );
}
