/**
 * Khung chú thích: sửa riêng từng khung trong một câu và định dạng riêng từng chữ trong khung.
 * Nội dung chú thích vẫn là chữ thuần (dùng cho nhập đề, bài làm trên máy…); định dạng từng chữ
 * lưu ở bố cục in theo vị trí ký tự, kèm bản chữ lúc định dạng để dời theo khi nội dung đổi.
 */
import { NOTE_BOX_SPLIT, noteParts } from './exam-prompt';
import type { EditStyle } from './exam-layout';

/** Định dạng áp được cho vài chữ (không có viền, căn lề: hai thứ đó thuộc về cả khung) */
export type RunStyle = Pick<EditStyle, 'color' | 'bg' | 'font' | 'size' | 'bold' | 'italic' | 'underline'>;
export const RUN_STYLE_KEYS = ['color', 'bg', 'font', 'size', 'bold', 'italic', 'underline'] as const;

export interface TextRun {
  /** Từ ký tự `s` đến trước ký tự `e` */
  s: number;
  e: number;
  st: RunStyle;
}
export interface NoteRuns {
  /** Toàn bộ chú thích của câu lúc định dạng */
  text: string;
  runs: TextRun[];
}

/** Vị trí từng khung trong chú thích của câu (cùng thứ tự với noteBoxes). */
export function noteBoxRanges(note?: string): { s: number; e: number }[] {
  const t = note ?? '';
  const out: { s: number; e: number }[] = [];
  const add = (a: number, b: number) => {
    const raw = t.slice(a, b);
    const s = a + raw.length - raw.trimStart().length;
    const e = a + raw.trimEnd().length;
    if (e > s) out.push({ s, e });
  };
  let last = 0;
  for (const m of t.matchAll(new RegExp(NOTE_BOX_SPLIT.source, 'g'))) {
    add(last, m.index);
    last = m.index + m[0].length;
  }
  add(last, t.length);
  return out;
}

/** Thay nội dung một khung, giữ nguyên các khung khác; để trống = bỏ khung đó. `start` = câu mở đầu phần. */
export function replaceNoteBox(q: { note?: string; noteSection?: number }, index: number, value: string, start: boolean): { note?: string; noteSection?: number } {
  const note = q.note ?? '';
  const ranges = noteBoxRanges(note);
  const r = ranges[index];
  const text = value.trim();
  if (!r) return { note: text || undefined, noteSection: q.noteSection };
  if (text) return { note: note.slice(0, r.s) + text + note.slice(r.e), noteSection: q.noteSection };
  const left = ranges.filter((_, i) => i !== index).map((x) => note.slice(x.s, x.e));
  if (!left.length) return { note: undefined, noteSection: undefined };
  // Ghi rõ số khung của phần, kẻo bớt một khung thì khung của phần bị hiểu thành khung của câu
  const n = noteParts(q, start).section.length;
  return { note: left.join('\n---\n'), noteSection: n || q.noteSection !== undefined ? (index < n ? n - 1 : n) : undefined };
}

const same = (a: RunStyle, b: RunStyle) => RUN_STYLE_KEYS.every((k) => a[k] === b[k]);

/** Sắp xếp, bỏ đoạn rỗng, gộp hai đoạn liền nhau cùng định dạng. */
function tidy(runs: TextRun[]): TextRun[] {
  const out: TextRun[] = [];
  for (const r of [...runs].sort((a, b) => a.s - b.s)) {
    if (r.e <= r.s || !RUN_STYLE_KEYS.some((k) => r.st[k] !== undefined)) continue;
    const last = out[out.length - 1];
    if (last && last.e === r.s && same(last.st, r.st)) last.e = r.e;
    else out.push({ ...r });
  }
  return out;
}

/** Đổi định dạng các chữ trong [a, b): thuộc tính undefined = bỏ; patch null = xoá hết định dạng. */
export function applyRun(runs: TextRun[], a: number, b: number, patch: RunStyle | null): TextRun[] {
  if (b <= a) return runs;
  const out: TextRun[] = [];
  let at = a;
  const put = (s: number, e: number, st: RunStyle) => {
    if (e <= s || !patch) return;
    const next: RunStyle = { ...st, ...patch };
    RUN_STYLE_KEYS.forEach((k) => next[k] === undefined && delete next[k]);
    out.push({ s, e, st: next });
  };
  for (const r of tidy(runs)) {
    if (r.e <= a || r.s >= b) {
      out.push(r);
      continue;
    }
    if (r.s < a) out.push({ s: r.s, e: a, st: r.st });
    put(at, Math.max(at, r.s), {});
    put(Math.max(a, r.s), Math.min(b, r.e), r.st);
    at = Math.min(b, r.e);
    if (r.e > b) out.push({ s: b, e: r.e, st: r.st });
  }
  put(at, b, {});
  return tidy(out);
}

/** Nội dung đổi từ `from` sang `to`: dời định dạng theo chữ (so phần đầu và phần cuối giống nhau). */
export function remapRuns(runs: TextRun[], from: string, to: string): TextRun[] {
  if (from === to || !runs.length) return runs;
  const max = Math.min(from.length, to.length);
  let p = 0;
  while (p < max && from[p] === to[p]) p++;
  let tail = 0;
  while (tail < max - p && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  const oldEnd = from.length - tail;
  const newEnd = to.length - tail;
  const move = (x: number, inside: number) => (x >= oldEnd ? x + newEnd - oldEnd : x <= p ? x : inside);
  return tidy(runs.map((r) => ({ ...r, s: move(r.s, newEnd), e: move(r.e, p) })));
}

/** Cắt [a, b) thành các đoạn liền nhau để vẽ. */
export function splitRuns(runs: TextRun[], a: number, b: number): { s: number; e: number; st: RunStyle | null }[] {
  const out: { s: number; e: number; st: RunStyle | null }[] = [];
  let at = a;
  for (const r of tidy(runs)) {
    const s = Math.max(at, r.s);
    const e = Math.min(b, r.e);
    if (e <= s) continue;
    if (s > at) out.push({ s: at, e: s, st: null });
    out.push({ s, e, st: r.st });
    at = e;
  }
  if (at < b) out.push({ s: at, e: b, st: null });
  return out;
}

/** Định dạng chung của mọi chữ trong [a, b) — để thanh công cụ hiện đúng trạng thái. */
export function commonRunStyle(runs: TextRun[], a: number, b: number): RunStyle {
  const parts = splitRuns(runs, a, b);
  const out: RunStyle = {};
  for (const k of RUN_STYLE_KEYS) {
    const v = parts[0]?.st?.[k];
    if (v !== undefined && parts.every((x) => x.st?.[k] === v)) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Từ (không tính dấu cách, dấu câu) tại vị trí `at`; không có thì trả về một điểm. */
export function wordAt(text: string, at: number): [number, number] {
  const Seg = (Intl as { Segmenter?: new (l: string, o: { granularity: 'word' }) => { segment: (t: string) => Iterable<{ segment: string; index: number; isWordLike?: boolean }> } }).Segmenter;
  if (Seg) {
    for (const x of new Seg('vi', { granularity: 'word' }).segment(text)) {
      if (x.isWordLike && x.index <= at && at <= x.index + x.segment.length) return [x.index, x.index + x.segment.length];
    }
    return [at, at];
  }
  let s = at;
  let e = at;
  while (s > 0 && !/\s/.test(text[s - 1])) s--;
  while (e < text.length && !/\s/.test(text[e])) e++;
  return [s, e];
}

const MAX_NOTES = 2000;
const MAX_RUNS = 500;

export function normalizeNoteRuns(v: unknown, clean: (s: unknown) => EditStyle | null): Record<string, NoteRuns> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, NoteRuns> = {};
  for (const [id, raw] of Object.entries(v).slice(0, MAX_NOTES)) {
    const r = raw as Partial<NoteRuns> | null;
    if (id.length > 80 || !r || typeof r !== 'object' || typeof r.text !== 'string' || r.text.length > 4000 || !Array.isArray(r.runs)) continue;
    const len = r.text.length;
    const runs: TextRun[] = [];
    let at = 0;
    for (const x of r.runs.slice(0, MAX_RUNS)) {
      const st = clean(x?.st);
      if (!st || !Number.isInteger(x.s) || !Number.isInteger(x.e) || x.s < at || x.e <= x.s || x.e > len) continue;
      const only: RunStyle = {};
      for (const k of RUN_STYLE_KEYS) if (st[k] !== undefined) (only as Record<string, unknown>)[k] = st[k];
      runs.push({ s: x.s, e: x.e, st: only });
      at = x.e;
    }
    const done = tidy(runs);
    if (done.length) out[id] = { text: r.text, runs: done };
  }
  return out;
}

export function validNoteRuns(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const list = Object.entries(v);
  return (
    list.length <= MAX_NOTES &&
    list.every(([id, x]) => id.length <= 80 && !!x && typeof x === 'object' && typeof (x as NoteRuns).text === 'string' && (x as NoteRuns).text.length <= 4000 && Array.isArray((x as NoteRuns).runs) && (x as NoteRuns).runs.length <= MAX_RUNS)
  );
}
