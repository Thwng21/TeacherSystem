import JSZip from 'jszip';
import type { ExamParagraph } from '@teacheros/shared';

/**
 * Đọc đoạn văn từ file Word (.docx) mà không cần thư viện chuyển đổi:
 * giải nén word/document.xml, lấy chữ từng đoạn (kể cả trong bảng), tái tạo số/chữ đánh tự động
 * ("Câu 1:", "A.") từ numbering.xml và đánh dấu ký tự được nhấn mạnh
 * (in đậm, gạch chân, chữ màu, tô nền) để nhận ra đáp án đúng.
 */
const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');

const on = (rpr: string, tag: string) => {
  const m = new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`).exec(rpr);
  if (!m) return false;
  return !/w:val="(?:0|false|none)"/.test(m[0]);
};

export function emphasized(rpr: string): boolean {
  if (!rpr) return false;
  if (on(rpr, 'b') || on(rpr, 'u') || on(rpr, 'highlight')) return true;
  const color = /<w:color\s[^>]*w:val="([0-9A-Fa-f]{6})"/.exec(rpr)?.[1];
  if (color) {
    const r = parseInt(color.slice(0, 2), 16);
    const g = parseInt(color.slice(2, 4), 16);
    const b = parseInt(color.slice(4, 6), 16);
    if (Math.max(r, g, b) - Math.min(r, g, b) > 90) return true; // chữ màu rõ rệt, không tính đen/xám
  }
  const shd = /<w:shd\s[^>]*w:fill="([0-9A-Fa-f]{6})"/.exec(rpr)?.[1];
  return !!shd && !['FFFFFF', '000000'].includes(shd.toUpperCase());
}

interface Lvl {
  fmt: string;
  text: string;
  start: number;
}

function roman(n: number) {
  const t: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of t) {
    while (n >= v) {
      s += r;
      n -= v;
    }
  }
  return s;
}

function fmtNum(n: number, fmt: string) {
  switch (fmt) {
    case 'upperLetter':
      return String.fromCharCode(64 + (((n - 1) % 26) + 1));
    case 'lowerLetter':
      return String.fromCharCode(96 + (((n - 1) % 26) + 1));
    case 'upperRoman':
      return roman(n);
    case 'lowerRoman':
      return roman(n).toLowerCase();
    case 'bullet':
    case 'none':
      return '';
    default:
      return String(n);
  }
}

/** Chống "zip bomb": từ chối phần XML giải nén quá lớn (JSZip lưu kích thước gốc trong _data). */
const MAX_XML_BYTES = 40 * 1024 * 1024;
function assertSize(f: JSZip.JSZipObject): void {
  const size = (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof size === 'number' && size > MAX_XML_BYTES) throw new Error('File Word quá lớn để đọc');
}

async function readNumbering(zip: JSZip) {
  const f = zip.file('word/numbering.xml');
  const abstract = new Map<string, Map<number, Lvl>>();
  const nums = new Map<string, string>();
  if (!f) return { abstract, nums };
  assertSize(f);
  const xml = await f.async('string');
  for (const am of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const lvls = new Map<number, Lvl>();
    for (const lm of am[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      lvls.set(Number(lm[1]), {
        fmt: /<w:numFmt\s+w:val="([^"]+)"/.exec(lm[2])?.[1] ?? 'decimal',
        text: decode(/<w:lvlText\s+w:val="([^"]*)"/.exec(lm[2])?.[1] ?? ''),
        start: Number(/<w:start\s+w:val="(\d+)"/.exec(lm[2])?.[1] ?? 1),
      });
    }
    abstract.set(am[1], lvls);
  }
  for (const nm of xml.matchAll(/<w:num\b[^>]*w:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const a = /<w:abstractNumId\s+w:val="(\d+)"/.exec(nm[2])?.[1];
    if (a) nums.set(nm[1], a);
  }
  return { abstract, nums };
}

export async function readDocxParagraphs(buffer: Buffer): Promise<ExamParagraph[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Không đọc được file. Hãy lưu đề dưới dạng Word (.docx).');
  }
  const doc = zip.file('word/document.xml');
  if (!doc) throw new Error('Không phải file Word hợp lệ (.docx)');
  assertSize(doc);
  const xml = await doc.async('string');
  const numbering = await readNumbering(zip);
  const counters = new Map<string, number[]>();

  const out: ExamParagraph[] = [];
  for (const pm of xml.matchAll(/<w:p[\s>][\s\S]*?<\/w:p>/g)) {
    const p = pm[0];
    const ppr = /<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p)?.[0] ?? '';
    let text = '';
    const mask: boolean[] = [];
    let level: number | null = null;

    const numId = /<w:numId\s+w:val="(\d+)"/.exec(ppr)?.[1];
    if (numId && numId !== '0') {
      const ilvl = Number(/<w:ilvl\s+w:val="(\d+)"/.exec(ppr)?.[1] ?? 0);
      const lvls = numbering.abstract.get(numbering.nums.get(numId) ?? '');
      const absId = numbering.nums.get(numId) ?? numId;
      const c = counters.get(absId) ?? [];
      const lvl = lvls?.get(ilvl);
      c[ilvl] = (c[ilvl] ?? (lvl?.start ?? 1) - 1) + 1;
      c.length = ilvl + 1; // đặt lại các cấp con
      counters.set(absId, c);
      if (lvl && lvl.fmt !== 'bullet' && lvl.fmt !== 'none') {
        const label = lvl.text.replace(/%(\d)/g, (_, k: string) => {
          const li = Number(k) - 1;
          return fmtNum(c[li] ?? 1, lvls?.get(li)?.fmt ?? 'decimal');
        });
        if (label.trim()) {
          text = `${label} `;
          for (let i = 0; i < text.length; i++) mask.push(false);
        }
      } else level = ilvl + 1;
    }

    for (const rm of p.matchAll(/<w:r[\s>][\s\S]*?<\/w:r>/g)) {
      const r = rm[0];
      const em = emphasized(/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r)?.[0] ?? '');
      for (const tm of r.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g)) {
        const piece = tm[1] !== undefined ? decode(tm[1]) : ' ';
        text += piece;
        for (let i = 0; i < piece.length; i++) mask.push(em);
      }
    }
    if (text.trim()) out.push({ text, mask, level });
  }
  return out;
}
