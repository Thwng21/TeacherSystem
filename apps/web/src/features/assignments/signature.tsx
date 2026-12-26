'use client';

/**
 * Chữ ký trên tờ đề: ký trực tiếp trên khung trắng hoặc tải ảnh lên, rồi kéo thả / kéo góc đổi cỡ ngay trên trang xem trước.
 * Vị trí lưu theo mốc trong nội dung đề (xem PaperSignature trong shared).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ImagePlus, PenLine, Plus, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { MAX_SIGNATURES, paperGeometry, questionImageUrl, SIGNATURE_W, type PaperLayout, type PaperSignature } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { useSession } from '@/features/auth/session-store';
import { cn } from '@/lib/cn';
import { useUploadQuestionImage } from './question-image';
import { errMsg } from './shared-ui';

type Pt = { x: number; y: number };
interface Stroke {
  color: string;
  size: number;
  pts: Pt[];
}
export interface NewSignature {
  fileId: string;
  name: string;
  ratio: number;
}

const INKS = [
  { c: '#1d3fa8', name: 'Mực xanh' },
  { c: '#111111', name: 'Mực đen' },
  { c: '#c0201c', name: 'Mực đỏ' },
];
const NIBS = [
  { v: 3, name: 'Nét mảnh' },
  { v: 5, name: 'Nét vừa' },
  { v: 8, name: 'Nét đậm' },
];
/** Khung ký vẽ ở độ phân giải cố định để in ra vẫn nét */
const PAD_W = 1600;
const PAD_H = 700;

function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[]) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    const p = s.pts;
    ctx.strokeStyle = ctx.fillStyle = s.color;
    ctx.lineWidth = s.size * 2;
    ctx.beginPath();
    if (p.length < 3) {
      ctx.arc(p[0].x, p[0].y, s.size, 0, Math.PI * 2);
      ctx.fill();
      if (p.length < 2) continue;
      ctx.beginPath();
    }
    // Nối qua trung điểm: nét cong mượt thay vì gãy khúc
    ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
    ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
    ctx.stroke();
  }
}

/** Cắt sát nét ký, bỏ phần trống xung quanh. null nếu không có nét nào. */
function trim(cv: HTMLCanvasElement): HTMLCanvasElement | null {
  const { width: w, height: h } = cv;
  const d = cv.getContext('2d')!.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  const out = document.createElement('canvas');
  out.width = Math.min(w, x1 + pad) - x0;
  out.height = Math.min(h, y1 + pad) - y0;
  out.getContext('2d')!.drawImage(cv, -x0, -y0);
  return out;
}

/** Đọc ảnh chữ ký; `clean` = xoá nền giấy (so độ sáng từng điểm với nền giấy) để ký đè lên chữ không bị mảng trắng. */
async function loadSignature(file: File, clean: boolean): Promise<HTMLCanvasElement | null> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  if (!clean) return trim(cv);
  const img = ctx.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const hist = new Array<number>(256).fill(0);
  let total = 0;
  const lum = (i: number) => Math.round(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] > 200) {
      hist[lum(i)]++;
      total++;
    }
  // Ảnh vốn đã trong suốt nền: giữ nguyên
  if (total > (d.length / 4) * 0.6) {
    // Nền giấy = độ sáng ở mức 60% số điểm ảnh (nét ký chỉ chiếm phần nhỏ)
    let paper = 0;
    for (let sum = 0; paper < 255 && sum < total * 0.6; paper++) sum += hist[paper];
    const hi = paper * 0.86;
    const lo = paper * 0.62;
    for (let i = 0; i < d.length; i += 4) d[i + 3] = Math.round(d[i + 3] * Math.min(1, Math.max(0, (hi - lum(i)) / Math.max(1, hi - lo))));
    ctx.putImageData(img, 0, 0);
  }
  return trim(cv);
}

/** Hộp thoại thêm chữ ký: ký trên khung trắng lớn, hoặc tải ảnh. */
export function SignatureDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (s: NewSignature) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Thêm chữ ký" size="xl" dismissible={false}>
      {open && <SignatureForm onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function SignatureForm({ onClose, onSave }: { onClose: () => void; onSave: (s: NewSignature) => void }) {
  const me = useSession((s) => s.user?.fullName ?? '');
  const upload = useUploadQuestionImage();
  const [way, setWay] = useState<'draw' | 'file'>('draw');
  const [name, setName] = useState(me);
  const [ink, setInk] = useState(INKS[0].c);
  const [nib, setNib] = useState(5);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [clean, setClean] = useState(true);
  const [shown, setShown] = useState<{ cv: HTMLCanvasElement; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const live = useRef<Stroke | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const redraw = useCallback(() => {
    const ctx = pad.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, PAD_W, PAD_H);
    drawStrokes(ctx, live.current ? [...strokes, live.current] : strokes);
  }, [strokes]);
  useEffect(redraw, [redraw, way]);

  useEffect(() => {
    if (!file) return;
    let off = false;
    loadSignature(file, clean).then(
      (cv) => {
        if (off) return;
        if (cv) setShown({ cv, url: cv.toDataURL('image/png') });
        else {
          setShown(null);
          toast.error('Không thấy nét chữ ký trong ảnh này', { description: 'Hãy chụp rõ hơn, hoặc bỏ chọn “Xoá nền giấy”.' });
        }
      },
      () => !off && toast.error('Không mở được ảnh này'),
    );
    return () => {
      off = true;
    };
  }, [file, clean]);

  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = pad.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PAD_W, y: ((e.clientY - r.top) / r.height) * PAD_H };
  };
  const end = () => {
    const s = live.current;
    live.current = null;
    if (s) setStrokes((l) => [...l, s]);
  };

  const save = async () => {
    const cv = way === 'draw' ? pad.current && trim(pad.current) : shown?.cv;
    if (!cv) return toast.error(way === 'draw' ? 'Chưa có nét ký nào trên khung' : 'Chưa chọn ảnh chữ ký');
    setSaving(true);
    try {
      const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
      if (!blob) throw new Error('png');
      const f = await upload.mutateAsync(new File([blob], 'chu-ky.png', { type: 'image/png' }));
      onSave({ fileId: f.id, name: name.trim(), ratio: cv.height / cv.width });
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được chữ ký'));
    } finally {
      setSaving(false);
    }
  };

  const ready = way === 'draw' ? strokes.length > 0 : !!shown;
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Cách thêm chữ ký" className="inline-flex rounded-xs border border-ivory-300 bg-white p-0.5 text-[13.5px]">
        {(['draw', 'file'] as const).map((w) => (
          <button key={w} type="button" role="tab" aria-selected={way === w} onClick={() => setWay(w)} className={cn('inline-flex h-9 items-center gap-2 rounded-xs px-3 font-medium', way === w ? 'bg-navy-900 text-white' : 'hover:bg-ivory-100')}>
            {w === 'draw' ? <PenLine aria-hidden className="size-4" /> : <ImagePlus aria-hidden className="size-4" />}
            {w === 'draw' ? 'Ký trực tiếp' : 'Tải ảnh lên'}
          </button>
        ))}
      </div>

      {way === 'draw' ? (
        <div>
          <div className="relative overflow-hidden rounded-sm border-2 border-navy-300 bg-white">
            <span aria-hidden className="pointer-events-none absolute inset-x-[8%] bottom-[22%] border-b border-dashed border-ivory-300" />
            {!strokes.length && <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-[13px] text-subtle">Ký vào đây bằng ngón tay, bút cảm ứng hoặc chuột</p>}
            <canvas
              ref={pad}
              width={PAD_W}
              height={PAD_H}
              aria-label="Khung ký tên"
              className="relative block h-auto w-full cursor-crosshair touch-none"
              onPointerDown={(e) => {
                if (e.button !== 0 || live.current) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                live.current = { color: ink, size: nib, pts: [at(e)] };
                redraw();
              }}
              onPointerMove={(e) => {
                if (!live.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const ev = e.nativeEvent.getCoalescedEvents?.() ?? [];
                live.current.pts.push(...(ev.length ? ev : [e.nativeEvent]).map(at));
                redraw();
              }}
              onPointerUp={end}
              onPointerCancel={end}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div role="radiogroup" aria-label="Màu mực" className="flex gap-1.5">
              {INKS.map((k) => (
                <button key={k.c} type="button" role="radio" aria-checked={ink === k.c} aria-label={k.name} title={k.name} onClick={() => setInk(k.c)} className={cn('grid size-9 place-items-center rounded-full border-2', ink === k.c ? 'border-navy-700' : 'border-transparent')}>
                  <span className="size-6 rounded-full" style={{ background: k.c }} />
                </button>
              ))}
            </div>
            <div role="radiogroup" aria-label="Độ đậm nét" className="flex gap-1.5">
              {NIBS.map((n) => (
                <button key={n.v} type="button" role="radio" aria-checked={nib === n.v} aria-label={n.name} title={n.name} onClick={() => setNib(n.v)} className={cn('grid h-9 w-11 place-items-center rounded-xs border', nib === n.v ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 bg-white')}>
                  <span className="w-6 rounded-full" style={{ height: n.v, background: ink }} />
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" disabled={!strokes.length} onClick={() => setStrokes((l) => l.slice(0, -1))}>
              <Undo2 aria-hidden className="size-4" /> Bỏ nét cuối
            </Button>
            <Button variant="ghost" size="sm" disabled={!strokes.length} onClick={() => setStrokes([])}>
              Ký lại
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => picker.current?.click()}
            className="grid min-h-44 w-full place-items-center rounded-sm border-2 border-dashed border-navy-300 bg-white p-4 text-[14px] text-muted hover:bg-ivory-50"
          >
            {shown ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown.url} alt="Chữ ký đã chọn" className="max-h-56 max-w-full" />
            ) : (
              <span className="flex flex-col items-center gap-2">
                <ImagePlus aria-hidden className="size-7 text-navy-700" />
                Chọn ảnh chữ ký (PNG, JPG) hoặc chụp chữ ký trên giấy trắng
              </span>
            )}
          </button>
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) setFile(f);
            }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[13.5px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="size-4 accent-navy-700" checked={clean} onChange={(e) => setClean(e.target.checked)} /> Xoá nền giấy, chỉ giữ nét ký
            </label>
            {shown && (
              <Button variant="secondary" size="sm" onClick={() => picker.current?.click()}>
                Chọn ảnh khác
              </Button>
            )}
          </div>
        </div>
      )}

      <Field label="Tên dưới chữ ký" hint="Để trống nếu không cần in tên">
        {(p) => <Input {...p} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button loading={saving} disabled={!ready} onClick={save}>
          Lưu và đặt vào đề
        </Button>
        <Button variant="ghost" disabled={saving} onClick={onClose}>
          Hủy
        </Button>
      </div>
    </div>
  );
}

const signerSlots = (l: PaperLayout) => l.showSignatures && l.includeKey && l.paperStyle !== 'worksheet';
/** Đặt giữa cột ký duyệt thứ i, ngay dưới dòng "(Ký, ghi rõ họ tên)" */
const slotPos = (i: number, w: number, col: number) => ({ at: 'ks', x: Math.max(0, Math.min(col - w, (col / 3) * (i + 0.5) - w / 2)), y: 13 });
const endPos = (w: number, col: number) => ({ at: 'end', x: Math.max(0, col - w - 10), y: 4 });
const slotOf = (s: PaperSignature, col: number) => (s.at === 'ks' ? Math.min(2, Math.floor((s.x + s.w / 2) / (col / 3))) : -1);

/** Tạo chữ ký mới ở chỗ hợp lý: ô ký duyệt còn trống đầu tiên, hết ô thì cuối đề. */
export function placeSignature(layout: PaperLayout, s: NewSignature): PaperSignature {
  // Chữ ký dọc / vuông: thu bề rộng để không cao quá 25 mm
  const w = Math.round(Math.max(SIGNATURE_W.min, Math.min(SIGNATURE_W.initial, 25 / s.ratio)));
  const col = paperGeometry(layout).colW;
  const taken = new Set((layout.signatures ?? []).map((x) => slotOf(x, col)));
  const free = signerSlots(layout) ? [0, 1, 2].find((i) => !taken.has(i)) : undefined;
  return { id: Math.random().toString(36).slice(2, 10), ...s, w, ...(free === undefined ? endPos(w, col) : slotPos(free, w, col)) };
}

/** Khung công cụ "Chữ ký" ở cột trái trang in đề. */
export function SignaturePanel({
  layout,
  selected,
  onSelect,
  onChange,
  onAdd,
}: {
  layout: PaperLayout;
  selected: string;
  onSelect: (id: string) => void;
  onChange: (l: PaperSignature[]) => void;
  onAdd: () => void;
}) {
  const list = layout.signatures ?? [];
  const col = paperGeometry(layout).colW;
  const put = (id: string, p: Partial<PaperSignature>) => onChange(list.map((s) => (s.id === id ? { ...s, ...p } : s)));
  return (
    <div className="space-y-3">
      <Button size="sm" disabled={list.length >= MAX_SIGNATURES} onClick={onAdd}>
        <Plus aria-hidden className="size-4" /> Thêm chữ ký
      </Button>
      {list.length > 0 && <p className="text-[12.5px] leading-snug text-muted">Kéo chữ ký trên trang để đổi chỗ, kéo chấm xanh ở góc để đổi cỡ.</p>}
      {list.map((s, i) => {
        const on = s.id === selected;
        const hidden = (s.at === 'ks' && !signerSlots(layout)) || (s.at === 'kt' && (!layout.includeKey || layout.paperStyle === 'worksheet'));
        return (
          <div key={s.id} className={cn('rounded-xs border bg-white p-2.5', on ? 'border-sky-600 ring-1 ring-sky-600' : 'border-ivory-300')}>
            <div className="flex items-center gap-2">
              <button type="button" aria-pressed={on} title="Chọn chữ ký này trên trang" onClick={() => onSelect(s.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={questionImageUrl(s.fileId)} alt="" className="h-10 w-16 shrink-0 object-contain" />
                <span className="min-w-0 truncate text-[13px] font-medium">{s.name || `Chữ ký ${i + 1}`}</span>
              </button>
              <Button variant="ghost" size="sm" aria-label={`Xoá chữ ký ${s.name || i + 1}`} className="px-2 !text-critical" onClick={() => onChange(list.filter((x) => x.id !== s.id))}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </div>
            {on && (
              <div className="mt-2.5 space-y-2.5">
                <Input aria-label="Tên dưới chữ ký" placeholder="Tên dưới chữ ký" className="!h-9 text-[13px]" maxLength={80} value={s.name} onChange={(e) => put(s.id, { name: e.target.value })} />
                <label className="block text-[12.5px] text-muted">
                  Cỡ chữ ký: <b className="tabular text-ink">{Math.round(s.w)} mm</b>
                  <input
                    type="range"
                    min={SIGNATURE_W.min}
                    max={Math.min(SIGNATURE_W.max, Math.floor(col))}
                    value={s.w}
                    onChange={(e) => {
                      const w = Number(e.target.value);
                      put(s.id, { w, x: Math.max(0, Math.min(s.x, col - w)) });
                    }}
                    className="mt-1 block w-full accent-navy-700"
                  />
                </label>
                <div>
                  <p className="mb-1 text-[12.5px] text-muted">Đặt nhanh vào</p>
                  <div className="flex flex-wrap gap-1.5">
                    {signerSlots(layout) &&
                      layout.signers.map((t, k) => (
                        <Button key={k} variant="secondary" size="sm" className={cn(slotOf(s, col) === k && '!border-navy-700 !bg-navy-100')} onClick={() => put(s.id, slotPos(k, s.w, col))}>
                          {t || `Ô ký ${k + 1}`}
                        </Button>
                      ))}
                    <Button variant="secondary" size="sm" className={cn(s.at === 'end' && '!border-navy-700 !bg-navy-100')} onClick={() => put(s.id, endPos(s.w, col))}>
                      Cuối đề
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {hidden && <p className="mt-2 text-[12.5px] text-warning">Đang nằm ở trang đáp án nhưng trang đó không in. Bấm chọn rồi đặt vào Cuối đề.</p>}
          </div>
        );
      })}
    </div>
  );
}

export const SIGNATURE_CSS = `
.sig-edit [data-sig]{cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
.sig-edit [data-sig]:hover{outline:1.5px dashed rgba(2,132,199,.7);outline-offset:3px}
.sig-edit [data-sig-on]{outline:2px solid #0284c7!important;outline-offset:3px}
[data-sig-handle]{position:absolute;right:-13px;bottom:-13px;width:20px;height:20px;border-radius:50%;background:#0284c7;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:nwse-resize;touch-action:none}
[data-sig-handle]::after{content:"";position:absolute;inset:-12px}
@media print{.sig-edit [data-sig]{outline:none!important}[data-sig-handle]{display:none}}
`;

/** Bản in / xuất file: bỏ dấu chọn, mốc trống và thuộc tính chỉnh sửa. */
export function stripSignatureUi(root: HTMLElement) {
  root.querySelectorAll('[data-sig-handle]').forEach((n) => n.remove());
  root.querySelectorAll('[data-sig-on]').forEach((n) => n.removeAttribute('data-sig-on'));
  root.querySelectorAll('[data-sig-at]').forEach((n) => !n.childElementCount && n.remove());
}

/** Kéo thả và đổi cỡ chữ ký trên trang xem trước (chuột, bút, cảm ứng). */
export function useSignatureDrag({
  enabled,
  containerRef,
  signatures,
  colW,
  onChange,
  onSelect,
}: {
  /** Bề rộng một cột chữ trên tờ đề, mm */
  colW: number;
  enabled: boolean;
  containerRef: RefObject<HTMLElement | null>;
  signatures: PaperSignature[];
  onChange: (l: PaperSignature[]) => void;
  onSelect: (id: string) => void;
}) {
  const latest = useRef({ signatures, onChange, onSelect });
  useEffect(() => {
    latest.current = { signatures, onChange, onSelect };
  });
  useEffect(() => {
    if (!enabled) return;
    let stop: (() => void) | null = null;
    const down = (e: PointerEvent) => {
      const root = containerRef.current;
      const target = e.target as Element | null;
      const el = target?.closest<HTMLElement>('[data-sig]');
      if (!root || !el || !root.contains(el)) {
        // Bấm ra chỗ khác trên tờ đề: bỏ chọn
        if (root && target && root.contains(target)) latest.current.onSelect('');
        return;
      }
      if (e.button !== 0 || stop) return;
      const saved = latest.current.signatures.find((x) => x.id === el.dataset.sig);
      // Cột hẹp hơn lúc đặt chữ ký: vị trí đang thấy đã được kéo vào trong cột
      const s = saved && { ...saved, x: Math.max(0, Math.min(saved.x, colW - saved.w)) };
      const anchor = el.parentElement;
      if (!s || !anchor) return;
      e.preventDefault();
      e.stopPropagation();
      latest.current.onSelect(s.id);
      const sizing = !!target?.closest('[data-sig-handle]');
      // Mốc rộng đúng bằng vùng chữ → biết một mm bằng bao nhiêu điểm ảnh, kể cả khi trang xem trước đang thu nhỏ
      const k = anchor.getBoundingClientRect().width / colW;
      const from = { x: e.clientX, y: e.clientY, sx: window.scrollX, sy: window.scrollY };
      const img = el.querySelector('img');
      const widthAt = (ev: PointerEvent) => Math.min(SIGNATURE_W.max, Math.max(SIGNATURE_W.min, colW - s.x), Math.max(SIGNATURE_W.min, s.w + (ev.clientX - from.x) / k));
      let last = e;
      let moved = false;
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        last = ev;
        if (!moved && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 3) return;
        moved = true;
        if (sizing) {
          const w = widthAt(ev);
          el.style.width = `${w}mm`;
          if (img) Object.assign(img.style, { width: `${w}mm`, height: `${w * s.ratio}mm` });
        } else {
          // left/top tính theo mm nên không lệ thuộc mức thu phóng của trang
          el.style.left = `${s.x + (ev.clientX - from.x + window.scrollX - from.sx) / k}mm`;
          el.style.top = `${s.y + (ev.clientY - from.y + window.scrollY - from.sy) / k}mm`;
          // Kéo sát mép trên / dưới màn hình thì trang tự cuộn
          if (ev.clientY < 60) window.scrollBy(0, -14);
          else if (ev.clientY > window.innerHeight - 60) window.scrollBy(0, 14);
        }
      };
      const reset = () => {
        el.style.width = `${s.w}mm`;
        el.style.left = `${s.x}mm`;
        el.style.top = `${s.y}mm`;
        if (img) Object.assign(img.style, { width: `${s.w}mm`, height: `${(s.w * s.ratio).toFixed(2)}mm` });
      };
      const finish = (ev: PointerEvent) => {
        if (ev.pointerId !== e.pointerId) return;
        stop?.();
        if (!moved) return;
        const { signatures: list, onChange: change } = latest.current;
        const put = (p: Partial<PaperSignature>) => change(list.map((x) => (x.id === s.id ? { ...x, ...p } : x)));
        if (ev.type === 'pointercancel') return reset();
        if (sizing) return put({ w: Math.round(widthAt(last) * 10) / 10 });
        const now = el.getBoundingClientRect();
        reset();
        // Tờ giấy chứa tâm chữ ký, rồi mốc gần nhất phía trên
        const cy = (now.top + now.bottom) / 2;
        const paper = Array.from(root.querySelectorAll<HTMLElement>('.exam-paper')).find((p) => {
          const r = p.getBoundingClientRect();
          return cy >= r.top && cy <= r.bottom;
        });
        let marks = paper ? Array.from(paper.querySelectorAll<HTMLElement>('[data-sig-at]')) : [];
        // Khổ nhiều cột: chỉ xét các mốc cùng trang giấy, cùng cột với chữ ký
        const inside = (r: DOMRect, x: number, y: number) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2;
        const cx = (now.left + now.right) / 2;
        const sheets = paper ? Array.from(paper.querySelectorAll('.sheet-back')).map((b) => b.getBoundingClientRect()) : [];
        if (sheets.length && marks.length) {
          const sheet = sheets.find((r) => inside(r, cx, cy));
          marks = marks.filter((m) => {
            const r = m.getBoundingClientRect();
            return !!sheet && cx >= r.left - 8 && cx <= r.right + 8 && inside(sheet, r.left, r.top);
          });
          if (!marks.length) return void toast.info('Hãy thả chữ ký vào cột có câu hỏi');
        }
        if (!marks.length) return void toast.info('Chỉ đặt được chữ ký trên tờ đề và trang đáp án');
        const above = marks.filter((m) => m.getBoundingClientRect().top <= now.top + 1);
        const mark = above[above.length - 1] ?? marks[0];
        const r = mark.getBoundingClientRect();
        const round = (v: number) => Math.round(v * 10) / 10;
        put({
          at: mark.dataset.sigAt!,
          x: round(Math.max(0, Math.min(colW - s.w, (now.left - r.left) / k))),
          y: round(Math.min(280, Math.max(0, (now.top - r.top) / k))),
        });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      stop = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        stop = null;
      };
    };
    document.addEventListener('pointerdown', down, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      stop?.();
    };
  }, [enabled, containerRef, colW]);
}
