'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

export type DragItem<T> = { kind: 'lesson' | 'event'; data: T; label: string; color?: string };

interface DragState<T> {
  item: DragItem<T>;
  x: number;
  y: number;
  over: string | null;
  /** Đang giữ Ctrl / Alt / Cmd: thả = sao chép thay vì chuyển */
  copy: boolean;
}

const copyKey = (e: { ctrlKey: boolean; altKey: boolean; metaKey: boolean }) => e.ctrlKey || e.altKey || e.metaKey;

/**
 * Kéo thả bằng Pointer Events — chạy được với chuột và màn hình cảm ứng.
 *  - Chuột: kéo sau khi di chuyển quá 6px.
 *  - Cảm ứng: nhấn giữ ~0,35 giây rồi kéo (chạm nhanh vẫn là bấm mở chi tiết; vuốt vẫn cuộn trang).
 * Ô thả được đánh dấu bằng thuộc tính data-drop="<khóa>".
 */
export function useDragMove<T>(onDrop: (item: DragItem<T>, target: string, opts: { copy: boolean }) => void) {
  const [drag, setDrag] = useState<DragState<T> | null>(null);
  const pending = useRef<{ item: DragItem<T>; x: number; y: number; pointerId: number; type: string; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const suppressClick = useRef(false);
  const dragRef = useRef<DragState<T> | null>(null);
  dragRef.current = drag;

  const targetAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-drop]') as HTMLElement | null)?.dataset.drop ?? null;

  const start = useCallback((item: DragItem<T>, x: number, y: number, copy = false) => {
    setDrag({ item, x, y, over: targetAt(x, y), copy });
    suppressClick.current = true;
    if (navigator.vibrate) navigator.vibrate(15);
  }, []);

  const onPointerDown = useCallback(
    (item: DragItem<T>) => (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      suppressClick.current = false;
      const p = { item, x: e.clientX, y: e.clientY, pointerId: e.pointerId, type: e.pointerType };
      pending.current = p;
      if (e.pointerType !== 'mouse') {
        pending.current.timer = setTimeout(() => {
          if (pending.current === p) {
            start(item, p.x, p.y);
            pending.current = null;
          }
        }, 350);
      }
    },
    [start],
  );

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = pending.current;
      if (p && e.pointerId === p.pointerId) {
        const dist = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if (p.type === 'mouse' && dist > 6) {
          start(p.item, e.clientX, e.clientY, copyKey(e));
          pending.current = null;
        } else if (p.type !== 'mouse' && dist > 8) {
          // vuốt để cuộn → hủy nhấn giữ
          clearTimeout(p.timer);
          pending.current = null;
        }
        return;
      }
      if (dragRef.current) setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY, over: targetAt(e.clientX, e.clientY), copy: copyKey(e) } : d));
    };
    const up = (e: PointerEvent) => {
      if (pending.current) {
        clearTimeout(pending.current.timer);
        pending.current = null;
      }
      const d = dragRef.current;
      if (!d) return;
      const target = targetAt(e.clientX, e.clientY);
      setDrag(null);
      if (target) onDrop(d.item, target, { copy: copyKey(e) });
      // chặn cú "click" ngay sau khi thả
      setTimeout(() => (suppressClick.current = false), 50);
    };
    const cancel = () => {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      setDrag(null);
    };
    const blockScroll = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
      // Nhấn / thả Ctrl khi đang kéo (chuột đứng yên) → cập nhật nhãn "Sao chép"
      else if (dragRef.current) setDrag((d) => (d ? { ...d, copy: copyKey(e) } : d));
    };
    const keyUp = (e: KeyboardEvent) => {
      if (dragRef.current) setDrag((d) => (d ? { ...d, copy: copyKey(e) } : d));
    };
    // Nhấn giữ trên điện thoại không bật menu chép/chia sẻ khi đang chuẩn bị kéo
    const noMenu = (e: Event) => {
      if (pending.current || dragRef.current) e.preventDefault();
    };
    window.addEventListener('contextmenu', noMenu);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', blockScroll, { passive: false });
    window.addEventListener('keydown', esc);
    window.addEventListener('keyup', keyUp);
    return () => {
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', blockScroll);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('contextmenu', noMenu);
    };
  }, [onDrop, start]);

  /** Gắn vào onClickCapture của phần tử kéo để không mở chi tiết sau khi vừa kéo. */
  const guardClick = useCallback((e: React.MouseEvent) => {
    if (suppressClick.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  /** Bóng mờ đi theo con trỏ khi kéo */
  const ghost = drag ? (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[100] max-w-[180px] -translate-x-1/2 -translate-y-[120%] truncate rounded-md px-2.5 py-1.5 text-[12.5px] font-semibold text-white shadow-lg"
      style={{ left: drag.x, top: drag.y, background: drag.item.color ?? '#1e2b4a' }}
    >
      {drag.copy && <span className="mr-1 rounded-xs bg-white/25 px-1">+ Sao chép</span>}
      {drag.item.label}
    </div>
  ) : null;

  return { drag, onPointerDown, guardClick, ghost };
}
