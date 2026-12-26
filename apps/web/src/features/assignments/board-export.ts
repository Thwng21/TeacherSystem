/**
 * Xuất bảng giảng bài thành PDF (khổ A4, hoặc đúng khổ giấy của đề): tờ đề / phiếu / ảnh, kèm chữ và nét vẽ, đúng những chỗ đã tẩy.
 * Nền chụp bằng html2canvas; chữ và nét vẽ tự vẽ lên vì html2canvas bỏ qua mặt nạ (mask) của chỗ tẩy.
 */

import { PAPER_MARGIN_Y, type PaperGeometry } from '@teacheros/shared';

export interface BoardText {
  /** Khối chữ trên bảng, chỉ chứa đúng một đoạn chữ */
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  size: number;
  /** Đường đi của cục tẩy (toạ độ tính từ góc ô chữ) */
  cuts: { d: string; r: number }[];
}

type Band = [top: number, bottom: number];
const A4 = 297 / 210;

/** Các dải không được cắt ngang: dòng chữ, ảnh, hình. */
function contentBands(content: HTMLElement, zoom: number): Band[] {
  const top = content.getBoundingClientRect().top;
  const out: Band[] = [];
  const add = (r: DOMRect) => {
    if (r.width > 0 && r.height > 0) out.push([(r.top - top) / zoom - 2, (r.bottom - top) / zoom + 2]);
  };
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach(add);
  }
  content.querySelectorAll('img, svg').forEach((x) => add(x.getBoundingClientRect()));
  return out;
}

/** Các khối nên nằm trọn một trang (một câu hỏi kèm phương án). */
function keepWhole(content: HTMLElement, zoom: number, max: number): Band[] {
  const top = content.getBoundingClientRect().top;
  return Array.from(content.querySelectorAll<HTMLElement>('[style*="break-inside"]'))
    .filter((el) => el.style.breakInside.startsWith('avoid'))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height > 0 && r.height / zoom < max)
    .map((r) => [(r.top - top) / zoom, (r.bottom - top) / zoom]);
}

/** Chia trang A4: ưu tiên không cắt ngang chữ, câu hỏi lẫn nét vẽ, rồi tới không cắt ngang chữ. */
export function splitPages(height: number, pageH: number, margin: number, forced: number[], print: Band[], drawn: Band[]): Band[] {
  const pages: Band[] = [];
  let start = 0;
  while (height - start > 4 && pages.length < 200) {
    const room = pageH - margin * (start > 0 ? 2 : 1);
    const next = forced.find((f) => f > start + 4) ?? height;
    let end = Math.min(next, start + room);
    if (end < next) {
      const clear = (bands: Band[]) => {
        for (let y = end; y > start + room * 0.5; y -= 2) if (!bands.some(([t, b]) => t < y && b > y)) return y;
        return null;
      };
      end = clear([...print, ...drawn]) ?? clear(print) ?? end;
    }
    pages.push([start, end]);
    start = end;
  }
  return pages;
}

/** Đường kẻ dọc giữa các cột có chữ (html2canvas không vẽ column-rule): [x, y trên, y dưới] tính bằng px của trang chiếu. */
function columnRules(content: HTMLElement, g: PaperGeometry, zoom: number, width: number): [number, number, number][] {
  const mm = width / g.w;
  const box = content.getBoundingClientRect();
  return Array.from(content.querySelectorAll<HTMLElement>('.paper-rule')).flatMap((paper) => {
    const rects = Array.from(paper.querySelectorAll('.paper-cols p, .paper-cols td'), (el) => el.getBoundingClientRect());
    return Array.from(paper.querySelectorAll('.sheet-back'), (s) => (s.getBoundingClientRect().top - box.top) / zoom).flatMap((top) =>
      Array.from({ length: g.cols - 1 }, (_, i): [number, number, number] => [(g.left + (i + 1) * (g.colW + g.gap) - g.gap / 2) * mm, top + PAPER_MARGIN_Y * mm, top + (g.h - PAPER_MARGIN_Y) * mm]).filter(([x, y0, y1]) =>
        rects.some((r) => r.height > 0 && (r.left - box.left) / zoom > x && (r.top - box.top) / zoom >= y0 - 4 && (r.top - box.top) / zoom < y1),
      ),
    );
  });
}

/** Vẽ một ô chữ ra ảnh riêng rồi khoét những chỗ đã tẩy. */
function drawText(t: BoardText, zoom: number, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(t.w * scale);
  c.height = Math.ceil(t.h * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.font = `600 ${t.size}px Arial, sans-serif`;
  ctx.fillStyle = t.color;
  ctx.textBaseline = 'alphabetic';
  const ascent = ctx.measureText('M').fontBoundingBoxAscent;
  const node = t.el.firstChild;
  const box = t.el.parentElement!.getBoundingClientRect();
  if (node?.nodeType === Node.TEXT_NODE) {
    // Lấy đúng chỗ trình duyệt đã xuống dòng
    const text = node.nodeValue ?? '';
    const range = document.createRange();
    let line = null as { s: string; x: number; y: number } | null;
    const flush = () => line && ctx.fillText(line.s, line.x, line.y + ascent);
    for (let i = 0; i < text.length; ) {
      const ch = String.fromCodePoint(text.codePointAt(i)!);
      range.setStart(node, i);
      range.setEnd(node, i + ch.length);
      i += ch.length;
      const r = range.getClientRects()[0];
      if (ch === '\n') continue;
      const y: number | undefined = r ? (r.top - box.top) / zoom : undefined;
      if (line && (y === undefined || Math.abs(y - line.y) < t.size * 0.5)) line.s += ch;
      else if (r && y !== undefined) {
        flush();
        line = { s: ch, x: (r.left - box.left) / zoom, y };
      }
    }
    flush();
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const k of t.cuts) {
    ctx.lineWidth = k.r * 2;
    ctx.stroke(new Path2D(k.d));
  }
  return c;
}

async function svgImage(svg: SVGSVGElement, width: number, y: number, h: number, scale: number): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute('class');
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('viewBox', `0 ${y} ${width} ${h}`);
  copy.setAttribute('width', String(width * scale));
  copy.setAttribute('height', String(h * scale));
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  return img;
}

export async function boardPdf(o: {
  content: HTMLElement;
  svg: SVGSVGElement;
  texts: BoardText[];
  /** Khoảng trên dưới của từng nét vẽ và ô chữ */
  drawn: Band[];
  width: number;
  /** Khổ giấy (mm) khi nội dung đã chia sẵn thành từng tờ (.sheet-back) */
  sheet?: PaperGeometry;
  zoom: number;
  onPage: (done: number, total: number) => void;
}): Promise<Blob> {
  const { content, width, zoom } = o;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);
  const base = content.offsetHeight;
  // Ghi chú viết tràn xuống dưới trang vẫn được xuất
  const height = Math.max(base, ...o.drawn.map((b) => b[1] + 8));
  const paper = o.sheet ?? { w: 210, h: 297 };
  const whole = !o.sheet && height <= width * A4 * 1.1;
  const pageH = o.sheet ? (width * paper.h) / paper.w : whole ? Math.max(height, width * A4) : width * A4;
  const top = content.getBoundingClientRect().top;
  const papers = Array.from(content.querySelectorAll(o.sheet ? '.sheet-back' : '.board-paper')).map((p) => (p.getBoundingClientRect().top - top) / zoom);
  const margin = width * 0.05;
  const sheets = papers.map((y): Band => [y, y + pageH]);
  // Ghi chú viết xuống dưới tờ cuối: thêm trang cho phần đó
  const end = sheets.at(-1)?.[1] ?? 0;
  if (o.sheet && o.drawn.some((b) => b[1] > end + 30)) sheets.push([end, end + pageH]);
  const pages: Band[] = o.sheet ? sheets : whole && !papers.some((y) => y > 4) ? [[0, height]] : splitPages(height, pageH, margin, papers, contentBands(content, zoom), [...o.drawn, ...keepWhole(content, zoom, pageH * 0.45)]);

  const scale = ((1985 / 210) * paper.w) / width; // khoảng 240 dpi
  const rules = o.sheet ? columnRules(content, o.sheet, zoom, width) : [];
  const texts = o.texts.map((t) => ({ t, img: drawText(t, zoom, scale) }));
  const pdf = new jsPDF({ unit: 'mm', format: [paper.w, paper.h], orientation: paper.w > paper.h ? 'landscape' : 'portrait', compress: true });
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(width * scale);
  sheet.height = Math.round(pageH * scale);
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ canvas');

  for (let i = 0; i < pages.length; i++) {
    const [y0, y1] = pages[i];
    const h = y1 - y0;
    const at = (!o.sheet && y0 > 0 && !papers.some((p) => Math.abs(p - y0) < 1) ? margin : 0) * scale;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    const shotH = Math.min(y1, base) - y0;
    if (shotH > 0) {
      const shot = await html2canvas(content, {
        x: 0,
        y: y0,
        width,
        height: Math.ceil(shotH),
        scale,
        backgroundColor: '#fff',
        useCORS: true,
        logging: false,
        // Ảnh ngoài tờ đề không cần tải lại
        ignoreElements: (el) => el.tagName === 'IMG' && !content.contains(el),
        onclone: (_doc, el) => {
          // Bỏ phần đang phóng to / kéo trang
          if (el.parentElement) el.parentElement.style.transform = 'none';
        },
      });
      ctx.drawImage(shot, 0, at);
    }
    ctx.fillStyle = '#000';
    for (const [x, t, b] of rules) if (t >= y0 && b <= y1) ctx.fillRect(Math.round(x * scale), at + (t - y0) * scale, Math.max(1, Math.round(scale)), (b - t) * scale);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, at, sheet.width, h * scale);
    ctx.clip();
    for (const { t, img } of texts) if (t.y < y1 && t.y + t.h > y0) ctx.drawImage(img, t.x * scale, at + (t.y - y0) * scale);
    ctx.drawImage(await svgImage(o.svg, width, y0, h, scale), 0, at, sheet.width, h * scale);
    ctx.restore();
    if (i > 0) pdf.addPage([paper.w, paper.h], paper.w > paper.h ? 'landscape' : 'portrait');
    // Trang hơi dài hơn A4 thì thu nhỏ cho vừa, canh giữa
    const w = Math.min(paper.w, (paper.h * width) / pageH);
    pdf.addImage(sheet.toDataURL('image/jpeg', 0.88), 'JPEG', (paper.w - w) / 2, 0, w, (w * pageH) / width, undefined, 'FAST');
    o.onPage(i + 1, pages.length);
  }
  return pdf.output('blob');
}
