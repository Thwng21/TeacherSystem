'use client';

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Hand, Pin, Plus } from 'lucide-react';
import { seatKey, type SeatingLayout } from '@teacheros/shared';
import { cn } from '@/lib/cn';
import type { SeatingStudent } from './api';

/** Tên gọi trên ghế: chữ đệm cuối + tên, đủ phân biệt các em trùng tên. */
export function shortName(full: string) {
  const p = full.trim().split(/\s+/);
  return p.length > 2 ? p.slice(-2).join(' ') : full;
}

export interface SeatLook {
  className?: string;
  tag?: ReactNode;
  label?: string;
  /** Số thứ tự trong hàng chờ giúp: ghế sáng lên */
  hand?: number;
}

/**
 * Sơ đồ lớp. Kéo thả bằng chuột; trên màn hình cảm ứng thì chạm em rồi chạm chỗ mới
 * (kéo bằng ngón tay sẽ tranh chấp với việc cuộn trang).
 */
export function SeatGrid({
  layout,
  students,
  flipped,
  look,
  selected,
  editOff,
  canAdd,
  onSeat,
  onDrop,
}: {
  layout: SeatingLayout;
  students: Map<string, SeatingStudent>;
  /** true = nhìn từ bàn giáo viên xuống (bảng ở dưới) */
  flipped: boolean;
  look?: (s: SeatingStudent) => SeatLook;
  selected?: string | null;
  editOff?: boolean;
  /** Chạm ghế trống sẽ mở hộp thêm học sinh */
  canAdd?: boolean;
  onSeat: (key: string, student: SeatingStudent | null) => void;
  onDrop?: (studentId: string, key: string) => void;
}) {
  const order = (n: number) => Array.from({ length: n }, (_, i) => (flipped ? n - 1 - i : i));
  const cols = order(layout.cols);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: string | null } | null>(null);
  const start = useRef<{ id: string; x: number; y: number } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!onDrop) return;
    const seatAt = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-seat]')?.dataset.seat ?? null;
    const move = (e: PointerEvent) => {
      const s = start.current;
      if (!s) return;
      if (!moved.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
      moved.current = true;
      setDrag({ id: s.id, x: e.clientX, y: e.clientY, over: seatAt(e) });
    };
    const up = (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      setDrag(null);
      if (!s || !moved.current) return;
      const to = seatAt(e);
      if (to) onDrop(s.id, to);
      // click phát ra ngay sau pointerup không được tính là chạm chọn
      setTimeout(() => (moved.current = false), 0);
    };
    const cancel = () => {
      start.current = null;
      moved.current = false;
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [onDrop]);

  const grab = (id: string) => (e: React.PointerEvent) => {
    if (!onDrop || e.pointerType === 'touch' || e.button !== 0) return;
    start.current = { id, x: e.clientX, y: e.clientY };
    moved.current = false;
  };

  const hasAisleAfter = (c: number, i: number) => i < cols.length - 1 && layout.aisles.includes(flipped ? c - 1 : c);
  const template = cols.map((c, i) => `minmax(58px, 1fr)${hasAisleAfter(c, i) ? ' 18px' : ''}`).join(' ');
  const deskSide = flipped ? { left: 'right', center: 'center', right: 'left' }[layout.desk] : layout.desk;

  const board = (
    <div className={cn('flex items-center gap-3', flipped ? 'mt-4' : 'mb-4')}>
      {deskSide === 'left' && <Desk />}
      <div className="flex h-8 flex-1 items-center justify-center rounded-xs bg-chalk-800 text-[13px] font-medium text-ivory-50">Bảng</div>
      {deskSide !== 'left' && <Desk center={deskSide === 'center'} />}
    </div>
  );

  return (
    <div className="relative overflow-x-auto">
      <div style={{ minWidth: layout.cols * 64 + layout.aisles.length * 24 }} className="select-none">
        {!flipped && board}
        <div className="grid gap-1.5" style={{ gridTemplateColumns: template }}>
          {order(layout.rows).map((r) => (
            <Fragment key={r}>
              {cols.map((c, i) => {
                const k = seatKey(r, c);
                const s = students.get(layout.seats[k] ?? '') ?? null;
                const off = layout.off.includes(k);
                const st = s && look?.(s);
                const over = drag?.over === k && !off;
                return (
                  <Fragment key={k}>
                    {off && !editOff ? (
                      <div aria-hidden data-off className="h-[68px]" />
                    ) : (
                      <button
                        type="button"
                        data-seat={off ? undefined : k}
                        aria-pressed={s ? selected === s.id : undefined}
                        aria-label={s ? `${s.fullName}, bàn ${r + 1}, cột ${c + 1}${st?.label ? `, ${st.label}` : ''}${st?.hand ? `, đang cần giúp, thứ ${st.hand}` : ''}` : `${off ? 'Không có ghế' : 'Ghế trống'}, bàn ${r + 1}, cột ${c + 1}${canAdd && !off ? ', bấm để thêm học sinh' : ''}`}
                        onPointerDown={s ? grab(s.id) : undefined}
                        onClick={() => {
                          if (moved.current) return;
                          onSeat(k, s);
                        }}
                        className={cn(
                          'relative flex h-[68px] min-w-0 flex-col items-center justify-center rounded-sm border px-1 text-center transition-colors',
                          off
                            ? 'border-dashed border-ivory-300 text-subtle'
                            : s
                              ? (st?.className ?? 'border-ivory-300 bg-white shadow-sm hover:border-navy-300')
                              : 'border-dashed border-navy-300 bg-ivory-100/60 text-subtle hover:bg-ivory-100',
                          s && onDrop && 'cursor-grab',
                          s && selected === s.id && 'border-navy-700 ring-2 ring-navy-700',
                          over && 'border-navy-700 bg-navy-100',
                          drag && s?.id === drag.id && 'opacity-40',
                          st?.hand && 'ring-4 ring-inset ring-sun-500',
                        )}
                      >
                        {s ? (
                          <>
                            <span className="line-clamp-2 w-full break-words text-[13px] font-semibold leading-4">{shortName(s.fullName)}</span>
                            {st?.hand ? (
                              <span className="tabular mt-1 inline-flex items-center gap-0.5 rounded-full bg-sun-500 px-2 text-[12px] font-bold leading-[18px] text-navy-950">
                                <Hand aria-hidden className="size-3" /> {st.hand}
                              </span>
                            ) : (
                              <span className="tabular mt-0.5 text-[11.5px] opacity-75">{s.number ?? ''}</span>
                            )}
                            {st?.tag && !st.hand && <span className="absolute bottom-1 right-1">{st.tag}</span>}
                            {onDrop && layout.pinned.includes(s.id) && <Pin aria-label="Giữ chỗ" className="absolute left-1 top-1 size-3 text-coral-600" />}
                          </>
                        ) : off ? (
                          <Plus aria-hidden className="size-4" />
                        ) : (
                          <span className="flex flex-col items-center text-[12px] leading-4">
                            {canAdd && !drag && <Plus aria-hidden className="size-4" />}
                            {canAdd && !drag ? 'Thêm' : 'Trống'}
                          </span>
                        )}
                      </button>
                    )}
                    {hasAisleAfter(c, i) && <div aria-hidden className="mx-auto h-full w-px bg-ivory-300/70" />}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}
        </div>
        {flipped && board}
      </div>
      {drag && (
        <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-navy-900 px-3 py-1.5 text-[13px] font-semibold text-ivory-50 shadow-paper" style={{ left: drag.x, top: drag.y }}>
          {shortName(students.get(drag.id)?.fullName ?? '')}
        </div>
      )}
    </div>
  );
}

function Desk({ center }: { center?: boolean }) {
  return <div className={cn('flex h-8 w-28 shrink-0 items-center justify-center rounded-xs border border-amber-600/40 bg-amber-100 text-[12.5px] font-medium text-amber-600', center && 'order-first mx-auto')}>Bàn giáo viên</div>;
}
