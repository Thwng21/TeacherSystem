'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRightLeft, CalendarCheck2, CalendarX2, Copy, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { bellOf, bellSessions, periodCount, TIMETABLE_STATUS_LABELS } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useClasses } from '@/features/classes/api';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { CalendarEventItem, CalendarEventType, TimetableLesson } from '@/types/teaching';
import { useBellSchedule, useCreateEvent, useCreateLesson, useDeleteEvent, useDeleteLesson, useRescheduleLesson, useUpdateEvent, useUpdateLesson } from './api';
import { LessonLinks } from './lesson-links';
import { classColor, dmy, dowLong, hhmm, ymdOf } from './week-utils';

const errMsg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

export const STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning' | 'critical' | 'navy'> = {
  SCHEDULED: 'navy',
  TAUGHT: 'positive',
  CANCELLED: 'critical',
  MAKEUP: 'warning',
  RESCHEDULED: 'neutral',
};

/** Chọn tiết → tự điền giờ theo giờ chuông mặc định. */
function PeriodTimeFields({
  period,
  start,
  end,
  onChange,
}: {
  period: number;
  start: string;
  end: string;
  onChange: (v: { period: number; start: string; end: string }) => void;
}) {
  const bell = useBellSchedule();
  const sessions = bellSessions(bell);
  const inBell = sessions.some((s) => s.periods.includes(period));
  return (
    <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-3">
      <Field label={bell.unit} required className="col-span-2 sm:col-span-1">
        {(p) => (
          <Select
            {...p}
            value={period}
            onChange={(e) => {
              const n = Number(e.target.value);
              const b = bellOf(bell, n);
              onChange({ period: n, start: b?.start ?? start, end: b?.end ?? end });
            }}
          >
            {sessions.map((s) => (
              <optgroup key={s.index} label={s.label}>
                {s.periods.map((n) => (
                  <option key={n} value={n}>
                    {bell.unit} {n} · {bellOf(bell, n)?.start}
                  </option>
                ))}
              </optgroup>
            ))}
            {!inBell && <option value={period}>{bell.unit} {period} (ngoài khung giờ)</option>}
          </Select>
        )}
      </Field>
      <Field label="Bắt đầu" required>
        {(p) => <Input {...p} type="time" value={start} onChange={(e) => onChange({ period, start: e.target.value, end })} />}
      </Field>
      <Field label="Kết thúc" required>
        {(p) => <Input {...p} type="time" value={end} onChange={(e) => onChange({ period, start, end: e.target.value })} />}
      </Field>
    </div>
  );
}

// ───────────────────────── Tạo tiết dạy ─────────────────────────

/**
 * Xếp tiết mới — hoặc SAO CHÉP một tiết có sẵn (`copyFrom`): mọi thông tin của tiết gốc được điền sẵn
 * (lớp, môn, phòng, giờ, ghi chú, loại tiết), thầy cô chỉnh lại từng mục rồi lưu. Bản sao là tiết độc lập.
 */
export function CreateLessonDialog({
  open,
  onClose,
  initial,
  copyFrom = null,
}: {
  open: boolean;
  onClose: () => void;
  initial: { date: string; period: number } | null;
  copyFrom?: TimetableLesson | null;
}) {
  const classes = useClasses();
  const create = useCreateLesson();
  const list = useMemo(() => {
    const all = classes.data?.items ?? [];
    const cur = all.filter((c) => c.academicYear.isCurrent || all.every((x) => !x.academicYear.isCurrent));
    // Tiết gốc thuộc lớp năm cũ vẫn chọn được khi sao chép
    const src = copyFrom ? all.find((c) => c.id === copyFrom.class.id) : undefined;
    return src && !cur.includes(src) ? [src, ...cur] : cur;
  }, [classes.data, copyFrom]);
  // Phòng: đúng lớp của tiết gốc → giữ phòng tiết gốc; đổi sang lớp khác → phòng mặc định của lớp đó
  const copyRef = useRef<TimetableLesson | null>(null);
  copyRef.current = open ? copyFrom : null;
  // Khung giờ của thầy: đọc qua ref để không đặt lại form khi khung giờ tải xong giữa chừng
  const bell = useBellSchedule();
  const bellRef = useRef(bell);
  bellRef.current = bell;

  const [classId, setClassId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState({ period: 1, start: '07:00', end: '07:45' });
  const [room, setRoom] = useState('');
  const [subject, setSubject] = useState('Tin học');
  const [note, setNote] = useState('');
  const [repeat, setRepeat] = useState(true);
  const [until, setUntil] = useState('');
  const [makeup, setMakeup] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const p = initial?.period ?? copyFrom?.period ?? 1;
    setDate(initial?.date ?? '');
    setError(null);
    setUntil('');
    if (copyFrom) {
      // Cùng số tiết → giữ đúng giờ của tiết gốc (có thể đã chỉnh tay); khác tiết → giờ chuông của tiết mới
      const same = p === copyFrom.period;
      const b = bellOf(bellRef.current, p);
      setTime({ period: p, start: same || !b ? copyFrom.startTime : b.start, end: same || !b ? copyFrom.endTime : b.end });
      setClassId(copyFrom.class.id);
      setSubject(copyFrom.subject || 'Tin học');
      setRoom(copyFrom.room ?? '');
      setNote(copyFrom.note ?? '');
      setMakeup(copyFrom.status === 'MAKEUP');
      setRepeat(false);
      return;
    }
    const b = bellOf(bellRef.current, p) ?? bellRef.current.times[0];
    setTime({ period: p, start: b.start, end: b.end });
    setSubject('Tin học');
    setNote('');
    setMakeup(false);
    setRepeat(true);
  }, [open, initial, copyFrom]);

  useEffect(() => {
    if (open && !classId && list[0]) setClassId(list[0].id);
  }, [open, list, classId]);

  const klass = list.find((c) => c.id === classId);
  useEffect(() => {
    const src = copyRef.current;
    setRoom(src && klass?.id === src.class.id ? (src.room ?? '') : (klass?.room ?? ''));
  }, [klass]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!classId) return setError('Chọn lớp');
    if (!date) return setError('Chọn ngày dạy');
    if (time.end <= time.start) return setError('Giờ kết thúc phải sau giờ bắt đầu');
    try {
      const r = await create.mutateAsync({
        classId,
        date,
        period: time.period,
        startTime: time.start,
        endTime: time.end,
        room: room || undefined,
        subject: subject || undefined,
        note: note || undefined,
        repeatWeekly: !makeup && repeat,
        repeatUntil: !makeup && repeat && until ? until : undefined,
        status: makeup ? 'MAKEUP' : 'SCHEDULED',
      });
      const verb = copyFrom ? 'sao chép' : 'xếp';
      toast.success(r.created > 1 ? `Đã ${verb} ${r.created} tiết lặp hằng tuần cho lớp ${klass?.name}` : `Đã ${verb} tiết cho lớp ${klass?.name} — ${dowLong(date)} ${dmy(date)}, tiết ${time.period}`);
      if (r.skipped.length) toast.warning(`Bỏ qua ${r.skipped.length} tuần bị trùng lịch: ${r.skipped.map((s) => dmy(s.date)).slice(0, 4).join(', ')}${r.skipped.length > 4 ? '…' : ''}`);
      onClose();
    } catch (err) {
      setError(errMsg(err, 'Không xếp được tiết dạy'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copyFrom ? `Sao chép tiết — Lớp ${copyFrom.class.name}` : 'Xếp tiết dạy'}
      description={
        copyFrom
          ? `Từ ${dowLong(copyFrom.date.slice(0, 10))} ${dmy(copyFrom.date.slice(0, 10))}, tiết ${copyFrom.period}. Thông tin đã điền sẵn — chỉnh lại từng mục nếu cần.`
          : date
            ? `${dowLong(date)}, ${dmy(date)}`
            : 'Chọn lớp, ngày và tiết. Có thể lặp lại mỗi tuần đến hết học kỳ.'
      }
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="create-lesson" loading={create.isPending}>
            {copyFrom ? <Copy aria-hidden className="size-4" /> : null}
            {copyFrom ? 'Lưu bản sao' : 'Lưu vào thời khóa biểu'}
          </Button>
        </>
      }
    >
      {classes.isSuccess && list.length === 0 ? (
        <p className="text-sm text-muted">Thầy/cô cần tạo lớp trước (mục Lớp học) rồi mới xếp được tiết dạy.</p>
      ) : (
        <form id="create-lesson" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
          <Field label="Lớp" required className="sm:col-span-2">
            {(p) => (
              <Select {...p} value={classId} onChange={(e) => setClassId(e.target.value)}>
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — Khối {c.gradeLevel}
                    {c.term ? ` · ${c.term.name}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Ngày dạy" required>
            {(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
          </Field>
          <Field label="Môn">
            {(p) => <Input {...p} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={60} />}
          </Field>
          <PeriodTimeFields period={time.period} start={time.start} end={time.end} onChange={setTime} />
          <Field label="Phòng học">
            {(p) => <Input {...p} value={room} onChange={(e) => setRoom(e.target.value)} placeholder="VD: Phòng Tin 1" maxLength={40} />}
          </Field>
          <Field label="Loại tiết">
            {(p) => (
              <Select {...p} value={makeup ? 'MAKEUP' : 'SCHEDULED'} onChange={(e) => setMakeup(e.target.value === 'MAKEUP')}>
                <option value="SCHEDULED">Tiết chính khóa</option>
                <option value="MAKEUP">Tiết dạy bù</option>
              </Select>
            )}
          </Field>
          {!makeup && (
            <div className="rounded-sm border border-sky-600/25 bg-sky-100/60 p-3 sm:col-span-2">
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-sky-600" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
                <span>
                  <span className="font-medium text-ink">Lặp lại hằng tuần</span>
                  <span className="block text-[12px] text-muted">
                    Cùng thứ, cùng tiết mỗi tuần. Tuần nào trùng lịch sẽ được bỏ qua và báo lại.
                    {copyFrom ? ' Mỗi tiết vẫn sửa riêng được sau khi lưu.' : ''}
                  </span>
                </span>
              </label>
              {repeat && (
                <Field label="Lặp đến ngày" hint="Để trống: đến hết học kỳ của lớp (hoặc học kỳ chứa ngày bắt đầu)" className="mt-3">
                  {(p) => <Input {...p} type="date" value={until} min={date} onChange={(e) => setUntil(e.target.value)} />}
                </Field>
              )}
            </div>
          )}
          <Field label="Ghi chú" className="sm:col-span-2">
            {(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Nội dung bài, đồ dùng cần chuẩn bị…" />}
          </Field>
          {error && (
            <p role="alert" className="rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical sm:col-span-2">
              {error}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}

// ───────────────────────── Chi tiết tiết dạy ─────────────────────────

type Mode = 'view' | 'edit' | 'move' | 'delete';

export function LessonDetailDialog({ lesson, onClose, onCopy }: { lesson: TimetableLesson | null; onClose: () => void; onCopy?: (l: TimetableLesson) => void }) {
  const update = useUpdateLesson();
  const move = useRescheduleLesson();
  const remove = useDeleteLesson();
  const classes = useClasses();
  const [mode, setMode] = useState<Mode>('view');
  const [error, setError] = useState<string | null>(null);

  // form sửa chi tiết
  const [time, setTime] = useState({ period: 1, start: '', end: '' });
  const [room, setRoom] = useState('');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<'ONE' | 'FOLLOWING'>('ONE');
  const [moveDate, setMoveDate] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editMakeup, setEditMakeup] = useState(false);

  useEffect(() => {
    if (!lesson) return;
    setMode('view');
    setError(null);
    setTime({ period: lesson.period, start: lesson.startTime, end: lesson.endTime });
    setRoom(lesson.room ?? '');
    setNote(lesson.note ?? '');
    setScope('ONE');
    setMoveDate(lesson.date.slice(0, 10));
    setEditDate(lesson.date.slice(0, 10));
    setEditClass(lesson.class.id);
    setEditSubject(lesson.subject);
    setEditMakeup(lesson.status === 'MAKEUP');
  }, [lesson]);

  const classList = useMemo(() => {
    const all = classes.data?.items ?? [];
    const cur = all.filter((c) => c.academicYear.isCurrent || all.every((x) => !x.academicYear.isCurrent));
    const src = lesson ? all.find((c) => c.id === lesson.class.id) : undefined;
    return src && !cur.includes(src) ? [src, ...cur] : cur;
  }, [classes.data, lesson]);

  if (!lesson) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const date = lesson.date.slice(0, 10);
  const color = classColor(lesson.class.id);
  const busy = update.isPending || move.isPending || remove.isPending;

  const setStatus = async (status: TimetableLesson['status'], msg: string) => {
    try {
      await update.mutateAsync({ id: lesson.id, status });
      toast.success(msg);
      onClose();
    } catch (err) {
      toast.error(errMsg(err, 'Không cập nhật được'));
    }
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (time.end <= time.start) return setError('Giờ kết thúc phải sau giờ bắt đầu');
    if (scope === 'ONE' && !editDate) return setError('Chọn ngày dạy');
    if (!editSubject.trim()) return setError('Nhập tên môn');
    const one = scope === 'ONE';
    // Loại tiết (chính khoá / dạy bù) chỉ đổi được khi tiết đang ở một trong hai trạng thái đó
    const statusEditable = lesson.status === 'SCHEDULED' || lesson.status === 'MAKEUP';
    const nextStatus = statusEditable ? (editMakeup ? 'MAKEUP' : 'SCHEDULED') : undefined;
    try {
      const r = await update.mutateAsync({
        id: lesson.id,
        scope,
        startTime: time.start,
        endTime: time.end,
        period: one && time.period !== lesson.period ? time.period : undefined,
        date: one && editDate !== lesson.date.slice(0, 10) ? editDate : undefined,
        classId: editClass && editClass !== lesson.class.id ? editClass : undefined,
        subject: editSubject.trim() !== lesson.subject ? editSubject.trim() : undefined,
        status: nextStatus && nextStatus !== lesson.status ? nextStatus : undefined,
        room: room.trim() || null,
        note: note.trim() || null,
      });
      toast.success('updated' in r ? `Đã cập nhật ${r.updated} tiết` : 'Đã cập nhật tiết dạy');
      onClose();
    } catch (err) {
      setError(errMsg(err, 'Không lưu được'));
    }
  };

  const saveMove = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!moveDate) return setError('Chọn ngày mới');
    if (time.end <= time.start) return setError('Giờ kết thúc phải sau giờ bắt đầu');
    try {
      await move.mutateAsync({ id: lesson.id, date: moveDate, period: time.period, startTime: time.start, endTime: time.end, room: room || undefined });
      toast.success(`Đã đổi tiết sang ${dowLong(moveDate)} ${dmy(moveDate)}, tiết ${time.period}`);
      onClose();
    } catch (err) {
      setError(errMsg(err, 'Không đổi được tiết'));
    }
  };

  const doDelete = async (s: 'ONE' | 'FOLLOWING' | 'SERIES') => {
    try {
      const r = await remove.mutateAsync({ id: lesson.id, scope: s });
      toast.success(`Đã xóa ${r.deleted} tiết`);
      onClose();
    } catch (err) {
      toast.error(errMsg(err, 'Không xóa được'));
    }
  };

  const canAct = lesson.status !== 'RESCHEDULED';

  return (
    <Dialog open={!!lesson} onClose={onClose} dismissible={!busy} title={`Lớp ${lesson.class.name} · Tiết ${lesson.period}`} description={`${dowLong(date)}, ${dmy(date)} · ${lesson.startTime}–${lesson.endTime}`}>
      {mode === 'view' && (
        <div className="space-y-5">
          <div className={cn('flex flex-wrap items-center gap-2 border-l-4 py-1 pl-3', color.border)}>
            <Badge tone={STATUS_TONE[lesson.status]}>{TIMETABLE_STATUS_LABELS[lesson.status]}</Badge>
            <span className="text-sm text-muted">{lesson.subject}</span>
            {lesson.room && <span className="text-sm text-muted">· {lesson.room}</span>}
            {lesson.term && <span className="text-sm text-muted">· {lesson.term.name}</span>}
            {lesson.seriesId && <Badge>Lịch lặp hằng tuần</Badge>}
          </div>
          {lesson.note && <p className="whitespace-pre-line rounded-xs bg-ivory-100 px-3 py-2 text-sm">{lesson.note}</p>}
          {lesson.rescheduledTo && (
            <p className="text-sm text-muted">
              Tiết này đã được đổi sang {dowLong(lesson.rescheduledTo.date.slice(0, 10))} {dmy(lesson.rescheduledTo.date.slice(0, 10))}, tiết {lesson.rescheduledTo.period}.
            </p>
          )}
          {lesson.rescheduledFrom && (
            <p className="text-sm text-muted">
              Đổi từ {dmy(lesson.rescheduledFrom.date.slice(0, 10))}, tiết {lesson.rescheduledFrom.period}.
            </p>
          )}

          {canAct && <LessonLinks lesson={lesson} />}

          {canAct && (
            <div>
              <p className="eyebrow mb-2">Cập nhật nhanh</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lesson.status !== 'TAUGHT' && (
                  <Button variant="secondary" onClick={() => setStatus('TAUGHT', 'Đã đánh dấu: đã dạy')} disabled={busy} className="justify-start">
                    <CalendarCheck2 aria-hidden className="size-4 text-positive" /> Đánh dấu đã dạy
                  </Button>
                )}
                {lesson.status !== 'CANCELLED' && lesson.status !== 'TAUGHT' && (
                  <Button variant="secondary" onClick={() => setStatus('CANCELLED', 'Đã đánh dấu: lớp nghỉ tiết này')} disabled={busy} className="justify-start">
                    <CalendarX2 aria-hidden className="size-4 text-critical" /> Lớp nghỉ tiết này
                  </Button>
                )}
                {(lesson.status === 'CANCELLED' || lesson.status === 'TAUGHT') && (
                  <Button variant="secondary" onClick={() => setStatus('SCHEDULED', 'Đã đưa về trạng thái lên lịch')} disabled={busy} className="justify-start">
                    <RotateCcw aria-hidden className="size-4" /> Hoàn tác trạng thái
                  </Button>
                )}
                {lesson.status !== 'TAUGHT' && (
                  <Button variant="secondary" onClick={() => setMode('move')} disabled={busy} className="justify-start">
                    <ArrowRightLeft aria-hidden className="size-4 text-sky-600" /> Đổi sang ngày/tiết khác
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setMode('edit')} disabled={busy} className="justify-start">
                  <Pencil aria-hidden className="size-4" /> Sửa chi tiết tiết này
                </Button>
                {onCopy && (
                  <Button variant="secondary" onClick={() => onCopy(lesson)} disabled={busy} className="justify-start">
                    <Copy aria-hidden className="size-4 text-grape-600" /> Sao chép tiết này
                  </Button>
                )}
              </div>
            </div>
          )}
          {!canAct && onCopy && (
            <Button variant="secondary" onClick={() => onCopy(lesson)} disabled={busy} className="justify-start">
              <Copy aria-hidden className="size-4 text-grape-600" /> Sao chép tiết này
            </Button>
          )}

          <div className="flex justify-end border-t border-ivory-200 pt-4">
            <Button variant="ghost" className="text-critical hover:bg-critical-soft hover:text-critical" onClick={() => setMode('delete')} disabled={busy}>
              <Trash2 aria-hidden className="size-4" /> Xóa tiết
            </Button>
          </div>
        </div>
      )}

      {mode === 'edit' && (
        <form onSubmit={saveEdit} noValidate className="grid gap-4 sm:grid-cols-2">
          {lesson.seriesId && (
            <Field label="Áp dụng cho" className="sm:col-span-2" hint={scope === 'ONE' ? 'Chỉ sửa riêng tiết này — các tuần khác giữ nguyên.' : 'Lớp, môn, giờ, phòng, ghi chú được cập nhật cho các tuần sau.'}>
              {(p) => (
                <Select {...p} value={scope} onChange={(e) => setScope(e.target.value as 'ONE' | 'FOLLOWING')}>
                  <option value="ONE">Chỉ tiết này</option>
                  <option value="FOLLOWING">Tiết này và các tuần sau</option>
                </Select>
              )}
            </Field>
          )}
          <Field label="Lớp" required>
            {(p) => (
              <Select {...p} value={editClass} onChange={(e) => setEditClass(e.target.value)}>
                {classList.length === 0 && <option value={lesson.class.id}>{lesson.class.name}</option>}
                {classList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — Khối {c.gradeLevel}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Môn" required>
            {(p) => <Input {...p} value={editSubject} onChange={(e) => setEditSubject(e.target.value)} maxLength={60} />}
          </Field>
          <Field label="Ngày dạy" required hint={scope === 'FOLLOWING' ? 'Đổi ngày chỉ áp dụng khi sửa riêng tiết này' : undefined}>
            {(p) => <Input {...p} type="date" value={editDate} disabled={scope === 'FOLLOWING'} onChange={(e) => setEditDate(e.target.value)} />}
          </Field>
          <Field label="Loại tiết">
            {(p) => (
              <Select {...p} value={editMakeup ? 'MAKEUP' : 'SCHEDULED'} disabled={lesson.status !== 'SCHEDULED' && lesson.status !== 'MAKEUP'} onChange={(e) => setEditMakeup(e.target.value === 'MAKEUP')}>
                <option value="SCHEDULED">Tiết chính khóa</option>
                <option value="MAKEUP">Tiết dạy bù</option>
              </Select>
            )}
          </Field>
          <PeriodTimeFields period={time.period} start={time.start} end={time.end} onChange={setTime} />
          <Field label="Phòng học" className="sm:col-span-2">{(p) => <Input {...p} value={room} onChange={(e) => setRoom(e.target.value)} maxLength={40} />}</Field>
          {scope === 'FOLLOWING' && time.period !== lesson.period && (
            <p className="text-[12px] text-warning sm:col-span-2">Đổi số tiết chỉ áp dụng cho từng tiết; với “các tuần sau” chỉ lớp, môn, giờ, phòng, ghi chú được cập nhật.</p>
          )}
          <Field label="Ghi chú" className="sm:col-span-2">
            {(p) => <Textarea {...p} rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />}
          </Field>
          {error && <p role="alert" className="rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical sm:col-span-2">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <Button variant="secondary" onClick={() => setMode('view')} disabled={busy}>
              Quay lại
            </Button>
            <Button type="submit" loading={update.isPending}>
              Lưu thay đổi
            </Button>
          </div>
        </form>
      )}

      {mode === 'move' && (
        <form onSubmit={saveMove} noValidate className="grid gap-4 sm:grid-cols-2">
          <p className="text-sm text-muted sm:col-span-2">
            Tiết gốc được giữ lại với trạng thái <b>Đã đổi tiết</b> để lưu lịch sử; một tiết mới được tạo ở thời điểm thầy/cô chọn.
          </p>
          <Field label="Ngày mới" required>
            {(p) => <Input {...p} type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />}
          </Field>
          <Field label="Phòng học">{(p) => <Input {...p} value={room} onChange={(e) => setRoom(e.target.value)} maxLength={40} />}</Field>
          <PeriodTimeFields period={time.period} start={time.start} end={time.end} onChange={setTime} />
          {error && <p role="alert" className="rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical sm:col-span-2">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <Button variant="secondary" onClick={() => setMode('view')} disabled={busy}>
              Quay lại
            </Button>
            <Button type="submit" loading={move.isPending}>
              Đổi tiết
            </Button>
          </div>
        </form>
      )}

      {mode === 'delete' && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Xóa khỏi thời khóa biểu. Nếu chỉ là lớp nghỉ, nên chọn “Lớp nghỉ tiết này” để giữ lịch sử.</p>
          <div className="grid gap-2">
            <Button variant="danger" onClick={() => doDelete('ONE')} loading={remove.isPending} className="justify-start">
              Chỉ xóa tiết này
            </Button>
            {lesson.seriesId && (
              <>
                <Button variant="secondary" onClick={() => doDelete('FOLLOWING')} disabled={busy} className="justify-start text-critical">
                  Xóa tiết này và các tuần sau (giữ tiết đã dạy)
                </Button>
                <Button variant="secondary" onClick={() => doDelete('SERIES')} disabled={busy} className="justify-start text-critical">
                  Xóa cả chuỗi lặp (giữ tiết đã dạy)
                </Button>
              </>
            )}
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setMode('view')} disabled={busy}>
              Quay lại
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

// ───────────────────────── Sự kiện cá nhân ─────────────────────────

export const EVENT_TYPES: Record<CalendarEventType, { label: string; cls: string; color: string }> = {
  MEETING: { label: 'Họp', cls: 'bg-grape-100 text-grape-600 border-grape-600/30', color: '#7c4dcc' },
  OBSERVATION: { label: 'Dự giờ', cls: 'bg-teal-100 text-teal-600 border-teal-600/30', color: '#0f8a85' },
  EXAM: { label: 'Kiểm tra', cls: 'bg-coral-100 text-coral-600 border-coral-600/30', color: '#e0603f' },
  LEAVE: { label: 'Nghỉ', cls: 'bg-critical-soft text-critical border-critical/30', color: '#c62f3b' },
  PERSONAL: { label: 'Cá nhân', cls: 'bg-sun-100 text-amber-600 border-amber-600/30', color: '#d48a0c' },
  OTHER: { label: 'Khác', cls: 'bg-ivory-100 text-muted border-ivory-300', color: '#5c6b80' },
};

/** Bảng màu gợi ý cho sự kiện */
export const EVENT_SWATCHES = ['#7c4dcc', '#d6336c', '#e0603f', '#d48a0c', '#2f9e44', '#0f8a85', '#1c7ed6', '#5c6b80'];

/** Màu thực tế của sự kiện: màu thầy cô chọn, nếu không thì màu theo loại. */
export const eventColor = (ev: Pick<CalendarEventItem, 'color' | 'type'>) => ev.color ?? EVENT_TYPES[ev.type].color;

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Màu hiển thị">
      {EVENT_SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value.toLowerCase() === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn('size-7 rounded-full border-2 transition-transform hover:scale-110', value.toLowerCase() === c ? 'border-ink ring-2 ring-offset-1 ring-navy-300' : 'border-white shadow')}
          style={{ background: c }}
        />
      ))}
      <label className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-muted" title="Màu khác">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-7 cursor-pointer rounded-full border border-ivory-300 bg-transparent p-0" />
        Màu khác
      </label>
    </div>
  );
}

export function EventDialog({ open, onClose, date, period }: { open: boolean; onClose: () => void; date: string | null; period?: number | null }) {
  const create = useCreateEvent();
  const [type, setType] = useState<CalendarEventType>('MEETING');
  const [title, setTitle] = useState('');
  const [day, setDay] = useState('');
  const [start, setStart] = useState('14:00');
  const [end, setEnd] = useState('16:00');
  /** PERIOD = chọn theo tiết (nằm gọn trong khung tiết), TIME = giờ tự do, ALLDAY = cả ngày */
  const [mode, setMode] = useState<'PERIOD' | 'TIME' | 'ALLDAY'>('PERIOD');
  const [pFrom, setPFrom] = useState(1);
  const [pTo, setPTo] = useState(1);
  const allDay = mode === 'ALLDAY';
  const [location, setLocation] = useState('');
  const [color, setColor] = useState(EVENT_TYPES.MEETING.color);
  const [colorTouched, setColorTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bell = useBellSchedule();
  const bellTimes = bell.times.slice(0, periodCount(bell)).map((b, i) => [i + 1, b] as const);

  useEffect(() => {
    if (!open) return;
    setDay(date ?? '');
    setTitle('');
    setLocation('');
    setMode('PERIOD');
    setPFrom(period ?? 1);
    setPTo(period ?? 1);
    setColorTouched(false);
    setError(null);
  }, [open, date, period]);

  // Màu đi theo loại sự kiện cho đến khi thầy cô tự chọn màu
  useEffect(() => {
    if (!colorTouched) setColor(EVENT_TYPES[type].color);
  }, [type, colorTouched]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError('Nhập tên sự kiện');
    if (!day) return setError('Chọn ngày');
    if (mode === 'PERIOD' && pTo < pFrom) return setError('Tiết kết thúc phải từ tiết bắt đầu trở đi');
    const bf = bellOf(bell, pFrom);
    const bt = bellOf(bell, pTo);
    if (mode === 'PERIOD' && (!bf || !bt)) return setError('Tiết đã chọn không có trong khung giờ');
    const s = allDay ? '00:00' : mode === 'PERIOD' ? bf!.start : start;
    const en = allDay ? '23:59' : mode === 'PERIOD' ? bt!.end : end;
    if (en <= s) return setError('Giờ kết thúc phải sau giờ bắt đầu');
    try {
      await create.mutateAsync({
        type,
        title: title.trim(),
        location: location || undefined,
        allDay,
        startAt: `${day}T${s}:00+07:00`,
        endAt: `${day}T${en}:00+07:00`,
        color: colorTouched ? color : null,
      });
      toast.success('Đã thêm sự kiện');
      onClose();
    } catch (err) {
      setError(errMsg(err, 'Không thêm được sự kiện'));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Thêm sự kiện"
      description="Họp tổ, dự giờ, coi thi, lịch cá nhân… hiện cùng thời khóa biểu."
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            Hủy
          </Button>
          <Button type="submit" form="create-event" loading={create.isPending}>
            Thêm
          </Button>
        </>
      }
    >
      <form id="create-event" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label="Loại" required>
          {(p) => (
            <Select {...p} value={type} onChange={(e) => setType(e.target.value as CalendarEventType)}>
              {Object.entries(EVENT_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Ngày" required>
          {(p) => <Input {...p} type="date" value={day} onChange={(e) => setDay(e.target.value)} />}
        </Field>
        <Field label="Tên sự kiện" required className="sm:col-span-2">
          {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="VD: Họp tổ Toán – Tin" />}
        </Field>
        <div role="radiogroup" aria-label="Thời gian" className="flex flex-wrap gap-1.5 sm:col-span-2">
          {(
            [
              ['PERIOD', 'Theo tiết'],
              ['TIME', 'Theo giờ'],
              ['ALLDAY', 'Cả ngày'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={mode === k}
              onClick={() => setMode(k)}
              className={cn('rounded-full border px-3 py-1 text-[13px]', mode === k ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white')}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === 'PERIOD' && (
          <>
            <Field label="Từ tiết">
              {(p) => (
                <Select
                  {...p}
                  value={pFrom}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPFrom(v);
                    if (pTo < v) setPTo(v);
                  }}
                >
                  {bellTimes.map(([k, b]) => (
                    <option key={k} value={k}>
                      {bell.unit} {k} ({b.start})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Đến hết tiết">
              {(p) => (
                <Select {...p} value={pTo} onChange={(e) => setPTo(Number(e.target.value))}>
                  {bellTimes
                    .filter(([k]) => k >= pFrom)
                    .map(([k, b]) => (
                      <option key={k} value={k}>
                        {bell.unit} {k} ({b.end})
                      </option>
                    ))}
                </Select>
              )}
            </Field>
          </>
        )}
        {mode === 'TIME' && (
          <>
            <Field label="Bắt đầu">{(p) => <Input {...p} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
            <Field label="Kết thúc">{(p) => <Input {...p} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          </>
        )}
        <Field label="Địa điểm" className="sm:col-span-2">
          {(p) => <Input {...p} value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} />}
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-[13px] font-medium">Màu trên thời khóa biểu</p>
          <ColorPicker
            value={color}
            onChange={(c) => {
              setColor(c);
              setColorTouched(true);
            }}
          />
          <p className="mt-1.5 text-[12px] text-subtle">Sự kiện có giờ sẽ hiện ngay trong ô các tiết trùng giờ; sự kiện cả ngày hiện ở hàng trên cùng.</p>
        </div>
        {error && <p role="alert" className="rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical sm:col-span-2">{error}</p>}
      </form>
    </Dialog>
  );
}

export function EventDetailDialog({ event, onClose }: { event: CalendarEventItem | null; onClose: () => void }) {
  const remove = useDeleteEvent();
  const update = useUpdateEvent();
  if (!event) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const t = EVENT_TYPES[event.type];
  const day = ymdOf(event.startAt);
  return (
    <Dialog
      open
      onClose={onClose}
      title={event.title}
      description={`${dowLong(day)}, ${dmy(day)}${event.allDay ? ' · Cả ngày' : ` · ${hhmm(event.startAt)}–${hhmm(event.endAt)}`}`}
      footer={
        <Button
          variant="danger"
          loading={remove.isPending}
          onClick={async () => {
            try {
              await remove.mutateAsync(event.id);
              toast.success('Đã xóa sự kiện');
              onClose();
            } catch (err) {
              toast.error(errMsg(err, 'Không xóa được'));
            }
          }}
        >
          <Trash2 aria-hidden className="size-4" /> Xóa sự kiện
        </Button>
      }
    >
      <div className="space-y-2 text-sm">
        <span className={cn('inline-block rounded-xs border px-1.5 text-[12px] font-medium', t.cls)}>{t.label}</span>
        {event.location && <p>Địa điểm: {event.location}</p>}
        {event.description && <p className="whitespace-pre-line text-muted">{event.description}</p>}
        <div className="border-t border-ivory-200 pt-3">
          <p className="mb-1.5 text-[13px] font-medium">Đổi màu hiển thị</p>
          <ColorPicker
            value={eventColor(event)}
            onChange={async (c) => {
              try {
                await update.mutateAsync({ id: event.id, color: c });
                toast.success('Đã đổi màu sự kiện');
                onClose();
              } catch (err) {
                toast.error(errMsg(err, 'Không đổi được màu'));
              }
            }}
          />
        </div>
      </div>
    </Dialog>
  );
}
