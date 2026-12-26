'use client';

/**
 * Bảng giảng bài: chiếu ảnh phiếu / tờ đề toàn màn hình, vẽ trực tiếp lên trên để giải thích cho học sinh.
 * Nét vẽ là hình vector đặt theo toạ độ của trang nên phóng to, kéo trang vẫn bám đúng chỗ.
 * Nét vẽ chỉ giữ trong trình duyệt tới khi tải lại trang, không sửa vào đề hay điểm.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Circle, Eraser, FileDown, Hand, Highlighter, Maximize, Minimize, Minus, PenLine, Redo2, Square, Trash2, Type, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { PaperGeometry } from '@teacheros/shared';
import { saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';

export interface BoardPage {
  /** Khoá giữ nét vẽ của trang */
  key: string;
  label: string;
  /** Bề rộng thiết kế, px */
  width: number;
  /** Nội dung đã chia thành từng tờ giấy khổ này (mm); bỏ trống = một trang dài */
  sheet?: PaperGeometry;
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
  /** Vệt tẩy đi qua hình này. Ô chữ: toạ độ tính từ góc trên trái của ô để đi theo khi dời ô. */
  cuts?: Cut[];
}
interface Cut {
  r: number;
  p: Pt[];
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
  { t: 'text', name: 'Gõ chữ (bấm vào chữ đã gõ để sửa, kéo để dời, kéo góc để đổi bề rộng)', icon: Type },
  { t: 'erase', name: 'Tẩy (rê tới đâu xoá tới đó)', icon: Eraser },
];
const COLORS = [
  { c: '#dc2626', name: 'Đỏ' },
  { c: '#2563eb', name: 'Xanh dương' },
  { c: '#15803d', name: 'Xanh lá' },
  { c: '#f59e0b', name: 'Vàng cam' },
  { c: '#111827', name: 'Đen' },
];
const WIDTHS = [2.5, 5, 9];
/** Bán kính cục tẩy trên màn hình, theo ba mức độ đậm */
const rubSize = (w: number) => 4 + w * 2.4;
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
      return null; // Ô chữ là khối HTML (tự xuống dòng), xem boxStyle
  }
}

/** Hình đã bị tẩy một phần: che đúng chỗ cục tẩy đi qua */
function RubbedShape({ s }: { s: Shape }) {
  if (!s.cuts?.length || s.t === 'text') return <ShapeView s={s} />;
  const xs = s.p.map((p) => p.x);
  const ys = s.p.map((p) => p.y);
  const x = Math.min(...xs) - 60;
  const y = Math.min(...ys) - 60;
  const area = { x, y, width: Math.max(...xs) + 60 - x, height: Math.max(...ys) + 60 - y };
  return (
    <>
      <mask id={`tay-${s.id}`} maskUnits="userSpaceOnUse" {...area}>
        <rect {...area} fill="#fff" />
        {s.cuts.map((c, i) => (
          <path key={i} d={path(c.p)} fill="none" stroke="#000" strokeWidth={c.r * 2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </mask>
      <g mask={`url(#tay-${s.id})`}>
        <ShapeView s={s} />
      </g>
    </>
  );
}

const PAD_X = 10;
const PAD_Y = 6;
/** Chỗ bị tẩy của ô chữ (khối HTML nên dùng ảnh che thay cho mask SVG) */
const textMask = (s: Shape): CSSProperties | undefined => {
  if (!s.cuts?.length) return undefined;
  const w = s.p[1].x - s.p[0].x;
  const h = s.p[1].y - s.p[0].y;
  const lines = s.cuts.map((c) => `<path d="${path(c.p)}" fill="none" stroke="#000" stroke-width="${c.r * 2}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#fff"/>${lines}</mask><rect width="${w}" height="${h}" mask="url(#m)"/></svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const at = `${-PAD_X}px ${-PAD_Y}px`;
  const size = `${w}px ${h}px`;
  return { maskImage: url, maskPosition: at, maskSize: size, maskRepeat: 'no-repeat', WebkitMaskImage: url, WebkitMaskPosition: at, WebkitMaskSize: size, WebkitMaskRepeat: 'no-repeat' };
};

const MIN_BOX = 90;
/** Ô chữ: p[0] góc trên trái, p[1] góc dưới phải. Ô xem và ô đang gõ dùng chung kiểu để chữ xuống dòng giống hệt nhau. */
const boxStyle = (s: Shape): CSSProperties => ({
  left: s.p[0].x,
  top: s.p[0].y,
  width: s.p[1].x - s.p[0].x,
  minHeight: s.p[1].y - s.p[0].y,
  padding: `${PAD_Y}px ${PAD_X}px`,
  color: s.c,
  fontFamily: 'Arial, sans-serif',
  fontWeight: 600,
  fontSize: textSize(s),
  lineHeight: 1.3,
  whiteSpace: 'pre-wrap',
  overflowWrap: 'break-word',
});
/** Cao vừa đủ chữ, không thấp hơn ô đã vẽ */
const growBox = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = '0px';
  el.style.height = `${el.scrollHeight}px`;
};

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l)) : 0;
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
};
/** Tẩy có chạm vào nét này không */
function touches(s: Shape, p: Pt, r: number): boolean {
  const a = s.p[0];
  const b = s.p[s.p.length - 1];
  if (s.t === 'text') return p.x > a.x - r && p.x < b.x + r && p.y > a.y - r && p.y < b.y + r;
  let pts = s.p;
  if (s.t === 'rect') pts = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a];
  if (s.t === 'oval') pts = Array.from({ length: 25 }, (_, i) => ({ x: (a.x + b.x) / 2 + (Math.abs(b.x - a.x) / 2) * Math.cos((i * Math.PI) / 12), y: (a.y + b.y) / 2 + (Math.abs(b.y - a.y) / 2) * Math.sin((i * Math.PI) / 12) }));
  const reach = r + (s.t === 'mark' ? s.w * 2 + 3 : s.w / 2);
  return pts.length === 1 ? Math.hypot(p.x - a.x, p.y - a.y) < reach : pts.some((q, i) => i > 0 && segDist(p, pts[i - 1], q) < reach);
}

/** fileTitle: tên đề, dùng đặt tên file xuất ra */
export function DrawBoard({ pages, title, fileTitle, onClose }: { pages: BoardPage[]; title: string; fileTitle: string; onClose: () => void }) {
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
  /** Ô chữ đang gõ; ô mới chưa có trong nét vẽ của trang */
  const [editing, setEditing] = useState<Shape | null>(null);
  const cancelled = useRef(false);
  /** Ô chữ vừa chạm: đổi màu, đổi cỡ chữ áp vào ô này */
  const [picked, setPicked] = useState<number | null>(null);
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
  const gesture = useRef<{ kind: 'draw' | 'pan' | 'erase' | 'boxMove' | 'boxSize'; before?: Shape[]; box?: Shape; from?: Pt } | null>(null);
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = area.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.s, y: (e.clientY - r.top - view.y) / view.s };
  };
  /** Vệt tẩy đang rê; ids: các hình vệt này đã chạm */
  const rub = useRef<Cut & { ids: Set<number> }>({ r: 0, p: [], ids: new Set() });
  const eraseAt = (p: Pt) => {
    const k = rub.current;
    const from = k.p[k.p.length - 1] ?? p;
    k.p.push(p);
    // Rê nhanh: dò cả đoạn giữa hai điểm, không chỉ điểm cuối
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / k.r));
    const steps = Array.from({ length: n }, (_, i) => ({ x: from.x + ((p.x - from.x) * (i + 1)) / n, y: from.y + ((p.y - from.y) * (i + 1)) / n }));
    const h = saved.get(page.key) ?? EMPTY;
    let hit = false;
    const now = h.now.map((s) => {
      const again = k.ids.has(s.id);
      if (!again) {
        const m = measured(s);
        if (!steps.some((q) => touches(m, q, k.r))) return s;
        k.ids.add(s.id);
      }
      hit = true;
      const o = s.t === 'text' ? s.p[0] : { x: 0, y: 0 };
      const cut: Cut = { r: k.r, p: k.p.map((q) => ({ x: q.x - o.x, y: q.y - o.y })) };
      return { ...(s.t === 'text' ? measured(s) : s), cuts: [...(again ? s.cuts!.slice(0, -1) : (s.cuts ?? [])), cut] };
    });
    if (hit) put({ ...h, now });
  };
  /** Ô chữ đã bị tẩy sạch chữ: bỏ hẳn để không còn ô vô hình */
  const blank = (s: Shape) => {
    const el = boxes.current?.querySelector<HTMLElement>(`[data-box="${s.id}"] > div`);
    if (s.t !== 'text' || !s.cuts?.length || !el) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].every((r) => {
      const a = local({ clientX: r.left, clientY: r.top + r.height * 0.35 });
      const b = local({ clientX: r.right, clientY: r.top + r.height * 0.75 });
      for (let x = a.x + 1; x < b.x; x += 4)
        for (const y of [a.y, (a.y + b.y) / 2, b.y]) {
          const q = { x: x - s.p[0].x, y: y - s.p[0].y };
          if (!s.cuts!.some((c) => c.p.some((v, i) => segDist(q, c.p[Math.max(0, i - 1)], v) < c.r))) return false;
        }
      return true;
    });
  };
  /** Vòng tròn cho thấy cục tẩy to tới đâu */
  const ring = useRef<HTMLDivElement>(null);
  const showRing = (e: ReactPointerEvent | null) => {
    const el = ring.current;
    if (!el) return;
    el.style.display = e ? 'block' : 'none';
    if (!e) return;
    const r = area.current!.getBoundingClientRect();
    el.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px) translate(-50%, -50%)`;
  };

  const down = (e: ReactPointerEvent) => {
    if (editing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      // Ngón thứ hai chạm: chuyển sang phóng / kéo trang, bỏ nét đang vẽ dở
      setDraft(null);
      if (gesture.current?.before) put({ ...hist, now: gesture.current.before });
      gesture.current = { kind: 'pan' };
      return;
    }
    if (fingers.current.size > 2) return;
    if (tool === 'move' || e.button === 1) gesture.current = { kind: 'pan' };
    else if (tool === 'erase') {
      gesture.current = { kind: 'erase', before: hist.now };
      rub.current = { r: rubSize(width) / view.s, p: [], ids: new Set() };
      showRing(e);
      eraseAt(local(e));
    } else {
      if (tool === 'text') {
        const p = local(e);
        let box = [...hist.now].reverse().find((s) => s.t === 'text' && touches(measured(s), p, 6 / view.s));
        setPicked(box?.id ?? null);
        if (box) {
          box = measured(box);
          const corner = Math.max(box.p[1].x - p.x, box.p[1].y - p.y) < 20 / view.s;
          gesture.current = { kind: corner ? 'boxSize' : 'boxMove', box, from: p };
          return;
        }
      }
      gesture.current = { kind: 'draw' };
      setDraft({ id: ++seq, t: tool, c: color, w: width, p: [local(e)] });
    }
  };
  const move = (e: ReactPointerEvent) => {
    if (tool === 'erase') showRing(e);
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
    else if (g?.box && g.from) {
      const { box, from, kind } = g;
      const q = local(e);
      const dx = q.x - from.x;
      const dy = q.y - from.y;
      if (draft || Math.hypot(dx, dy) > 5 / view.s) {
        const [a, b] = box.p;
        setDraft({
          ...box,
          cuts: kind === 'boxMove' ? box.cuts : undefined,
          p: kind === 'boxMove' ? [{ x: a.x + dx, y: a.y + dy }, { x: b.x + dx, y: b.y + dy }] : [a, { x: Math.max(a.x + MIN_BOX, b.x + dx), y: Math.max(a.y + 30, b.y + dy) }],
        });
      }
    } else if (g?.kind === 'draw') {
      const ev = e.nativeEvent.getCoalescedEvents?.() ?? [];
      const pts = (ev.length ? ev : [e.nativeEvent]).map(local);
      setDraft((d) => d && { ...d, p: d.t === 'pen' || d.t === 'mark' ? [...d.p, ...pts] : [d.p[0], pts[pts.length - 1]] });
    }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: ReactPointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g?.box) {
      if (e.type !== 'pointerup') gesture.current = null;
      else if (draft) commit(hist.now.map((s) => (s.id === draft.id ? measured(draft) : s)));
      else openBox(g.box);
    } else if (g?.kind === 'draw' && draft?.t === 'text') {
      if (e.type === 'pointerup') {
        const [a, b] = [draft.p[0], draft.p[draft.p.length - 1]];
        const drawn = Math.abs(b.x - a.x) > 20 / view.s;
        // Chỉ chạm một cái: ô cỡ sẵn, nằm gọn trong trang
        const w = drawn ? Math.max(MIN_BOX, Math.abs(b.x - a.x)) : Math.min(page.width, Math.max(280, 220 / view.s));
        const x = drawn ? Math.min(a.x, b.x) : Math.max(0, Math.min(a.x, page.width - w));
        const y = Math.min(a.y, b.y);
        openBox({ ...draft, p: [{ x, y }, { x: x + w, y: y + (drawn ? Math.abs(b.y - a.y) : 0) }] });
      }
    } else if (g?.kind === 'draw' && draft) {
      // Chạm nhẹ bằng công cụ hình không tạo ra hình rỗng
      if (draft.t === 'pen' || draft.t === 'mark' || Math.hypot(draft.p[draft.p.length - 1].x - draft.p[0].x, draft.p[draft.p.length - 1].y - draft.p[0].y) > 4 / view.s) commit([...hist.now, draft]);
    }
    if (e.pointerType !== 'mouse') showRing(null);
    if (g?.kind === 'erase' && g.before) {
      const now = (saved.get(page.key) ?? EMPTY).now;
      if (g.before !== now) put({ past: [...hist.past, g.before], now: now.filter((s) => !blank(s)), next: [] });
    }
    setDraft(null);
    if (!fingers.current.size) gesture.current = null;
  };

  const boxes = useRef<HTMLDivElement>(null);
  /** Lấy chiều cao thật của ô sau khi chữ xuống dòng, để tẩy và nắm góc đúng chỗ */
  const measured = (s: Shape): Shape => {
    const h = boxes.current?.querySelector<HTMLElement>(`[data-box="${s.id}"]`)?.offsetHeight ?? 0;
    return { ...s, p: [s.p[0], { x: s.p[1].x, y: Math.max(s.p[1].y, s.p[0].y + h) }] };
  };
  const openBox = (s: Shape) => {
    cancelled.current = false;
    setPicked(s.id);
    setEditing(s);
  };
  const closeBox = (el: HTMLTextAreaElement) => {
    if (!editing || cancelled.current) return;
    const text = el.value.trimEnd();
    const old = hist.now.find((s) => s.id === editing.id);
    const box: Shape = { ...editing, text, cuts: undefined, p: [editing.p[0], { x: editing.p[1].x, y: editing.p[0].y + el.offsetHeight }] };
    // Xoá hết chữ là bỏ ô
    if (!text.trim()) {
      if (old) commit(hist.now.filter((s) => s !== old));
    } else if (!old) commit([...hist.now, box]);
    else if (old.text !== text) commit(hist.now.map((s) => (s === old ? box : s)));
    setEditing(null);
  };
  /** Đổi màu / cỡ chữ của ô vừa chạm */
  const restyle = (v: Partial<Pick<Shape, 'c' | 'w'>>) => {
    if (tool !== 'text' || !hist.now.some((s) => s.id === picked)) return;
    commit(hist.now.map((s) => (s.id === picked ? { ...s, ...v, cuts: v.w && v.w !== s.w ? undefined : s.cuts } : s)));
  };
  const shown = hist.now.filter((s) => s.t === 'text' && s.id !== draft?.id && s.id !== editing?.id);
  if (draft?.t === 'text' && draft.p.length > 1) {
    const [a, b] = draft.p;
    shown.push({ ...draft, p: [{ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }, { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) }] });
  }

  const svg = useRef<SVGSVGElement>(null);
  /** Đang xuất file: chữ tiến độ trên nút */
  const [saving, setSaving] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const exportPdf = async () => {
    if (saving || !content.current || !svg.current) return;
    setFailed(false);
    setSaving('Đang tạo…');
    try {
      const { boardPdf } = await import('./board-export');
      const zoom = content.current.getBoundingClientRect().width / page.width;
      const items = hist.now.map(measured);
      const blob = await boardPdf({
        content: content.current,
        svg: svg.current,
        width: page.width,
        sheet: page.sheet,
        zoom,
        texts: items.flatMap((s) => {
          const el = boxes.current?.querySelector<HTMLElement>(`[data-box="${s.id}"] > div`);
          if (s.t !== 'text' || !el) return [];
          return [{ el, x: s.p[0].x, y: s.p[0].y, w: s.p[1].x - s.p[0].x, h: s.p[1].y - s.p[0].y, color: s.c, size: textSize(s), cuts: (s.cuts ?? []).map((c) => ({ d: path(c.p), r: c.r })) }];
        }),
        drawn: items.map((s) => {
          const ys = s.p.map((p) => p.y);
          return [Math.min(...ys) - s.w, Math.max(...ys) + s.w];
        }),
        onPage: (done, total) => setSaving(`Trang ${done}/${total}`),
      });
      const name = `${fileTitle} - ${page.label}`.replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 100);
      saveBlob(blob, `${name}.pdf`);
    } catch (e) {
      console.error('Xuất bảng giảng bài lỗi', e);
      setFailed(true);
    } finally {
      setSaving(null);
    }
  };

  const wide = 'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xs px-2.5 text-[14px] font-medium text-white hover:bg-white/15 disabled:opacity-35';
  const btn = 'grid size-11 shrink-0 place-items-center rounded-xs text-white hover:bg-white/15 disabled:opacity-35';
  const cursor = tool === 'move' ? 'cursor-grab active:cursor-grabbing' : tool === 'text' ? 'cursor-text' : tool === 'erase' ? 'cursor-none' : 'cursor-crosshair';

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-navy-950 p-0 text-white"
      onCancel={(e) => {
        e.preventDefault();
        if (editing) {
          cancelled.current = true;
          setEditing(null);
        } else onClose();
      }}
      onKeyDown={(e) => {
        if (editing) return;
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
                      setPicked(null);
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
          {failed && (
            <p role="alert" className="text-[13px] text-amber-300">
              Chưa xuất được file, thầy cô bấm lại giúp.
            </p>
          )}
          <button type="button" className={cn(wide, '!bg-white !text-navy-950 hover:!bg-white/85')} title="Tải PDF trang đang chiếu, kèm chữ và nét vẽ" disabled={!!saving} onClick={() => void exportPdf()}>
            <FileDown aria-hidden className="size-5" /> <span aria-live="polite">{saving ?? 'Xuất PDF'}</span>
          </button>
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

        <div ref={area} className={cn('relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-[#26334a]', cursor)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => showRing(null)}>
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: page.width, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}>
            <div ref={content} key={page.key} className={cn('pointer-events-none text-ink', !page.sheet && 'bg-white')}>
              {page.node}
            </div>
            <div ref={boxes} className="pointer-events-none absolute left-0 top-0">
              {shown.map((s) => (
                <div key={s.id} data-box={s.id} className={cn('absolute', tool === 'text' && 'outline-dashed outline-1 outline-sky-600')} style={boxStyle(s)}>
                  <div style={textMask(s)}>{s.text}</div>
                  {tool === 'text' && (
                    <span
                      aria-hidden
                      className="absolute border-2 border-white"
                      style={{ right: -7 / view.s, bottom: -7 / view.s, width: 14 / view.s, height: 14 / view.s, borderWidth: 2 / view.s, background: s.id === picked ? '#0284c7' : '#64748b' }}
                    />
                  )}
                </div>
              ))}
            </div>
            <svg ref={svg} aria-hidden className="pointer-events-none absolute left-0 top-0 overflow-visible" width={page.width} height={height}>
              {hist.now.map((s) => (
                <RubbedShape key={s.id} s={s} />
              ))}
              {draft && <ShapeView s={draft} />}
            </svg>
            {editing && (
              <textarea
                key={editing.id}
                autoFocus
                aria-label="Nội dung ô chữ"
                placeholder="Gõ chữ vào đây"
                rows={1}
                defaultValue={editing.text}
                ref={growBox}
                className="absolute select-text resize-none border-0 bg-white/90 overflow-hidden outline-2 outline-offset-2 outline-sky-500 placeholder:text-slate-500"
                style={boxStyle(editing)}
                onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                onInput={(e) => growBox(e.currentTarget)}
                onPointerDown={(e) => e.stopPropagation()}
                onBlur={(e) => closeBox(e.target)}
              />
            )}
          </div>
          {tool === 'erase' && (
            <div ref={ring} aria-hidden className="pointer-events-none absolute left-0 top-0 hidden rounded-full border-2 border-navy-950 bg-white/40 ring-1 ring-white" style={{ width: rubSize(width) * 2, height: rubSize(width) * 2 }} />
          )}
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
              <button key={x.c} type="button" role="radio" aria-checked={color === x.c} aria-label={x.name} title={x.name} className="grid size-10 place-items-center" onClick={() => {
                setColor(x.c);
                restyle({ c: x.c });
              }}>
                <span className={cn('size-6 rounded-full border-2', color === x.c ? 'border-white ring-2 ring-white/60' : 'border-white/40')} style={{ background: x.c }} />
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Độ đậm" className="flex">
            {WIDTHS.map((w, i) => (
              <button key={w} type="button" role="radio" aria-checked={width === w} aria-label={['Nét mảnh', 'Nét vừa', 'Nét đậm'][i]} title={['Nét mảnh', 'Nét vừa', 'Nét đậm'][i]} className={cn('grid size-10 place-items-center rounded-xs hover:bg-white/15', width === w && 'bg-white/25')} onClick={() => {
                setWidth(w);
                restyle({ w });
              }}>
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
            <button type="button" className={wide} title="Xoá hết chữ và nét vẽ trên trang này (hoàn tác được)" disabled={!hist.now.length} onClick={() => commit([])}>
              <Trash2 aria-hidden className="size-5" /> Xoá hết
            </button>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
