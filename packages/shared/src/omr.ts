/**
 * Phiếu trả lời trắc nghiệm chấm bằng camera.
 * - omrSheet: bố cục phiếu A4 (đơn vị mm) sinh từ đề; dùng chung cho trang in và bộ nhận dạng.
 * - scanOmr: đọc ảnh xám → tìm 4 ô đen ở góc, nắn phối cảnh và độ cong, đo độ đậm từng ô tròn.
 * Thuần TypeScript, chạy ngay trên điện thoại; ảnh không cần gửi lên máy chủ.
 */
import { normalizeText, type AnswerSheet, type AssessmentQuestion } from './assessment';
import { examVersion, questionNumbers, type PaperLayout } from './exam-layout';
import { materializeCode } from './exam-codes';

export const OMR_W = 210;
export const OMR_H = 297;
export const OMR_R = 2.1;
const PITCH = 5.6;
const M = 12; // tâm ô đen góc cách mép
export const OMR_CORNERS = [
  { x: M, y: M },
  { x: OMR_W - M, y: M },
  { x: OMR_W - M, y: OMR_H - M },
  { x: M, y: OMR_H - M },
];
export const OMR_CORNER_SIZE = 8;
export const OMR_MARK_SIZE = 4;
/** Ô đen nhỏ cạnh góc trên bên trái: phân biệt đầu và cuối phiếu */
export const OMR_ORIENT = { x: 22, y: M };
/** Ô đen nhỏ dọc hai mép: bù độ cong của giấy */
const EDGE_Y = [1, 2, 3, 4].map((k) => M + (k * (OMR_H - 2 * M)) / 5);
export const OMR_EDGES = EDGE_Y.flatMap((y) => [
  { x: M, y },
  { x: OMR_W - M, y },
]);

export const OMR_NUM_CHARS = ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
const NUM_COLS = 4;
const NUM_STEP = 4.75;

export interface OmrBubble {
  x: number;
  y: number;
  /** Nhóm một lựa chọn: s0–s3 (số phiếu), c0… (mã đề), q{ô}, t{ô}.{ý}, n{ô}.{cột} */
  g: string;
  /** Giá trị trong nhóm */
  v: number;
  label: string;
}
export interface OmrSlot {
  kind: 'choice' | 'tf' | 'num';
  /** Số thứ tự câu in trên phiếu */
  no: number;
  /** Số phương án / số ý */
  size: number;
}
export interface OmrText {
  x: number;
  y: number;
  text: string;
  size: number;
  bold?: boolean;
  anchor?: 'start' | 'middle' | 'end';
}
export interface OmrVersion {
  code: number | null;
  questions: AssessmentQuestion[];
}
export interface OmrSheet {
  slots: OmrSlot[];
  bubbles: OmrBubble[];
  texts: OmrText[];
  boxes: { x: number; y: number; w: number; h: number }[];
  codeDigits: number;
  /** Mã câu theo từng ô, cho mỗi mã đề */
  map: { code: number | null; questions: AssessmentQuestion[]; ids: string[] }[];
  /** Câu không tô được trên phiếu (tự luận, điền khuyết, đáp án dài…): thầy cô nhập điểm */
  manualIds: string[];
  /** Lý do không tạo được phiếu */
  error: string | null;
}

/** Mọi mã đề của bài (kể cả mã không chọn in lần này), đúng như khi in đề. */
export function omrVersions(questions: AssessmentQuestion[], layout: PaperLayout, seed: string): OmrVersion[] {
  if (layout.codes.length) return layout.codes.map((c) => ({ code: c.code, questions: materializeCode(questions, c) }));
  const withCode = layout.versions > 1 || layout.showCode;
  return Array.from({ length: layout.versions }, (_, i) => ({ code: withCode ? layout.firstCode + i : null, questions: examVersion(questions, i, seed) }));
}

const numeric = (s: string): number | null => {
  const t = s.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
/** Đáp án số viết vừa 4 ô (gồm dấu trừ và dấu phẩy). */
const fitsGrid = (s: string) => numeric(s) !== null && s.trim().length <= NUM_COLS;

function slotOf(q: AssessmentQuestion): Omit<OmrSlot, 'no'> | null {
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      return q.options.length <= 6 ? { kind: 'choice', size: q.options.length } : null;
    case 'TRUE_FALSE':
      return q.statements.length <= 6 ? { kind: 'tf', size: q.statements.length } : null;
    case 'SHORT_ANSWER':
      return q.accepted.some(fitsGrid) ? { kind: 'num', size: NUM_COLS } : null;
    default:
      return null;
  }
}

const KINDS = ['choice', 'tf', 'num'] as const;
const TITLES = { choice: 'Trắc nghiệm: tô kín một ô tròn cho mỗi câu', tf: 'Đúng / Sai: mỗi ý tô Đ hoặc S', num: 'Trả lời ngắn: viết đáp án vào ô vuông rồi tô theo từng cột' } as const;
const TOP = 97;
const BOTTOM = OMR_H - 14;
const LEFT = 21;
const WIDTH = 168;

export function omrSheet(versions: OmrVersion[], opts: Pick<PaperLayout, 'restartNumbering' | 'startNumber'>): OmrSheet {
  const all = versions.length ? versions : [{ code: null, questions: [] }];
  let kinds: OmrSlot['kind'][] = [...KINDS];
  // Đề quá dài: bỏ dần phần chiếm nhiều chỗ, chuyển sang chấm tay, còn hơn không chấm được gì
  for (;;) {
    const s = build(all, opts, kinds);
    if (s.error !== 'LONG') return s;
    if (kinds.length === 1) return { ...s, error: 'Đề có quá nhiều câu trắc nghiệm để đặt vừa một trang phiếu (tối đa khoảng 140 câu)' };
    kinds = kinds.slice(0, -1);
  }
}

function build(versions: OmrVersion[], opts: Pick<PaperLayout, 'restartNumbering' | 'startNumber'>, kinds: OmrSlot['kind'][]): OmrSheet {
  // Câu tô được phải tô được ở mọi mã đề (mã đề có thể thay câu khác)
  const blocked = new Set<string>();
  for (const v of versions)
    for (const q of v.questions) {
      const s = slotOf(q);
      if (!s || !kinds.includes(s.kind)) blocked.add(q.id);
    }
  const empty = { slots: [], bubbles: [], texts: [], boxes: [], codeDigits: 0, map: [], manualIds: [...blocked] };

  const map: OmrSheet['map'] = [];
  let slots: OmrSlot[] | null = null;
  for (const v of versions) {
    const nos = questionNumbers(v.questions, opts.restartNumbering, opts.startNumber);
    const list = KINDS.flatMap((k) => v.questions.filter((q) => !blocked.has(q.id) && slotOf(q)!.kind === k).sort((a, b) => nos.get(a.id)! - nos.get(b.id)!));
    const mine = list.map((q) => ({ ...slotOf(q)!, no: nos.get(q.id)! }));
    if (!slots) slots = mine;
    else if (mine.length !== slots.length || mine.some((s, i) => s.kind !== slots![i].kind || s.no !== slots![i].no))
      return { ...empty, error: `Mã đề ${v.code} có thứ tự dạng câu khác các mã còn lại nên không dùng chung một mẫu phiếu được` };
    else mine.forEach((s, i) => (slots![i].size = Math.max(slots![i].size, s.size)));
    map.push({ code: v.code, questions: v.questions, ids: list.map((q) => q.id) });
  }
  if (!slots?.length) return { ...empty, error: 'Đề chưa có câu nào tô được trên phiếu (cần câu trắc nghiệm, đúng/sai hoặc trả lời ngắn bằng số)' };

  const bubbles: OmrBubble[] = [];
  const texts: OmrText[] = [];
  const boxes: OmrSheet['boxes'] = [];
  const add = (x: number, y: number, g: string, v: number, label: string) => bubbles.push({ x, y, g, v, label });

  // Số phiếu và mã đề
  const codes = versions.map((v) => v.code).filter((c): c is number => c !== null);
  const codeDigits = codes.length ? Math.max(3, String(Math.max(...codes)).length) : 0;
  const grid = (x0: number, n: number, key: string, title: string) => {
    texts.push({ x: x0 + ((n - 1) * PITCH) / 2, y: 33, text: title, size: 3.4, bold: true, anchor: 'middle' });
    for (let c = 0; c < n; c++) {
      boxes.push({ x: x0 + c * PITCH - PITCH / 2, y: 35, w: PITCH, h: 6 });
      for (let d = 0; d < 10; d++) add(x0 + c * PITCH, 45 + d * 5, `${key}${c}`, d, String(d));
    }
  };
  grid(138, 4, 's', 'Số phiếu');
  if (codeDigits) grid(170, codeDigits, 'c', 'Mã đề');

  let y = TOP;
  const section = (k: OmrSlot['kind']) => {
    texts.push({ x: LEFT, y: y + 1.2, text: TITLES[k], size: 3.4, bold: true });
    y += 7;
  };
  const by = (k: OmrSlot['kind']) => slots!.map((s, i) => ({ ...s, i })).filter((s) => s.kind === k);

  const choice = by('choice');
  if (choice.length) {
    section('choice');
    const size = Math.max(...choice.map((s) => s.size));
    const colW = 9 + size * PITCH + 3;
    const maxCols = Math.max(1, Math.floor((WIDTH + 4) / colW));
    let cols = 1;
    while (cols < maxCols && Math.ceil(choice.length / cols) > 10) cols++;
    const rows = Math.ceil(choice.length / cols);
    const step = Math.min(WIDTH / cols, colW + 10);
    choice.forEach((s, k) => {
      const c = Math.floor(k / rows);
      const r = k % rows;
      const x = LEFT + c * step;
      const cy = y + 2 + r * PITCH + Math.floor(r / 5) * 1.4;
      texts.push({ x: x + 5.5, y: cy + 1.2, text: String(s.no), size: 3.4, bold: true, anchor: 'end' });
      for (let o = 0; o < s.size; o++) add(x + 9.5 + o * PITCH, cy, `q${s.i}`, o, String.fromCharCode(65 + o));
    });
    y += 2 + rows * PITCH + Math.floor((rows - 1) / 5) * 1.4 + 4;
  }

  const tf = by('tf');
  if (tf.length) {
    section('tf');
    const w = 21;
    const per = Math.floor(WIDTH / w);
    for (let from = 0; from < tf.length; from += per) {
      const row = tf.slice(from, from + per);
      row.forEach((s, k) => {
        const x = LEFT + k * w;
        texts.push({ x: x + 9.5, y: y + 1, text: `Câu ${s.no}`, size: 3.4, bold: true, anchor: 'middle' });
        for (let a = 0; a < s.size; a++) {
          const cy = y + 5.4 + a * PITCH;
          texts.push({ x: x + 3, y: cy + 1.2, text: `${String.fromCharCode(97 + a)})`, size: 3.2, anchor: 'end' });
          add(x + 6.8, cy, `t${s.i}.${a}`, 1, 'Đ');
          add(x + 6.8 + PITCH, cy, `t${s.i}.${a}`, 0, 'S');
        }
      });
      y += 5.4 + Math.max(...row.map((s) => s.size)) * PITCH + 3;
    }
  }

  const num = by('num');
  if (num.length) {
    section('num');
    const w = 28;
    const per = Math.floor(WIDTH / w);
    for (let from = 0; from < num.length; from += per) {
      num.slice(from, from + per).forEach((s, k) => {
        const x = LEFT + k * w + 3;
        texts.push({ x: x + (3 * PITCH) / 2, y: y + 1, text: `Câu ${s.no}`, size: 3.4, bold: true, anchor: 'middle' });
        for (let c = 0; c < NUM_COLS; c++) {
          boxes.push({ x: x + c * PITCH - PITCH / 2, y: y + 2.5, w: PITCH, h: 6 });
          OMR_NUM_CHARS.forEach((ch, v) => {
            if ((ch === '-' && c !== 0) || (ch === ',' && (c === 0 || c === NUM_COLS - 1))) return;
            add(x + c * PITCH, y + 12.2 + v * NUM_STEP, `n${s.i}.${c}`, v, ch);
          });
        }
      });
      y += 12.2 + OMR_NUM_CHARS.length * NUM_STEP + 3;
    }
  }
  if (y - 3 > BOTTOM) return { ...empty, error: 'LONG' };
  return { slots, bubbles, texts, boxes, codeDigits, map, manualIds: versions[0].questions.filter((q) => blocked.has(q.id)).map((q) => q.id), error: null };
}

/** Số phiếu 4 chữ số của học sinh: 4 chữ số cuối của mã học sinh. Trùng hoặc không có số → null (chọn tay). */
export function omrNumbers(students: { studentId: string; studentCode: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const seen = new Map<string, string[]>();
  for (const s of students) {
    const d = s.studentCode.replace(/\D/g, '').slice(-4);
    if (!d) continue;
    const n = d.padStart(4, '0');
    seen.set(n, [...(seen.get(n) ?? []), s.studentId]);
  }
  for (const [n, ids] of seen) if (ids.length === 1) out.set(ids[0], n);
  return out;
}

// ───────────────────────── Nhận dạng ─────────────────────────

export interface GrayImage {
  data: Uint8Array | Uint8ClampedArray;
  w: number;
  h: number;
}
export interface OmrRead {
  ok: true;
  /** Số phiếu / mã đề; '?' = cột chưa tô hoặc tô hai ô */
  number: string;
  code: string;
  /** Các ô được tô theo nhóm */
  marks: Record<string, number[]>;
  /** Nhóm có ô tô mờ, tẩy chưa sạch: nên xem lại */
  doubtful: string[];
  /** Vị trí trên ảnh của một điểm trên phiếu (mm) */
  at: (x: number, y: number) => { x: number; y: number };
}
export type OmrResult = OmrRead | { ok: false; reason: string };

export function rgbaToGray(rgba: Uint8ClampedArray, w: number, h: number): GrayImage {
  const data = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, w, h };
}

/** Phép chiếu phối cảnh đưa 4 điểm `from` về 4 điểm `to`. */
function homography(from: { x: number; y: number }[], to: { x: number; y: number }[]): number[] | null {
  const a: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i];
    const { x: u, y: v } = to[i];
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-9) return null;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      if (f) for (let k = c; k < 9; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((row, i) => row[8] / row[i]);
}
const project = (h: number[], x: number, y: number) => {
  const d = h[6] * x + h[7] * y + 1;
  return { x: (h[0] * x + h[1] * y + h[2]) / d, y: (h[3] * x + h[4] * y + h[5]) / d };
};

interface Blob {
  x: number;
  y: number;
  n: number;
  bw: number;
  bh: number;
}

/** Vùng tối liền nhau có dạng gần vuông (ngưỡng theo độ sáng xung quanh nên chịu được bóng đổ). */
function darkBlobs(img: GrayImage): { blobs: Blob[]; dark: Uint8Array } {
  const { data, w, h } = img;
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const r = Math.max(12, Math.round(Math.min(w, h) / 14));
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      if (data[y * w + x] * (y1 - y0) * (x1 - x0) < sum * 0.72) dark[y * w + x] = 1;
    }
  }
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const blobs: Blob[] = [];
  const side = Math.min(w, h);
  const minN = Math.max(9, (side * 0.008) ** 2);
  const maxN = (side * 0.13) ** 2;
  for (let s = 0; s < seen.length; s++) {
    if (!dark[s] || seen[s]) continue;
    let top = 0;
    stack[top++] = s;
    seen[s] = 1;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let x0 = w;
    let x1 = 0;
    let y0 = h;
    let y1 = 0;
    while (top) {
      const p = stack[--top];
      const x = p % w;
      const y = (p / w) | 0;
      n++;
      sx += x;
      sy += y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && dark[p - 1] && !seen[p - 1]) (seen[p - 1] = 1), (stack[top++] = p - 1);
      if (x < w - 1 && dark[p + 1] && !seen[p + 1]) (seen[p + 1] = 1), (stack[top++] = p + 1);
      if (y > 0 && dark[p - w] && !seen[p - w]) (seen[p - w] = 1), (stack[top++] = p - w);
      if (y < h - 1 && dark[p + w] && !seen[p + w]) (seen[p + w] = 1), (stack[top++] = p + w);
    }
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (n < minN || n > maxN || bw / bh > 2.4 || bh / bw > 2.4 || n / (bw * bh) < 0.45) continue;
    blobs.push({ x: sx / n, y: sy / n, n, bw, bh });
  }
  return { blobs, dark };
}

/** Xếp 4 điểm theo chiều kim đồng hồ trên ảnh; null nếu không tạo thành tứ giác lồi đủ lớn. */
function clockwise(p: Blob[], minArea: number): Blob[] | null {
  const cx = (p[0].x + p[1].x + p[2].x + p[3].x) / 4;
  const cy = (p[0].y + p[1].y + p[2].y + p[3].y) / 4;
  const s = p.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = s[i];
    const b = s[(i + 1) % 4];
    const c = s[(i + 2) % 4];
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return null;
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2 >= minArea ? s : null;
}

export function scanOmr(img: GrayImage, sheet: OmrSheet): OmrResult {
  const { data, w, h } = img;
  const { blobs, dark } = darkBlobs(img);
  const isDark = (p: { x: number; y: number }) => {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    return x >= 0 && y >= 0 && x < w && y < h && dark[y * w + x] === 1;
  };
  const big = blobs.slice().sort((a, b) => b.n - a.n).slice(0, 14);
  let best: { score: number; h: number[] } | null = null;
  const checks = [OMR_ORIENT, ...OMR_EDGES];
  for (let a = 0; a < big.length; a++)
    for (let b = a + 1; b < big.length; b++)
      for (let c = b + 1; c < big.length; c++)
        for (let d = c + 1; d < big.length; d++) {
          if (big[a].n > big[d].n * 3.4) break;
          const quad = clockwise([big[a], big[b], big[c], big[d]], w * h * 0.12);
          if (!quad) continue;
          for (let r = 0; r < 4; r++) {
            const H = homography(OMR_CORNERS, [0, 1, 2, 3].map((k) => quad[(k + r) % 4]));
            if (!H) continue;
            // Ô định hướng phải tối, các ô dọc mép phải tối, khoảng giữa hai ô phải sáng
            if (!isDark(project(H, OMR_ORIENT.x, OMR_ORIENT.y)) || isDark(project(H, OMR_W - OMR_ORIENT.x, OMR_H - OMR_ORIENT.y))) continue;
            let score = 0;
            for (const m of checks) if (isDark(project(H, m.x, m.y))) score++;
            for (const y of EDGE_Y) for (const x of [M, OMR_W - M]) if (isDark(project(H, x, y + 8))) score--;
            if (!best || score > best.score) best = { score, h: H };
          }
        }
  if (!best || best.score < 7) return { ok: false, reason: big.length < 4 ? 'Chưa thấy đủ 4 ô đen ở góc phiếu' : 'Chưa nhận ra phiếu. Đưa cả 4 góc vào khung hình, giữ phẳng và đủ sáng' };
  const H = best.h;

  // Độ cong của giấy: lệch giữa vị trí tính và vị trí thật của các ô dọc mép
  const mm = Math.hypot(project(H, 106, 148).x - project(H, 105, 148).x, project(H, 106, 148).y - project(H, 105, 148).y);
  if (mm < 2.2) return { ok: false, reason: 'Phiếu quá nhỏ trong khung hình, đưa máy lại gần hơn' };
  const knots = [M, ...EDGE_Y, OMR_H - M];
  const shift = [M, OMR_W - M].map((x) =>
    knots.map((y, k) => {
      if (k === 0 || k === knots.length - 1) return { x: 0, y: 0 };
      const p = project(H, x, y);
      let near: Blob | null = null;
      let dist = 3.2 * mm;
      for (const b of blobs) {
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < dist && b.n > (OMR_MARK_SIZE * mm) ** 2 * 0.4 && b.n < (OMR_MARK_SIZE * mm) ** 2 * 2.2) {
          dist = d;
          near = b;
        }
      }
      return near ? { x: near.x - p.x, y: near.y - p.y } : { x: 0, y: 0 };
    }),
  );
  const at = (x: number, y: number) => {
    const p = project(H, x, y);
    const t = Math.min(knots.length - 1.0001, Math.max(0, ((y - M) / (OMR_H - 2 * M)) * (knots.length - 1)));
    const k = Math.floor(t);
    const f = t - k;
    const u = (x - M) / (OMR_W - 2 * M);
    const lerp = (s: { x: number; y: number }[], c: 'x' | 'y') => s[k][c] * (1 - f) + s[k + 1][c] * f;
    return { x: p.x + lerp(shift[0], 'x') * (1 - u) + lerp(shift[1], 'x') * u, y: p.y + lerp(shift[0], 'y') * (1 - u) + lerp(shift[1], 'y') * u };
  };
  const pixel = (x: number, y: number) => {
    const p = at(x, y);
    const px = Math.min(w - 1, Math.max(0, Math.round(p.x)));
    const py = Math.min(h - 1, Math.max(0, Math.round(p.y)));
    return data[py * w + px];
  };

  // Độ đậm từng ô so với giấy trắng sát bên (0 = trắng, 1 = đen)
  const level = sheet.bubbles.map((b) => {
    let sum = 0;
    let n = 0;
    for (let dx = -3; dx <= 3; dx++)
      for (let dy = -3; dy <= 3; dy++) {
        if (dx * dx + dy * dy > 10) continue;
        sum += pixel(b.x + dx * 0.48, b.y + dy * 0.48);
        n++;
      }
    const around = [pixel(b.x - 2.75, b.y - 2.55), pixel(b.x + 2.75, b.y - 2.55), pixel(b.x - 2.75, b.y + 2.55), pixel(b.x + 2.75, b.y + 2.55)].sort((p, q) => p - q);
    const paper = Math.max(1, (around[2] + around[3]) / 2);
    return Math.max(0, 1 - sum / n / paper);
  });
  const sorted = level.slice().sort((p, q) => p - q);
  const blank = sorted[Math.floor(sorted.length * 0.4)];
  const hi = blank + 0.2;
  const lo = blank + 0.11;

  const groups = new Map<string, { v: number; d: number }[]>();
  sheet.bubbles.forEach((b, i) => groups.set(b.g, [...(groups.get(b.g) ?? []), { v: b.v, d: level[i] }]));
  const marks: Record<string, number[]> = {};
  const doubtful: string[] = [];
  for (const [g, list] of groups) {
    const top = Math.max(...list.map((x) => x.d));
    // Vết tẩy: mờ hẳn so với ô đậm nhất cùng nhóm → không tính, nhưng báo để xem lại
    const on = list.filter((x) => x.d >= hi && x.d - blank >= (top - blank) * 0.45);
    marks[g] = on.map((x) => x.v).sort((p, q) => p - q);
    if (list.some((x) => x.d >= lo && !on.includes(x))) doubtful.push(g);
  }
  const digits = (key: string, n: number) => Array.from({ length: n }, (_, c) => (marks[`${key}${c}`]?.length === 1 ? String(marks[`${key}${c}`][0]) : '?')).join('');
  return { ok: true, number: digits('s', 4), code: digits('c', sheet.codeDigits), marks, doubtful, at };
}

export interface OmrAnswers {
  code: number | null;
  answers: AnswerSheet;
  /** Câu cần thầy cô nhìn lại: tô hai ô, tô mờ, tô thiếu cột… */
  review: Record<string, string>;
}

/** Tìm mã đề theo các chữ số đọc được. */
export function omrCode(sheet: OmrSheet, read: string): number | null | undefined {
  if (!sheet.codeDigits) return sheet.map[0]?.code ?? null;
  return sheet.map.find((m) => m.code !== null && String(m.code).padStart(sheet.codeDigits, '0') === read)?.code;
}

/** Đổi các ô đã tô thành câu trả lời theo mã câu của mã đề. */
export function omrAnswers(sheet: OmrSheet, marks: Record<string, number[]>, code: number | null, doubtful: string[] = []): OmrAnswers {
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  const answers: AnswerSheet = {};
  const review: Record<string, string> = {};
  sheet.slots.forEach((s, i) => {
    const id = m.ids[i];
    const q = m.questions.find((x) => x.id === id)!;
    if (doubtful.some((g) => g === `q${i}` || g.startsWith(`t${i}.`) || g.startsWith(`n${i}.`))) review[id] = 'Có ô tô mờ hoặc tẩy chưa sạch';
    if (q.type === 'SINGLE_CHOICE') {
      const on = marks[`q${i}`] ?? [];
      answers[id] = on.length === 1 && on[0] < q.options.length ? on[0] : null;
      if (on.length > 1) review[id] = 'Tô nhiều hơn một ô: tính là sai';
    } else if (q.type === 'MULTIPLE_CHOICE') {
      answers[id] = (marks[`q${i}`] ?? []).filter((v) => v < q.options.length);
    } else if (q.type === 'TRUE_FALSE') {
      answers[id] = q.statements.map((_, a) => {
        const on = marks[`t${i}.${a}`] ?? [];
        if (on.length > 1) review[id] = `Ý ${String.fromCharCode(97 + a)} tô cả Đúng và Sai: tính là sai`;
        return on.length === 1 ? on[0] === 1 : null;
      });
    } else if (q.type === 'SHORT_ANSWER') {
      let raw = '';
      for (let c = 0; c < NUM_COLS; c++) {
        const on = marks[`n${i}.${c}`] ?? [];
        if (on.length > 1) review[id] = `Cột ${c + 1} tô nhiều hơn một ô`;
        if (on.length === 1) raw += OMR_NUM_CHARS[on[0]];
      }
      answers[id] = matchNumber(q.accepted, raw);
    }
  });
  return { code: m.code, answers, review };
}

/** "0,50" và "0.5" là một: đưa về đúng cách viết của đáp án để chấm như bài làm trên máy. */
export function matchNumber(accepted: string[], raw: string): string {
  const n = numeric(raw);
  if (n === null) return raw;
  return accepted.find((a) => numeric(a) === n && normalizeText(a) !== '') ?? raw;
}
