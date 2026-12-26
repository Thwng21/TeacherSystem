'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Clock,
  Copy,
  List,
  Moon,
  Palette,
  PenLine,
  Plus,
  Printer,
  Sun,
  Sunset,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { BELL_PRESETS, bellOf, bellSessions, periodCount, TIMETABLE_STATUS_LABELS, type BellSchedule } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import type { CalendarEventItem, TimetableLesson } from '@/types/teaching';
import { Dialog } from '@/components/ui/dialog';
import { useBellSchedule, useTimetable } from './api';
import { BellScheduleDialog } from './bell-dialog';
import { BulkColorDialog, BulkDeleteDialog, BulkEditDialog, lessonSwatch } from './bulk-dialogs';
import { CreateLessonDialog, EventDetailDialog, EventDialog, eventColor, LessonDetailDialog } from './lesson-dialogs';
import { MoveDialog, type PendingMove } from './move-dialog';
import { useDragMove, type DragItem } from './use-drag';
import { addDays, classColor, dayMonth, dmy, dowLong, dowShort, hhmm, isoWeek, startOfWeek, todayYmd, weekDays, ymdOf } from './week-utils';

// ───────────────────────── Ô tiết dạy & sự kiện ─────────────────────────

function LessonChip({
  lesson,
  onOpen,
  dense = false,
  selected,
}: {
  lesson: TimetableLesson;
  onOpen: (e: React.MouseEvent) => void;
  dense?: boolean;
  /** undefined = không ở chế độ chọn nhiều */
  selected?: boolean;
}) {
  const sw = lessonSwatch(lesson);
  const off = lesson.status === 'CANCELLED' || lesson.status === 'RESCHEDULED';
  const selecting = selected !== undefined;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={selecting ? selected : undefined}
      title={`Lớp ${lesson.class.name} · ${lesson.startTime}–${lesson.endTime}${lesson.room ? ` · ${lesson.room}` : ''} · ${TIMETABLE_STATUS_LABELS[lesson.status]}`}
      className={cn(
        'relative flex h-full min-h-0 w-full min-w-0 flex-col items-start overflow-hidden rounded-[4px] border-l-[3px] text-left transition-shadow hover:shadow-paper focus-visible:shadow-paper',
        dense ? 'px-1 py-0.5' : 'px-1 py-0.5 md:px-2 md:py-1.5',
        sw.className,
        off && !selected && 'opacity-55',
        selected && 'ring-2 ring-inset ring-navy-900',
        selecting && !selected && 'opacity-70 hover:opacity-100',
      )}
      style={sw.style}
    >
      {selecting && (
        <span
          aria-hidden
          className={cn(
            'absolute right-0.5 top-0.5 z-[1] grid size-3.5 place-items-center rounded-full border text-[9px] leading-none md:size-4 md:text-[10px] print:hidden',
            selected ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-300 bg-white/90',
          )}
        >
          {selected ? '✓' : ''}
        </span>
      )}
      <span
        className={cn(
          'w-full truncate font-semibold text-navy-900',
          dense ? 'text-[10.5px] leading-[13px]' : 'text-[10.5px] leading-[13px] md:font-serif md:text-[15px] md:leading-5',
          off && 'line-through',
          selecting && 'pr-3.5 md:pr-4',
        )}
        style={sw.labelStyle}
      >
        {lesson.class.name}
      </span>
      {!dense && (
        <span className="tabular hidden w-full truncate text-[11.5px] leading-4 text-muted md:block print:!hidden">
          {lesson.startTime}–{lesson.endTime}
          {lesson.room ? ` · ${lesson.room}` : ''}
        </span>
      )}
      {lesson.room && <span className="hidden w-full truncate text-[9.5px] leading-3 text-muted print:block">{lesson.room}</span>}
      {lesson.status !== 'SCHEDULED' && (
        <>
          {/* điện thoại: chấm trạng thái; máy tính: chữ */}
          <span
            aria-hidden
            className={cn(
              'absolute right-0.5 top-0.5 size-1.5 rounded-full md:hidden',
              selecting && 'hidden',
              lesson.status === 'TAUGHT' ? 'bg-positive' : lesson.status === 'MAKEUP' ? 'bg-warning' : 'bg-critical',
            )}
          />
          {!dense && (
            <span
              className={cn(
                'mt-auto hidden truncate pt-0.5 text-[10.5px] font-semibold uppercase tracking-wide md:block print:!hidden',
                lesson.status === 'TAUGHT' ? 'text-positive' : lesson.status === 'MAKEUP' ? 'text-warning' : 'text-critical',
              )}
            >
              {lesson.status === 'TAUGHT' ? '✓ ' : ''}
              {TIMETABLE_STATUS_LABELS[lesson.status]}
            </span>
          )}
        </>
      )}
    </button>
  );
}

function EventChip({ ev, onOpen, showTime = true }: { ev: CalendarEventItem; onOpen: () => void; showTime?: boolean }) {
  const color = eventColor(ev);
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${ev.title}${ev.allDay ? ' (cả ngày)' : ` · ${hhmm(ev.startAt)}–${hhmm(ev.endAt)}`}${ev.location ? ` · ${ev.location}` : ''}`}
      className="flex h-full min-h-0 w-full min-w-0 items-start gap-1 overflow-hidden rounded-[4px] border-l-[3px] px-1 py-0.5 text-left text-[10.5px] font-semibold leading-[13px] md:text-[11.5px] md:leading-4"
      style={{ borderColor: color, background: `${color}1f`, color }}
    >
      <span className="min-w-0 truncate">
        {showTime && !ev.allDay && <span className="tabular hidden font-normal md:inline">{hhmm(ev.startAt)} </span>}
        {ev.title}
      </span>
    </button>
  );
}

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** Sự kiện có giờ nằm trùng tiết nào thì hiện ở tiết đó (theo giờ chuông mặc định). */
function periodsOf(ev: CalendarEventItem, bell: BellSchedule): number[] {
  if (ev.allDay) return [];
  const s = toMin(hhmm(ev.startAt));
  const e = ymdOf(ev.endAt) !== ymdOf(ev.startAt) ? 24 * 60 : toMin(hhmm(ev.endAt));
  return bell.times
    .map((b, i) => ({ b, p: i + 1 }))
    .filter(({ b }) => toMin(b.start) < e && toMin(b.end) > s)
    .map(({ p }) => p);
}

const SESSION_ICONS = [Sun, Sunset, Moon, Clock];

// ───────────────────────── Trang ─────────────────────────

export function SchedulePage() {
  const today = todayYmd();
  const [monday, setMonday] = useState(() => startOfWeek(today));
  const [mobileDay, setMobileDay] = useState(today);
  const [mobileView, setMobileView] = useState<'week' | 'day'>('week');
  const days = weekDays(monday, 7);
  const q = useTimetable(days[0], days[6]);

  const [creating, setCreating] = useState<{
    date: string;
    period: number;
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [opened, setOpened] = useState<TimetableLesson | null>(null);
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [eventOpen, setEventOpen] = useState(false);
  const [openedEvent, setOpenedEvent] = useState<CalendarEventItem | null>(null);
  const [eventPeriod, setEventPeriod] = useState<number | null>(null);
  const [cellMenu, setCellMenu] = useState<{
    date: string;
    period: number;
  } | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  /** Buổi đang thu gọn trên màn hình (theo thứ tự buổi; bản in vẫn hiện đủ) */
  const [hiddenSessions, setHiddenSessions] = useState<Set<number>>(() => new Set());
  const [bellOpen, setBellOpen] = useState(false);
  const bell = useBellSchedule();
  /** Tiết đang được sao chép (chế độ "dán"): bấm ô trống để dán — mở hộp chỉnh chi tiết đã điền sẵn */
  const [clip, setClip] = useState<TimetableLesson | null>(null);
  const [copySrc, setCopySrc] = useState<TimetableLesson | null>(null);
  /** Chế độ chọn nhiều tiết (giữ lựa chọn khi chuyển tuần) */
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Map<string, TimetableLesson>>(() => new Map());
  const [bulkColor, setBulkColor] = useState<'color' | 'labelColor' | null>(null);
  const [bulkEdit, setBulkEdit] = useState(false);
  const [bulkDelete, setBulkDelete] = useState(false);
  const pickedIds = [...picked.keys()];
  const pickedList = [...picked.values()];

  const togglePick = (l: TimetableLesson) =>
    setPicked((m) => {
      const n = new Map(m);
      if (n.has(l.id)) n.delete(l.id);
      else n.set(l.id, l);
      return n;
    });
  const pickMany = (ls: TimetableLesson[]) =>
    setPicked((m) => {
      const n = new Map(m);
      const allIn = ls.length > 0 && ls.every((l) => n.has(l.id));
      for (const l of ls) {
        if (allIn) n.delete(l.id);
        else n.set(l.id, l);
      }
      return n;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Map());
  };
  /** Sau khi sửa/xoá: bỏ chọn nhưng vẫn ở chế độ chọn để làm tiếp */
  const bulkDone = () => {
    setBulkColor(null);
    setBulkEdit(false);
    setBulkDelete(false);
    setPicked(new Map());
  };
  /** Bấm vào tiết: đang chọn nhiều → chọn/bỏ; Shift/Ctrl + bấm → vào chế độ chọn nhiều */
  const onLessonClick = (l: TimetableLesson) => (e: React.MouseEvent) => {
    if (selecting || e.shiftKey || e.ctrlKey || e.metaKey) {
      if (!selecting) setSelecting(true);
      togglePick(l);
      return;
    }
    setOpened(l);
  };

  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !bulkColor && !bulkEdit && !bulkDelete && stopSelecting();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting, bulkColor, bulkEdit, bulkDelete]);

  useEffect(() => {
    if (!clip) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !createOpen && setClip(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clip, createOpen]);

  const lessons = useMemo(() => q.data?.lessons ?? [], [q.data]);
  const events = useMemo(() => q.data?.events ?? [], [q.data]);

  const cell = useMemo(() => {
    const m = new Map<string, TimetableLesson[]>();
    for (const l of lessons) {
      const k = `${l.date.slice(0, 10)}#${l.period}`;
      m.set(k, [...(m.get(k) ?? []), l]);
    }
    for (const v of m.values()) v.sort((a, b) => Number(a.status === 'RESCHEDULED') - Number(b.status === 'RESCHEDULED'));
    return m;
  }, [lessons]);

  // Sự kiện: có giờ trùng tiết → vào ô tiết; còn lại (cả ngày, ngoài giờ học) → hàng "Cả ngày"
  const { eventCell, allDayOn } = useMemo(() => {
    const ec = new Map<string, CalendarEventItem[]>();
    const ad = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      const d = ymdOf(ev.startAt);
      const ps = periodsOf(ev, bell);
      if (!ps.length) ad.set(d, [...(ad.get(d) ?? []), ev]);
      for (const p of ps) ec.set(`${d}#${p}`, [...(ec.get(`${d}#${p}`) ?? []), ev]);
    }
    return { eventCell: ec, allDayOn: ad };
  }, [events, bell]);

  // Các buổi theo khung giờ của thầy; tiết đã xếp nằm ngoài khung (vd khung bị rút gọn) → thêm hàng "Ngoài khung giờ"
  const blocks = useMemo(() => {
    const total = periodCount(bell);
    const bs = bellSessions(bell).map((s) => ({ label: s.label, periods: s.periods, icon: SESSION_ICONS[s.index] ?? Clock, index: s.index }));
    const extra = [...new Set(lessons.map((l) => l.period).filter((p) => p > total))].sort((a, b) => a - b);
    if (extra.length) bs.push({ label: 'Ngoài khung giờ', periods: extra, icon: Clock, index: -1 });
    return bs;
  }, [bell, lessons]);
  const allPeriods = blocks.flatMap((b) => b.periods);
  const eventsOn = (d: string) => events.filter((e) => ymdOf(e.startAt) === d);

  const active = lessons.filter((l) => l.status !== 'RESCHEDULED');
  const stats = {
    total: active.filter((l) => l.status !== 'CANCELLED').length,
    taught: active.filter((l) => l.status === 'TAUGHT').length,
    cancelled: active.filter((l) => l.status === 'CANCELLED').length,
    classes: new Set(active.map((l) => l.class.id)).size,
  };
  const legend = [...new Map(active.map((l) => [l.class.id, l.class])).values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  const go = (delta: number) => {
    const m = addDays(monday, delta * 7);
    setMonday(m);
    setMobileDay(m);
  };
  const goToday = () => {
    setMonday(startOfWeek(today));
    setMobileDay(today);
  };
  const openCreate = (date: string, period: number, from: TimetableLesson | null = null) => {
    setCopySrc(from);
    setCreating({ date, period });
    setCreateOpen(true);
  };
  /** Ô trống: đang sao chép → dán; không thì xếp tiết mới */
  const fillCell = (date: string, period: number) => openCreate(date, period, clip);
  const startCopy = (l: TimetableLesson) => {
    setOpened(null);
    setClip(l);
    toast.info(`Đã sao chép lớp ${l.class.name}. Bấm vào ô trống để dán.`);
  };
  const openEvent = (date: string, period: number | null = null) => {
    setEventDate(date);
    setEventPeriod(period);
    setEventOpen(true);
  };
  /** Bấm ô trống: máy tính chọn ngay nửa trên/dưới; điện thoại hiện hộp chọn */
  const onEmptyCell = (date: string, period: number) => (clip ? fillCell(date, period) : setCellMenu({ date, period }));

  // ── Kéo thả (giữ Ctrl/Alt khi thả = sao chép) ──
  const { drag, onPointerDown, guardClick, ghost } = useDragMove<TimetableLesson | CalendarEventItem>(
    useCallback(
      (item: DragItem<TimetableLesson | CalendarEventItem>, target: string, { copy }: { copy: boolean }) => {
        const [date, slot] = target.split('#');
        if (item.kind === 'lesson') {
          const lesson = item.data as TimetableLesson;
          if (slot === 'ev') return;
          const period = Number(slot);
          if (copy) {
            setCopySrc(lesson);
            setCreating({ date, period });
            setCreateOpen(true);
            return;
          }
          if (lesson.date.slice(0, 10) === date && lesson.period === period) return;
          if (lesson.status === 'TAUGHT') {
            toast.warning('Tiết đã dạy không chuyển được. Giữ Ctrl (hoặc Alt) khi thả để sao chép.');
            return;
          }
          const occupant = (cell.get(target) ?? []).find((l) => l.id !== lesson.id && l.status !== 'RESCHEDULED') ?? null;
          setPendingMove({ kind: 'lesson', lesson, date, period, occupant });
        } else {
          const ev = item.data as CalendarEventItem;
          const period = slot === 'ev' ? null : Number(slot);
          setPendingMove({ kind: 'event', ev, date, period });
        }
      },
      [cell],
    ),
  );
  // Tiết đã dạy vẫn kéo được để sao chép (Ctrl); tiết đã đổi đi thì không
  const canDragLesson = (l: TimetableLesson) => !selecting && l.status !== 'RESCHEDULED';
  const dragLesson = (l: TimetableLesson) =>
    canDragLesson(l)
      ? {
          onPointerDown: onPointerDown({
            kind: 'lesson',
            data: l,
            label: `Lớp ${l.class.name}`,
            color: '#1e2b4a',
          }),
          onClickCapture: guardClick,
        }
      : {};
  const dragEvent = (ev: CalendarEventItem) => ({
    onPointerDown: onPointerDown({
      kind: 'event',
      data: ev,
      label: ev.title,
      color: eventColor(ev),
    }),
    onClickCapture: guardClick,
  });
  const dropCls = (key: string) => (drag?.over === key ? 'ring-2 ring-inset ring-sky-600 bg-sky-100/70' : drag ? 'bg-ivory-50/40' : '');

  return (
    <div>
      {/* In: khổ A4 ngang, giữ màu, sáng + chiều trên một trang */}
      <style>{'@media print { @page { size: A4 landscape; margin: 8mm; } .print-area { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }'}</style>

      <PageHeader
        eyebrow="Chuẩn bị bài dạy"
        title="Thời khóa biểu của thầy"
        description="Bấm vào ô trống để xếp tiết, bấm vào tiết để đánh dấu đã dạy, nghỉ, đổi tiết. Sự kiện có giờ tự hiện trong ô các tiết trùng giờ, với màu thầy chọn."
        actions={
          <>
            <Button variant={selecting ? 'primary' : 'secondary'} onClick={() => (selecting ? stopSelecting() : setSelecting(true))} aria-pressed={selecting}>
              <CheckSquare aria-hidden className="size-4" /> {selecting ? 'Thoát chọn nhiều' : 'Chọn nhiều tiết'}
            </Button>
            <Button variant="secondary" onClick={() => setBellOpen(true)}>
              <Clock aria-hidden className="size-4" /> Khung giờ
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden className="size-4" /> In tuần
            </Button>
            <Button variant="secondary" onClick={() => openEvent(mobileDay)}>
              <CalendarPlus aria-hidden className="size-4" /> Sự kiện
            </Button>
            <Button onClick={() => openCreate(mobileDay, 1)}>
              <Plus aria-hidden className="size-4" /> Xếp tiết dạy
            </Button>
          </>
        }
      />

      {/* Thanh điều khiển tuần */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-sm border border-ivory-300 bg-white">
          <button type="button" onClick={() => go(-1)} className="grid size-9 place-items-center text-muted hover:text-ink" aria-label="Tuần trước">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" onClick={goToday} className="h-9 border-x border-ivory-300 px-3 text-[13px] font-medium hover:bg-ivory-100">
            Hôm nay
          </button>
          <button type="button" onClick={() => go(1)} className="grid size-9 place-items-center text-muted hover:text-ink" aria-label="Tuần sau">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
        <div className="min-w-0">
          <div className="font-serif text-[18px] font-semibold text-navy-900">
            {dmy(days[0])} – {dmy(days[6])}
          </div>
          <div className="text-[12px] text-subtle">Tuần {isoWeek(monday)} trong năm</div>
        </div>
        {/* Điện thoại: chọn xem cả tuần hoặc từng ngày */}
        <div role="tablist" aria-label="Cách xem" className="ml-auto flex rounded-sm border border-ivory-300 bg-white p-0.5 md:hidden">
          {(
            [
              ['week', 'Cả tuần', CalendarDays],
              ['day', 'Từng ngày', List],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={mobileView === k}
              onClick={() => setMobileView(k)}
              className={cn('inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1.5 text-[12.5px] font-medium', mobileView === k ? 'bg-navy-900 text-ivory-50' : 'text-muted')}
            >
              <Icon aria-hidden className="size-3.5" /> {label}
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap gap-2 text-[12.5px] md:ml-auto md:w-auto">
          <span className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-600">
            <b className="tabular">{stats.total}</b> tiết
          </span>
          <span className="rounded-full bg-positive-soft px-2.5 py-1 text-positive">
            <b className="tabular">{stats.taught}</b> đã dạy
          </span>
          {stats.cancelled > 0 && (
            <span className="rounded-full bg-critical-soft px-2.5 py-1 text-critical">
              <b className="tabular">{stats.cancelled}</b> nghỉ
            </span>
          )}
          <span className="rounded-full bg-ivory-100 px-2.5 py-1 text-muted">
            <b className="tabular">{stats.classes}</b> lớp
          </span>
          {events.length > 0 && (
            <span className="rounded-full bg-grape-100 px-2.5 py-1 text-grape-600">
              <b className="tabular">{events.length}</b> sự kiện
            </span>
          )}
        </div>
      </div>

      {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}

      {/* Thanh chế độ dán khi đang sao chép một tiết */}
      {clip && (
        <div
          role="status"
          className="sticky top-2 z-20 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border border-grape-600/30 bg-grape-100 px-3 py-2 text-[13px] shadow-paper print:hidden"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-100 text-navy-700">
            <Copy aria-hidden className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="break-words font-semibold text-grape-600">
              Đang sao chép: Lớp {clip.class.name} · Tiết {clip.period} · {clip.startTime}–{clip.endTime}
              {clip.room ? ` · ${clip.room}` : ''}
            </div>
            <div className="text-muted">
              Bấm vào <b>ô trống</b> (có thể sang tuần khác) để dán. Mỗi lần dán đều mở hộp chỉnh chi tiết — sửa lớp, ngày, tiết, giờ, phòng, ghi chú trước khi lưu.
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setClip(null)} className="shrink-0">
            <X aria-hidden className="size-4" /> Xong
          </Button>
        </div>
      )}

      {/* Thanh chọn nhiều tiết */}
      {selecting && (
        <div
          role="region"
          aria-label="Thao tác với các tiết đã chọn"
          className="sticky top-2 z-20 mt-4 rounded-sm border border-navy-300 bg-white px-3 py-2.5 text-[13px] shadow-paper print:hidden"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-900 font-semibold text-white tabular">{picked.size}</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-navy-900">{picked.size ? `Đã chọn ${picked.size} tiết` : 'Bấm vào các tiết để chọn'}</div>
              <div className="text-[12px] text-muted">
                Chọn được ở nhiều tuần. Mẹo: giữ <kbd className="rounded-xs border border-ivory-300 bg-ivory-50 px-1 text-[11px]">Shift</kbd> rồi bấm một tiết để vào nhanh chế độ
                này.
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={stopSelecting} className="shrink-0">
              <X aria-hidden className="size-4" /> Xong
            </Button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-medium text-subtle">Chọn nhanh:</span>
            <button
              type="button"
              onClick={() => pickMany(lessons.filter((l) => l.status !== 'RESCHEDULED'))}
              className="rounded-full border border-ivory-300 px-2.5 py-1 text-[12px] font-medium hover:border-navy-300 hover:bg-ivory-100"
            >
              Cả tuần này
            </button>
            {legend.map((c) => {
              const ls = active.filter((l) => l.class.id === c.id);
              const all = ls.every((l) => picked.has(l.id));
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pickMany(ls)}
                  aria-pressed={all}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium',
                    all ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 hover:border-navy-300 hover:bg-ivory-100',
                  )}
                >
                  <span aria-hidden className={cn('size-2 rounded-full', classColor(c.id).dot)} /> {c.name}
                  <span className={cn('tabular', all ? 'text-white/80' : 'text-subtle')}>{ls.length}</span>
                </button>
              );
            })}
            {picked.size > 0 && (
              <button type="button" onClick={() => setPicked(new Map())} className="ml-1 text-[12px] text-navy-700 hover:underline">
                Bỏ chọn tất cả
              </button>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button size="sm" variant="secondary" disabled={!picked.size} onClick={() => setBulkColor('color')}>
              <Palette aria-hidden className="size-4 text-grape-600" /> Đổi màu ô
            </Button>
            <Button size="sm" variant="secondary" disabled={!picked.size} onClick={() => setBulkColor('labelColor')}>
              <Type aria-hidden className="size-4 text-coral-600" /> Màu tên lớp
            </Button>
            <Button size="sm" variant="secondary" disabled={!picked.size} onClick={() => setBulkEdit(true)}>
              <PenLine aria-hidden className="size-4 text-sky-600" /> Sửa thông tin
            </Button>
            <Button size="sm" variant="danger" disabled={!picked.size} onClick={() => setBulkDelete(true)}>
              <Trash2 aria-hidden className="size-4" /> Xoá
            </Button>
          </div>
        </div>
      )}

      {/* ───────── Điện thoại: xem từng ngày ───────── */}
      {mobileView === 'day' && (
        <div className="mt-5 md:hidden print:hidden">
          <div role="tablist" aria-label="Chọn ngày" className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const count = lessons.filter((l) => l.date.slice(0, 10) === d && l.status !== 'RESCHEDULED').length + eventsOn(d).length;
              const sel = d === mobileDay;
              return (
                <button
                  key={d}
                  role="tab"
                  aria-selected={sel}
                  type="button"
                  onClick={() => setMobileDay(d)}
                  className={cn(
                    'flex flex-col items-center rounded-sm border py-1.5 text-[11px] transition-colors',
                    sel ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white text-muted',
                    d === today && !sel && 'border-sun-500',
                  )}
                >
                  <span className="font-semibold">{dowShort(d)}</span>
                  <span className="tabular text-[13px]">{d.slice(8, 10)}</span>
                  <span aria-hidden className={cn('mt-0.5 size-1.5 rounded-full', count ? (sel ? 'bg-sun-500' : 'bg-sky-600') : 'bg-transparent')} />
                </button>
              );
            })}
          </div>
          <div className="mb-2 mt-4 flex items-baseline justify-between">
            <h2 className="font-serif text-[18px] font-semibold text-navy-900">
              {dowLong(mobileDay)}, {dayMonth(mobileDay)}
            </h2>
            <button type="button" onClick={() => openEvent(mobileDay)} className="text-[12.5px] font-medium text-navy-700">
              + Sự kiện
            </button>
          </div>
          {(allDayOn.get(mobileDay) ?? []).length > 0 && (
            <div className="mb-3 space-y-1">
              {(allDayOn.get(mobileDay) ?? []).map((ev) => (
                <div key={ev.id} className="h-8">
                  <EventChip ev={ev} onOpen={() => setOpenedEvent(ev)} />
                </div>
              ))}
            </div>
          )}
          {q.isPending ? (
            <Skeleton className="h-60" />
          ) : (
            <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-200 bg-white">
              {allPeriods.map((p) => {
                const ls = cell.get(`${mobileDay}#${p}`) ?? [];
                const evs = eventCell.get(`${mobileDay}#${p}`) ?? [];
                return (
                  <li key={p} className="grid grid-cols-[52px_1fr] items-stretch gap-2 p-2">
                    <div className="flex flex-col items-center justify-center rounded-xs bg-ivory-100 py-1">
                      <span className="text-[10px] font-semibold uppercase text-subtle">{bell.unit}</span>
                      <span className="tabular font-serif text-[20px] font-semibold leading-6 text-navy-900">{p}</span>
                      {bellOf(bell, p) && <span className="tabular text-[10px] leading-3 text-subtle">{bellOf(bell, p)!.start}</span>}
                    </div>
                    {ls.length || evs.length ? (
                      <div className="flex min-w-0 flex-col gap-1">
                        {ls.map((l) => (
                          <div key={l.id} className="h-11">
                            <LessonChip lesson={l} onOpen={onLessonClick(l)} selected={selecting ? picked.has(l.id) : undefined} />
                          </div>
                        ))}
                        {evs.map((ev) => (
                          <div key={ev.id} className="h-8">
                            <EventChip ev={ev} onOpen={() => setOpenedEvent(ev)} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fillCell(mobileDay, p)}
                        className={cn(
                          'flex min-h-11 min-w-0 items-center gap-1.5 rounded-xs border border-dashed px-3 text-[13px]',
                          clip ? 'border-grape-600/50 bg-grape-100/60 font-medium text-grape-600' : 'border-ivory-300 text-subtle hover:border-navy-300 hover:text-ink',
                        )}
                      >
                        {clip ? (
                          <>
                            <ClipboardPaste aria-hidden className="size-3.5 shrink-0" />{' '}
                            <span className="truncate">
                              Dán lớp {clip.class.name} vào tiết {p}
                            </span>
                          </>
                        ) : (
                          <>
                            <Plus aria-hidden className="size-3.5" /> Xếp tiết {p}
                          </>
                        )}
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {/* ───────── Lưới tuần: máy tính, điện thoại (gọn) và bản in ───────── */}
      <div className={cn('print-area mt-5', mobileView === 'day' && 'hidden md:block')}>
        <div className="mb-2 hidden print:block">
          <h2 className="font-serif text-[16px] font-semibold">
            Thời khóa biểu tuần {dmy(days[0])} – {dmy(days[6])} (tuần {isoWeek(monday)})
          </h2>
        </div>
        <div className="overflow-hidden rounded-sm border border-ivory-300 bg-white shadow-paper print:rounded-none print:shadow-none">
          <div className="grid grid-cols-[22px_repeat(7,minmax(0,1fr))] md:grid-cols-[56px_repeat(7,minmax(0,1fr))] print:!grid-cols-[40px_repeat(7,minmax(0,1fr))]">
            {/* Hàng tiêu đề ngày */}
            <div className="border-b border-r border-ivory-300 bg-ivory-100" />
            {days.map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setMobileDay(d);
                  setMobileView('day');
                }}
                className={cn(
                  'border-b border-r border-ivory-300 px-0.5 py-1 text-center last:border-r-0 md:pointer-events-none md:px-2 md:py-2',
                  d === today ? 'bg-sun-100' : i === 6 ? 'bg-coral-100/60' : 'bg-ivory-100',
                )}
              >
                <div
                  className={cn('text-[10px] font-semibold uppercase md:text-[12px] md:tracking-wide', d === today ? 'text-amber-600' : i === 6 ? 'text-coral-600' : 'text-subtle')}
                >
                  <span className="md:hidden print:hidden">{dowShort(d)}</span>
                  <span className="hidden md:inline print:inline">{dowLong(d)}</span>
                </div>
                <div className="tabular font-serif text-[12px] font-semibold leading-4 text-navy-900 md:text-[17px] md:leading-6">
                  <span className="md:hidden print:hidden">{d.slice(8, 10)}</span>
                  <span className="hidden md:inline print:inline">{dayMonth(d)}</span>
                </div>
              </button>
            ))}

            {/* Hàng sự kiện cả ngày / ngoài giờ học */}
            <div className="flex items-center justify-center border-b border-r border-ivory-300 bg-ivory-50 text-[8px] font-semibold uppercase leading-[10px] text-subtle md:text-[10.5px]">
              <span className="[writing-mode:vertical-rl] md:[writing-mode:horizontal-tb]">Sự kiện</span>
            </div>
            {days.map((d) => (
              <div
                key={`ev-${d}`}
                data-drop={`${d}#ev`}
                className={cn('min-h-8 space-y-0.5 border-b border-r border-ivory-300 p-0.5 last:border-r-0 md:min-h-9 md:p-1', dropCls(`${d}#ev`))}
              >
                {(allDayOn.get(d) ?? []).map((ev) => (
                  <div key={ev.id} className="h-5 cursor-grab touch-manipulation select-none [-webkit-touch-callout:none] md:h-6" {...dragEvent(ev)}>
                    <EventChip ev={ev} onOpen={() => setOpenedEvent(ev)} />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => openEvent(d)}
                  className="w-full rounded-xs py-0.5 text-[10px] text-subtle/70 transition-colors hover:bg-ivory-100 hover:text-navy-700 md:text-[11px] print:hidden"
                  aria-label={`Thêm sự kiện ${dowLong(d)} ${dayMonth(d)}`}
                >
                  +<span className="hidden md:inline"> sự kiện</span>
                </button>
              </div>
            ))}

            {blocks.map((b) => ({ ...b, hidden: hiddenSessions.has(b.index) })).map((block) => (
              <Fragment key={`${block.index}-${block.label}`}>
                <div className="border-b border-r border-ivory-300 bg-navy-900 py-0.5 text-center">
                  <block.icon aria-hidden className="mx-auto size-3 text-sun-500 md:size-3.5" />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHiddenSessions((s) => {
                      const n = new Set(s);
                      if (n.has(block.index)) n.delete(block.index);
                      else n.add(block.index);
                      return n;
                    })
                  }
                  aria-expanded={!block.hidden}
                  title={block.hidden ? 'Mở buổi này' : 'Thu gọn buổi này (bản in vẫn có)'}
                  className="chalkboard col-span-7 flex items-center gap-2 border-b border-ivory-300 px-2 py-0.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-ivory-50/90 md:px-3 md:text-[11px]"
                >
                  <span className="truncate">{block.label}</span>
                  {block.periods.length > 0 && bellOf(bell, block.periods[0]) && (
                    <span className="tabular hidden font-normal normal-case tracking-normal text-ivory-50/60 sm:inline">
                      {bellOf(bell, block.periods[0])!.start}–{bellOf(bell, block.periods[block.periods.length - 1])?.end}
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-0.5 font-normal normal-case tracking-normal text-ivory-50/70 print:hidden">
                    {block.hidden ? `${block.periods.length} ${bell.unit.toLowerCase()} · mở` : 'thu gọn'}
                    <ChevronDown aria-hidden className={cn('size-3 transition-transform', block.hidden && '-rotate-90')} />
                  </span>
                </button>
                {block.periods.map((p) => (
                  <Fragment key={p}>
                    <div className={cn('flex flex-col items-center justify-center border-b border-r border-ivory-300 bg-ivory-50', block.hidden && 'hidden print:flex')}>
                      <span className="hidden text-[10px] font-semibold uppercase text-subtle md:block">{bell.unit}</span>
                      <span className="tabular font-serif text-[12px] font-semibold leading-4 text-navy-900 md:text-[20px] md:leading-6 print:!text-[13px] print:!leading-4">
                        {p}
                      </span>
                      <span className="tabular hidden text-[9px] leading-3 text-subtle md:block print:block">{bellOf(bell, p)?.start}</span>
                    </div>
                    {days.map((d, i) => {
                      const ls = cell.get(`${d}#${p}`) ?? [];
                      const evs = eventCell.get(`${d}#${p}`) ?? [];
                      const items = ls.length + evs.length;
                      return (
                        <div
                          key={`${d}-${p}`}
                          data-drop={`${d}#${p}`}
                          className={cn(
                            'group/cell relative h-11 border-b border-r border-ivory-200 p-0.5 last:border-r-0 md:h-[76px] md:p-1 print:!h-[34px]',
                            d === today ? 'bg-sun-100/35' : i === 6 && 'bg-coral-100/20',
                            dropCls(`${d}#${p}`),
                            block.hidden && 'hidden print:block',
                          )}
                        >
                          {q.isPending ? (
                            <Skeleton className="h-full" />
                          ) : items ? (
                            <div className="flex h-full flex-col gap-0.5 md:gap-1">
                              {ls.map((l) => (
                                <div key={l.id} className={cn('min-h-0 flex-1 select-none [-webkit-touch-callout:none]', canDragLesson(l) && 'cursor-grab')} {...dragLesson(l)}>
                                  <LessonChip lesson={l} dense={items > 1} onOpen={onLessonClick(l)} selected={selecting ? picked.has(l.id) : undefined} />
                                </div>
                              ))}
                              {evs.map((ev) => (
                                <div key={ev.id} className="min-h-0 flex-1 cursor-grab select-none [-webkit-touch-callout:none]" {...dragEvent(ev)}>
                                  <EventChip ev={ev} showTime={items === 1} onOpen={() => setOpenedEvent(ev)} />
                                </div>
                              ))}
                            </div>
                          ) : clip ? (
                            <button
                              type="button"
                              onClick={() => fillCell(d, p)}
                              aria-label={`Dán lớp ${clip.class.name} vào tiết ${p}, ${dowLong(d)} ${dayMonth(d)}`}
                              title={`Dán lớp ${clip.class.name} vào ô này`}
                              className="flex size-full min-w-0 items-center justify-center gap-1 rounded-xs border border-dashed border-grape-600/40 text-[11.5px] font-medium text-grape-600/70 transition-colors hover:border-grape-600 hover:bg-grape-100 hover:text-grape-600 print:hidden"
                            >
                              <ClipboardPaste aria-hidden className="size-3.5 shrink-0" />
                              <span className="hidden truncate md:inline">Dán</span>
                            </button>
                          ) : (
                            <>
                              {/* Điện thoại: chạm → hộp chọn */}
                              <button
                                type="button"
                                onClick={() => onEmptyCell(d, p)}
                                aria-label={`Ô tiết ${p}, ${dowLong(d)} ${dayMonth(d)}`}
                                className="size-full rounded-xs md:hidden print:hidden"
                              />
                              {/* Máy tính: rê chuột hiện 2 nút */}
                              <div className="hidden size-full flex-col gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/cell:opacity-100 md:flex print:!hidden">
                                <button
                                  type="button"
                                  onClick={() => openCreate(d, p)}
                                  aria-label={`Xếp tiết ${p}, ${dowLong(d)} ${dayMonth(d)}`}
                                  className="flex flex-1 items-center justify-center gap-1 rounded-xs border border-dashed border-navy-300 text-[11.5px] text-navy-700 hover:bg-ivory-100"
                                >
                                  <Plus aria-hidden className="size-3.5" /> Tiết dạy
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEvent(d, p)}
                                  aria-label={`Thêm sự kiện tiết ${p}, ${dowLong(d)} ${dayMonth(d)}`}
                                  className="flex flex-1 items-center justify-center gap-1 rounded-xs border border-dashed border-grape-600/40 text-[11.5px] text-grape-600 hover:bg-grape-100"
                                >
                                  <CalendarPlus aria-hidden className="size-3.5" /> Sự kiện
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </Fragment>
                ))}
              </Fragment>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] print:mt-1.5 print:text-[10px]">
          {legend.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={cn('size-2.5 rounded-full', classColor(c.id).dot)} /> {c.name}
            </span>
          ))}
          <span className="text-subtle print:hidden">
            <span className="md:hidden">Chạm vào thứ để xem chi tiết ngày. Nhấn giữ một tiết rồi kéo để chuyển. Sao chép: mở tiết → “Sao chép tiết này”.</span>
            <span className="hidden md:inline">
              Kéo thả để chuyển tiết. Giữ <kbd className="rounded-xs border border-ivory-300 bg-white px-1 text-[11px]">Ctrl</kbd> khi thả để <b>sao chép</b>, hoặc mở tiết → “Sao
              chép tiết này”.
            </span>
          </span>
          <button type="button" onClick={() => setBellOpen(true)} className="ml-auto inline-flex items-center gap-1 text-navy-700 hover:underline print:hidden">
            <Clock aria-hidden className="size-3.5" /> Khung giờ: {BELL_PRESETS.find((p) => p.key === bell.preset)?.name ?? 'Tự đặt'}
          </button>
        </div>
      </div>

      <CreateLessonDialog open={createOpen} onClose={() => setCreateOpen(false)} initial={creating} copyFrom={copySrc} />
      <LessonDetailDialog lesson={opened} onClose={() => setOpened(null)} onCopy={startCopy} />
      <EventDialog open={eventOpen} onClose={() => setEventOpen(false)} date={eventDate} period={eventPeriod} />
      <MoveDialog pending={pendingMove} onClose={() => setPendingMove(null)} />
      <BulkColorDialog field={bulkColor} lessons={pickedList} ids={pickedIds} onClose={() => setBulkColor(null)} onDone={bulkDone} />
      <BulkEditDialog open={bulkEdit} ids={pickedIds} onClose={() => setBulkEdit(false)} onDone={bulkDone} />
      <BulkDeleteDialog open={bulkDelete} ids={pickedIds} taught={pickedList.filter((l) => l.status === 'TAUGHT').length} onClose={() => setBulkDelete(false)} onDone={bulkDone} />
      {ghost}
      <Dialog open={!!cellMenu} onClose={() => setCellMenu(null)} size="sm" title={cellMenu ? `Tiết ${cellMenu.period} · ${dowLong(cellMenu.date)}, ${dmy(cellMenu.date)}` : ''}>
        {cellMenu && (
          <div className="grid gap-2">
            <Button
              onClick={() => {
                openCreate(cellMenu.date, cellMenu.period);
                setCellMenu(null);
              }}
              className="justify-start"
            >
              <Plus aria-hidden className="size-4" /> Xếp tiết dạy vào ô này
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                openEvent(cellMenu.date, cellMenu.period);
                setCellMenu(null);
              }}
              className="justify-start"
            >
              <CalendarPlus aria-hidden className="size-4 text-grape-600" /> Thêm sự kiện vào tiết này
            </Button>
          </div>
        )}
      </Dialog>
      <EventDetailDialog event={openedEvent} onClose={() => setOpenedEvent(null)} />
      <BellScheduleDialog open={bellOpen} onClose={() => setBellOpen(false)} />
    </div>
  );
}
