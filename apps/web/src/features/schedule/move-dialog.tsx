'use client';

import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { bellOf } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import type { CalendarEventItem, TimetableLesson } from '@/types/teaching';
import { useBellSchedule, useMoveLesson, useUpdateEvent } from './api';
import { eventColor } from './lesson-dialogs';
import { dmy, dowLong, hhmm, ymdOf } from './week-utils';

export type PendingMove =
  | { kind: 'lesson'; lesson: TimetableLesson; date: string; period: number; occupant: TimetableLesson | null }
  | { kind: 'event'; ev: CalendarEventItem; date: string; period: number | null };

const iso = (date: string, hm: string) => `${date}T${hm}:00+07:00`;
const addMinutes = (hm: string, mins: number) => {
  const t = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) + mins;
  const c = Math.min(Math.max(t, 0), 23 * 60 + 59);
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
};

/** Hộp xác nhận sau khi kéo thả tiết dạy hoặc sự kiện. */
export function MoveDialog({ pending, onClose }: { pending: PendingMove | null; onClose: () => void }) {
  const move = useMoveLesson();
  const updateEvent = useUpdateEvent();
  const bellSchedule = useBellSchedule();
  const [scope, setScope] = useState<'ONE' | 'FOLLOWING'>('ONE');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setScope('ONE');
    setError(null);
  }, [pending]);

  if (!pending) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const busy = move.isPending || updateEvent.isPending;
  const to = `${dowLong(pending.date)}, ${dmy(pending.date)}`;

  if (pending.kind === 'lesson') {
    const { lesson, occupant } = pending;
    const from = lesson.date.slice(0, 10);
    const bell = bellOf(bellSchedule, pending.period) ?? { start: lesson.startTime, end: lesson.endTime };
    const inSeries = !!lesson.seriesId;
    const sameWeekShift = Math.abs((Date.parse(pending.date) - Date.parse(from)) / 86_400_000) <= 6;
    const confirm = async () => {
      setError(null);
      try {
        const r = await move.mutateAsync({ id: lesson.id, date: pending.date, period: pending.period, scope: occupant ? 'ONE' : scope, swap: !!occupant });
        toast.success(occupant ? `Đã đổi chỗ lớp ${lesson.class.name} và lớp ${occupant.class.name}` : r.moved > 1 ? `Đã chuyển ${r.moved} tiết` : 'Đã chuyển tiết');
        onClose();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không chuyển được');
      }
    };
    return (
      <Dialog
        open
        onClose={onClose}
        dismissible={!busy}
        title={occupant ? 'Đổi chỗ hai tiết?' : 'Chuyển tiết dạy?'}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button onClick={confirm} loading={busy}>
              {occupant ? 'Đổi chỗ' : 'Chuyển'}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-[13px]">
          <Slot title={`Lớp ${lesson.class.name}`} line1={`${dowLong(from)}, ${dmy(from)}`} line2={`Tiết ${lesson.period} · ${lesson.startTime}`} />
          <ArrowRight aria-hidden className="size-5 text-subtle" />
          <Slot title={`Lớp ${lesson.class.name}`} line1={to} line2={`Tiết ${pending.period} · ${bell?.start ?? ''}`} highlight />
        </div>
        {occupant && (
          <p className="mt-3 rounded-sm bg-amber-100 px-3 py-2 text-[13px]">
            Ô này đang có <b>lớp {occupant.class.name}</b>. Lớp {occupant.class.name} sẽ được chuyển về {dowLong(from)} {dmy(from)}, tiết {lesson.period}.
          </p>
        )}
        {!occupant && inSeries && (
          <fieldset className="mt-4 space-y-2 text-[13px]">
            <legend className="mb-1 font-medium">Áp dụng cho</legend>
            <label className="flex items-center gap-2">
              <input type="radio" checked={scope === 'ONE'} onChange={() => setScope('ONE')} /> Chỉ tuần này
            </label>
            <label className={cn('flex items-center gap-2', !sameWeekShift && 'opacity-50')}>
              <input type="radio" disabled={!sameWeekShift} checked={scope === 'FOLLOWING'} onChange={() => setScope('FOLLOWING')} /> Tuần này và tất cả các tuần sau
              {!sameWeekShift && <span className="text-[12px] text-subtle">(chỉ khi chuyển trong cùng tuần)</span>}
            </label>
          </fieldset>
        )}
        <p className="mt-3 text-[12px] text-subtle">Giờ học lấy theo giờ chuông của tiết mới; có thể sửa lại giờ trong chi tiết tiết dạy.</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical">
            {error}
          </p>
        )}
      </Dialog>
    );
  }

  // ── Sự kiện ──
  const { ev } = pending;
  const fromDay = ymdOf(ev.startAt);
  const durMin = Math.max(15, Math.round((Date.parse(ev.endAt) - Date.parse(ev.startAt)) / 60000));
  let startHm: string;
  let endHm: string;
  let allDay = ev.allDay;
  if (pending.period) {
    const bell = bellOf(bellSchedule, pending.period) ?? { start: hhmm(ev.startAt), end: hhmm(ev.endAt) };
    startHm = bell.start;
    endHm = ev.allDay ? bell.end : addMinutes(bell.start, durMin);
    allDay = false;
  } else {
    startHm = ev.allDay ? '00:00' : hhmm(ev.startAt);
    endHm = ev.allDay ? '23:59' : addMinutes(startHm, durMin);
  }
  const confirm = async () => {
    setError(null);
    try {
      await updateEvent.mutateAsync({ id: ev.id, startAt: iso(pending.date, startHm), endAt: iso(pending.date, endHm), allDay });
      toast.success('Đã chuyển sự kiện');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không chuyển được');
    }
  };
  const color = eventColor(ev);
  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!busy}
      title="Chuyển sự kiện?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button onClick={confirm} loading={busy}>
            Chuyển
          </Button>
        </>
      }
    >
      <p className="mb-3 truncate rounded-sm border-l-4 px-3 py-1.5 font-semibold" style={{ borderColor: color, background: `${color}1f`, color }}>
        {ev.title}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-[13px]">
        <Slot title="Từ" line1={`${dowLong(fromDay)}, ${dmy(fromDay)}`} line2={ev.allDay ? 'Cả ngày' : `${hhmm(ev.startAt)}–${hhmm(ev.endAt)}`} />
        <ArrowRight aria-hidden className="size-5 text-subtle" />
        <Slot title={pending.period ? `Tiết ${pending.period}` : 'Đến'} line1={to} line2={allDay ? 'Cả ngày' : `${startHm}–${endHm}`} highlight />
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-xs bg-critical-soft px-3 py-2 text-[13px] text-critical">
          {error}
        </p>
      )}
    </Dialog>
  );
}

function Slot({ title, line1, line2, highlight }: { title: string; line1: string; line2: string; highlight?: boolean }) {
  return (
    <div className={cn('min-w-0 rounded-sm border px-3 py-2', highlight ? 'border-sky-600 bg-sky-100' : 'border-ivory-300 bg-ivory-50')}>
      <div className="truncate font-semibold">{title}</div>
      <div className="truncate text-muted">{line1}</div>
      <div className="tabular truncate text-muted">{line2}</div>
    </div>
  );
}
