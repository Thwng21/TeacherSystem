'use client';

/**
 * Bảng giảng bài: chiếu ảnh phiếu / tờ đề toàn màn hình, vẽ trực tiếp lên trên để giải thích cho học sinh.
 * Nét vẽ là hình vector đặt theo toạ độ của trang nên phóng to, kéo trang vẫn bám đúng chỗ.
 * Nét vẽ chỉ giữ trong trình duyệt tới khi tải lại trang, không sửa vào đề hay điểm.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Circle, Eraser, Hand, Highlighter, Maximize, Minimize, Minus, PenLine, Redo2, Square, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface BoardPage {
  /** Khoá giữ nét vẽ của trang */
  key: string;
  label: string;
  /** Bề rộng thiết kế, px */
  width: number;
  node: ReactNode;
}

type Tool = 'move' | 'pen' | 'mark' | 'line' | 'arrow' | 'rect' | 'oval' | 'text' | 'erase';
interface Pt {
  x: number;
  y: number;
}
interface Shape {
  id: number;
  t: Exclude<Tool, 'move' | 'erase'>;
  c: string;
  w: number;
  p: Pt[];
  text?: string;
}
interface History {
  past: Shape[][];
  now: Shape[];
  next: Shape[][];
}

const TOOLS: { t: Tool; name: string; icon: typeof Hand }[] = [
  { t: 'move', name: 'Di chuyển trang', icon: Hand },
  { t: 'pen', name: 'Bút', icon: PenLine },
  { t: 'mark', name: 'Bút dạ quang', icon: Highlighter },
  { t: 'line', name: 'Đường thẳng', icon: Minus },
  { t: 'arrow', name: 'Mũi tên', icon: ArrowUpRight },
  { t: 'rect', name: 'Khung chữ nhật', icon: Square },
  { t: 'oval', name: 'Khoanh tròn', icon: Circle },
  { t: 'text', name: 'Gõ chữ', icon: Type },
  { t: 'erase', name: 'Tẩy từng nét', icon: Eraser },
];
const COLORS = [
  { c: '#dc2626', name: 'Đỏ' },
  { c: '#2563eb', name: 'Xanh dương' },
  { c: '#15803d', name: 'Xanh lá' },
  { c: '#f59e0b', name: 'Vàng cam' },
  { c: '#111827', name: 'Đen' },
];
const WIDTHS = [2.5, 5, 9];
const EMPTY: History = { past: [], now: [], next: [] };
/** Mở lại bảng trong cùng phiên thì nét vẽ vẫn còn */
const saved = new Map<string, History>();
let seq = 0;

const path = (p: Pt[]) => {
  if (p.length < 3) return `M${p[0].x} ${p[0].y}L${p[p.length - 1].x + 0.01} ${p[p.length - 1].y}`;
  let d = `M${p[0].x} ${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${p[i].x} ${p[i].y} ${(p[i].x + p[i + 1].x) / 2} ${(p[i].y + p[i + 1].y) / 2}`;
  return `${d}L${p[p.length - 1].x} ${p[p.length - 1].y}`;
};
const textSize = (s: Shape) => 14 + s.w * 3;

function ShapeView({ s }: { s: Shape }) {
  const a = s.p[0];
  const b = s.p[s.p.length - 1];
  const line = { stroke: s.c, strokeWidth: s.w, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (s.t) {
    case 'pen':
      return <path d={path(s.p)} {...line} />;
    case 'mark':
      return <path d={path(s.p)} {...line} strokeWidth={s.w * 4 + 6} strokeOpacity={0.35} />;
    case 'line':
      return <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} {...line} />;
    case 'arrow': {
      const g = Math.atan2(b.y - a.y, b.x - a.x);
      const n = 9 + s.w * 3;
      const wing = (o: number) => `${b.x - n * Math.cos(g + o)} ${b.y - n * Math.sin(g + o)}`;
      return <path d={`M${a.x} ${a.y}L${b.x} ${b.y}M${wing(0.5)}L${b.x} ${b.y}L${wing(-0.5)}`} {...line} />;
    }
    case 'rect':
      return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} {...line} />;
    case 'oval':
      return <ellipse cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} rx={Math.abs(b.x - a.x) / 2} ry={Math.abs(b.y - a.y) / 2} {...line} />;
    case 'text':
      return (
        <text fontSize={textSize(s)} fontWeight={600} fill={s.c} fontFamily="Arial, sans-serif">
          {(s.text ?? '').split('\n').map((l, i) => (
            <tspan key={i} x={a.x} y={a.y + textSize(s) * (1 + i * 1.25)}>
              {l || ' '}
            </tspan>
          ))}
        </text>
      );
  }
}

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l)) : 0;
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
};
/** Tẩy có chạm vào nét này không */
function touches(s: Shape, p: Pt, r: number): boolean {
  const a = s.p[0];
  const b = s.p[s.p.length - 1];
  if (s.t === 'text') {
    const lines = (s.text ?? '').split('\n');
    const f = textSize(s);
    return p.x > a.x - r && p.x < a.x + Math.max(...lines.map((l) => l.length)) * f * 0.6 + r && p.y > a.y - r && p.y < a.y + lines.length * f * 1.25 + r;
  }
  let pts = s.p;
  if (s.t === 'rect') pts = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a];
  if (s.t === 'oval') pts = Array.from({ length: 25 }, (_, i) => ({ x: (a.x + b.x) / 2 + (Math.abs(b.x - a.x) / 2) * Math.cos((i * Math.PI) / 12), y: (a.y + b.y) / 2 + (Math.abs(b.y - a.y) / 2) * Math.sin((i * Math.PI) / 12) }));
  const reach = r + (s.t === 'mark' ? s.w * 2 + 3 : s.w / 2);
  return pts.length === 1 ? Math.hypot(p.x - a.x, p.y - a.y) < reach : pts.some((q, i) => i > 0 && segDist(p, pts[i - 1], q) < reach);
}

export function DrawBoard({ pages, title, onClose }: { pages: BoardPage[]; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const page = pages[Math.min(index, pages.length - 1)];
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState(COLORS[0].c);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [height, setHeight] = useState(0);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [typing, setTyping] = useState<Pt | null>(null);
  const [full, setFull] = useState(false);
  const [, bump] = useState(0);
  const hist = saved.get(page.key) ?? EMPTY;

  const put = useCallback(
    (h: History) => {
      saved.set(page.key, h);
      bump((n) => n + 1);
    },
    [page.key],
  );
  const commit = (now: Shape[]) => put({ past: [...hist.past.slice(-60), hist.now], now, next: [] });
  const undo = () => hist.past.length && put({ past: hist.past.slice(0, -1), now: hist.past[hist.past.length - 1], next: [hist.now, ...hist.next] });
  const redo = () => hist.next.length && put({ past: [...hist.past, hist.now], now: hist.next[0], next: hist.next.slice(1) });

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      document.removeEventListener('fullscreenchange', onFull);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  /** Vừa bề ngang màn hình, bắt đầu từ đầu trang */
  const fit = useCallback(() => {
    const r = area.current?.getBoundingClientRect();
    if (!r) return;
    const s = Math.min(2, (r.width - 24) / page.width);
    setView({ s, x: (r.width - page.width * s) / 2, y: 12 });
  }, [page.width]);
  useEffect(() => {
    fit();
    // Xoay máy, bật toàn màn hình: canh lại theo bề ngang mới
    let w = area.current?.clientWidth;
    const ro = new ResizeObserver(() => {
      if (area.current && area.current.clientWidth !== w) {
        w = area.current.clientWidth;
        fit();
      }
    });
    if (area.current) ro.observe(area.current);
    return () => ro.disconnect();
  }, [fit, page.key]);
  useEffect(() => {
    const el = content.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [page.key]);

  /** Phóng quanh điểm (cx, cy) của vùng chiếu */
  const zoomAt = useCallback((f: number, cx?: number, cy?: number) => {
    const r = area.current!.getBoundingClientRect();
    const px = cx ?? r.width / 2;
    const py = cy ?? r.height / 2;
    setView((v) => {
      const s = Math.min(6, Math.max(0.2, v.s * f));
      return { s, x: px - ((px - v.x) * s) / v.s, y: py - ((py - v.y) * s) / v.s };
    });
  }, []);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    // React gắn wheel ở chế độ passive nên phải gắn tay mới chặn được trình duyệt tự phóng trang
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - (e.shiftKey ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoomAt]);

  const fingers = useRef(new Map<number, Pt>());
  const gesture = useRef<{ kind: 'draw' | 'pan' | 'erase'; before?: Shape[] } | null>(null);
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = area.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.s, y: (e.clientY - r.top - view.y) / view.s };
  };
  const eraseAt = (p: Pt) => {
    const h = saved.get(page.key) ?? EMPTY;
    const left = h.now.filter((s) => !touches(s, p, 9 / view.s));
    if (left.length !== h.now.length) put({ ...h, now: left });
  };

  const down = (e: ReactPointerEvent) => {
    if (typing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      // Ngón thứ hai chạm: chuyển sang phóng / kéo trang, bỏ nét đang vẽ dở
      setDraft(null);
      gesture.current = { kind: 'pan' };
      return;
    }
    if (fingers.current.size > 2) return;
    if (tool === 'move' || e.button === 1) gesture.current = { kind: 'pan' };
    else if (tool === 'erase') {
      gesture.current = { kind: 'erase', before: hist.now };
      eraseAt(local(e));
    } else if (tool === 'text') gesture.current = null;
    else {
      gesture.current = { kind: 'draw' };
      setDraft({ id: ++seq, t: tool, c: color, w: width, p: [local(e)] });
    }
  };
  const move = (e: ReactPointerEvent) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const g = gesture.current;
    if (g?.kind === 'pan') {
      if (fingers.current.size === 2) {
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
        const r = area.current!.getBoundingClientRect();
        const d0 = Math.hypot(was.x - other.x, was.y - other.y) || 1;
        const d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y) || 1;
        zoomAt(d1 / d0, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top);
      }
      const share = fingers.current.size === 2 ? 0.5 : 1;
      setView((v) => ({ ...v, x: v.x + (e.clientX - was.x) * share, y: v.y + (e.clientY - was.y) * share }));
    } else if (g?.kind === 'erase') eraseAt(local(e));
    else if (g?.kind === 'draw') {
      const ev = e.nativeEvent.getCoalescedEvents?.() ?? [];
      const pts = (ev.length ? ev : [e.nativeEvent]).map(local);
      setDraft((d) => d && { ...d, p: d.t === 'pen' || d.t === 'mark' ? [...d.p, ...pts] : [d.p[0], pts[pts.length - 1]] });
    }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: ReactPointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g?.kind === 'draw' && draft) {
      // Chạm nhẹ bằng công cụ hình không tạo ra hình rỗng
      if (draft.t === 'pen' || draft.t === 'mark' || Math.hypot(draft.p[draft.p.length - 1].x - draft.p[0].x, draft.p[draft.p.length - 1].y - draft.p[0].y) > 4 / view.s) commit([...hist.now, draft]);
    }
    if (g?.kind === 'erase' && g.before && g.before !== hist.now) put({ past: [...hist.past, g.before], now: hist.now, next: [] });
    if (tool === 'text' && !g && e.type === 'pointerup') setTyping(local(e));
    setDraft(null);
    if (!fingers.current.size) gesture.current = null;
  };

  const write = (t: string) => {
    if (typing && t.trim()) commit([...hist.now, { id: ++seq, t: 'text', c: color, w: width, p: [typing], text: t.trimEnd() }]);
    setTyping(null);
  };

  const btn = 'grid size-11 shrink-0 place-items-center rounded-xs text-white hover:bg-white/15 disabled:opacity-35';
  const cursor = tool === 'move' ? 'cursor-grab active:cursor-grabbing' : tool === 'text' ? 'cursor-text' : tool === 'erase' ? 'cursor-cell' : 'cursor-crosshair';
  const fs = 14 + width * 3;

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-navy-950 p-0 text-white"
      onCancel={(e) => {
        e.preventDefault();
        if (typing) setTyping(null);
        else onClose();
      }}
      onKeyDown={(e) => {
        if (typing) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
          e.preventDefault();
          if (k === 'y' || e.shiftKey) redo();
          else undo();
        }
      }}
    >
      <div ref={shell} className="flex h-full flex-col bg-navy-950">
        <div className="flex items-center gap-2 px-2 py-1.5">
          <button type="button" className={btn} aria-label="Đóng bảng giảng bài" title="Đóng" onClick={onClose}>
            <X aria-hidden className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            {pages.length > 1 ? (
              <div role="tablist" aria-label="Trang chiếu" className="flex gap-1 overflow-x-auto">
                {pages.map((p, i) => (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={p.key === page.key}
                    onClick={() => {
                      setTyping(null);
                      setIndex(i);
                    }}
                    className={cn('h-9 shrink-0 whitespace-nowrap rounded-xs px-3 text-[14px] font-medium', p.key === page.key ? 'bg-white text-navy-950' : 'text-white hover:bg-white/15')}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            ) : (
              <p className="truncate text-[15px] font-medium">{page.label}</p>
            )}
          </div>
          <div className="hidden items-center sm:flex">
            <button type="button" className={btn} aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => zoomAt(1 / 1.25)}>
              <ZoomOut aria-hidden className="size-5" />
            </button>
            <button type="button" className="tabular h-9 min-w-14 rounded-xs px-1 text-[13px] text-white hover:bg-white/15" title="Vừa bề ngang" onClick={fit}>
              {Math.round(view.s * 100)}%
            </button>
            <button type="button" className={btn} aria-label="Phóng to" title="Phóng to" onClick={() => zoomAt(1.25)}>
              <ZoomIn aria-hidden className="size-5" />
            </button>
          </div>
          <button
            type="button"
            className={btn}
            aria-label={full ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            title={full ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            onClick={() => void (full ? document.exitFullscreen() : shell.current?.requestFullscreen?.())?.catch(() => {})}
          >
            {full ? <Minimize aria-hidden className="size-5" /> : <Maximize aria-hidden className="size-5" />}
          </button>
        </div>

        <div ref={area} className={cn('relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-[#26334a]', cursor)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: page.width, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
            <div ref={content} key={page.key} className="pointer-events-none bg-white text-ink">
              {page.node}
            </div>
            <svg aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible" width={page.width} height={height}>
              {hist.now.map((s) => (
                <ShapeView key={s.id} s={s} />
              ))}
              {draft && <ShapeView s={draft} />}
            </svg>
            {typing && (
              <textarea
                autoFocus
                aria-label="Chữ ghi lên trang"
                rows={2}
                className="absolute resize border-2 border-dashed border-sky-600 bg-white/90 p-0 font-semibold leading-tight outline-none"
                style={{ left: typing.x, top: typing.y, width: Math.max(160, 260 / view.s), fontSize: fs, color, fontFamily: 'Arial, sans-serif' }}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => write(e.target.value)}
              />
            )}
          </div>
          {pages.length > 1 && (
            <>
              {index > 0 && (
                <button type="button" aria-label="Trang trước" className="absolute left-2 top-1/2 grid size-11 place-items-center rounded-full bg-navy-950/60 hover:bg-navy-950" onPointerDown={(e) => e.stopPropagation()} onClick={() => setIndex(index - 1)}>
                  <ChevronLeft aria-hidden className="size-6" />
                </button>
              )}
              {index < pages.length - 1 && (
                <button type="button" aria-label="Trang sau" className="absolute right-2 top-1/2 grid size-11 place-items-center rounded-full bg-navy-950/60 hover:bg-navy-950" onPointerDown={(e) => e.stopPropagation()} onClick={() => setIndex(index + 1)}>
                  <ChevronRight aria-hidden className="size-6" />
                </button>
              )}
            </>
          )}
        </div>

        <div role="toolbar" aria-label="Công cụ vẽ" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5">
          <div role="radiogroup" aria-label="Công cụ" className="flex flex-wrap justify-center">
            {TOOLS.map((x) => (
              <button key={x.t} type="button" role="radio" aria-checked={tool === x.t} aria-label={x.name} title={x.name} className={cn(btn, 'max-sm:size-10', tool === x.t && '!bg-white !text-navy-950')} onClick={() => setTool(x.t)}>
                <x.icon aria-hidden className="size-5" />
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Màu" className="flex">
            {COLORS.map((x) => (
              <button key={x.c} type="button" role="radio" aria-checked={color === x.c} aria-label={x.name} title={x.name} className="grid size-10 place-items-center" onClick={() => setColor(x.c)}>
                <span className={cn('size-6 rounded-full border-2', color === x.c ? 'border-white ring-2 ring-white/60' : 'border-white/40')} style={{ background: x.c }} />
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Độ đậm" className="flex">
            {WIDTHS.map((w, i) => (
              <button key={w} type="button" role="radio" aria-checked={width === w} aria-label={['Nét mảnh', 'Nét vừa', 'Nét đậm'][i]} title={['Nét mảnh', 'Nét vừa', 'Nét đậm'][i]} className={cn('grid size-10 place-items-center rounded-xs hover:bg-white/15', width === w && 'bg-white/25')} onClick={() => setWidth(w)}>
                <span className="rounded-full bg-white" style={{ width: 6 + w * 1.6, height: 6 + w * 1.6 }} />
              </button>
            ))}
          </div>
          <div className="flex">
            <button type="button" className={btn} aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)" disabled={!hist.past.length} onClick={undo}>
              <Undo2 aria-hidden className="size-5" />
            </button>
            <button type="button" className={btn} aria-label="Làm lại" title="Làm lại (Ctrl+Y)" disabled={!hist.next.length} onClick={redo}>
              <Redo2 aria-hidden className="size-5" />
            </button>
            <button type="button" className={btn} aria-label="Xoá hết nét vẽ" title="Xoá hết nét vẽ (hoàn tác được)" disabled={!hist.now.length} onClick={() => commit([])}>
              <Trash2 aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
