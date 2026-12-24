import { buildPdfInBrowser } from '@/features/assignments/client-pdf';
import { api } from '@/lib/api-client';
import { PAPER_CSS } from './paper-model';

/** Chiều cao phần chữ trên một tờ A4 (lề trên dưới 14 mm) và của nửa tờ khi in hai giấy */
const PAGE_MM = 269;
const HALF_MM = 129;
const WIDTH_MM = 178;
const px = (mm: number) => (mm * 96) / 25.4;

/** Lề giấy bằng hàng đầu, hàng cuối bảng: trang in không dính ngày giờ, đường dẫn của trình duyệt */
const DOC_CSS = `
@page { size: A4 portrait; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.exam-paper + .exam-paper { break-before: page; page-break-before: always; }
.print-frame { width: 100%; border-collapse: collapse; }
.print-frame > thead { display: table-header-group; }
.print-frame > tfoot { display: table-footer-group; }
.print-frame > thead td, .print-frame > tfoot td { height: 14mm; padding: 0; }
.print-frame > tbody > tr > td { padding: 0 14mm 0 18mm; vertical-align: top; }
.half { height: ${HALF_MM}mm; }
.half + .half { margin-top: 5mm; border-top: 1px dashed #000; padding-top: 5mm; }
`;

export interface Layout {
  /** Cỡ chữ (pt) */
  size: number;
  perSheet: 1 | 2;
}

function measure(papers: string[], size: number): number {
  const box = document.createElement('div');
  box.className = 'paper';
  box.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;width:${WIDTH_MM}mm;font-size:${size}pt`;
  const css = document.createElement('style');
  css.textContent = PAPER_CSS;
  document.body.append(css, box);
  let max = 0;
  // Tờ dài nhất quyết định: chỉ cần đo vài tờ nhiều chữ nhất
  for (const html of [...papers].sort((a, b) => b.length - a.length).slice(0, 6)) {
    box.innerHTML = html;
    max = Math.max(max, box.scrollHeight);
  }
  box.remove();
  css.remove();
  return max;
}

/**
 * Cỡ chữ thật khi in. Hai giấy một tờ thì thu chữ dần (tới 10,5) cho vừa nửa tờ, không vừa thì trả về một giấy một tờ.
 */
export function fitLayout(papers: string[], want: Layout): Layout & { tight: boolean } {
  if (want.perSheet === 1) return { ...want, tight: false };
  for (let size = want.size; size >= 10.5; size -= 0.5) if (measure(papers, size) <= px(HALF_MM)) return { size, perSheet: 2, tight: size < want.size };
  return { size: want.size, perSheet: 1, tight: true };
}

export const pageCount = (html: string, size: number) => Math.max(1, Math.ceil((measure([html], size) - 2) / px(PAGE_MM)));

export function paperDocument(papers: string[], layout: Layout, title: string): string {
  const sheets: string[] = [];
  if (layout.perSheet === 2) for (let i = 0; i < papers.length; i += 2) sheets.push(papers.slice(i, i + 2).map((p) => `<div class="half">${p}</div>`).join(''));
  else sheets.push(...papers);
  const body = sheets
    .map((s) => `<div class="exam-paper paper" style="font-size:${layout.size}pt"><table class="print-frame"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>${s}</td></tr></tbody></table></div>`)
    .join('');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${title.replace(/[<>&]/g, '')}</title><style>${DOC_CSS}${PAPER_CSS}</style></head><body>${body}</body></html>`;
}

/** Máy chủ không tạo được PDF thì các lần sau tạo thẳng trên máy người dùng */
let serverBroken = false;

/** PDF tạo trên trình duyệt không tự lặp dòng tiêu đề bảng: chèn sẵn tiêu đề vào đầu trang sau */
function repeatHeads(papers: string[], size: number): string[] {
  const css = document.createElement('style');
  css.textContent = PAPER_CSS;
  const box = document.createElement('div');
  box.className = 'paper';
  box.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;width:${WIDTH_MM}mm;font-size:${size}pt`;
  document.body.append(css, box);
  const out = papers.map((html) => {
    box.innerHTML = html;
    const head = box.querySelector('.p-table > table > thead > tr');
    if (!head || box.scrollHeight <= px(PAGE_MM)) return html;
    const top = box.getBoundingClientRect().top;
    const limit = px(PAGE_MM) - 8;
    let start = top;
    for (const tr of Array.from(box.querySelectorAll<HTMLElement>('.p-table > table > tbody > tr'))) {
      const r = tr.getBoundingClientRect();
      if (r.bottom - start <= limit || r.top <= start) continue;
      const copy = head.cloneNode(true) as HTMLElement;
      copy.style.breakBefore = 'page';
      tr.before(copy);
      start = copy.getBoundingClientRect().top;
    }
    return box.innerHTML;
  });
  css.remove();
  box.remove();
  return out;
}

export async function makePdf(papers: string[], layout: Layout, title: string, onPage: (done: number, total: number) => void): Promise<Blob> {
  if (!serverBroken) {
    const html = paperDocument(papers, layout, title);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20_000);
    try {
      return await api<Blob>('/exports/pdf', { method: 'POST', body: { html, title }, blob: true, signal: ctl.signal });
    } catch {
      serverBroken = true;
    } finally {
      clearTimeout(timer);
    }
  }
  // Tách các tờ ra một khoảng khi chụp ảnh: dấu của chữ hoa ở đầu tờ sau không lọt xuống đáy tờ trước
  const html = paperDocument(layout.perSheet === 1 ? repeatHeads(papers, layout.size) : papers, layout, title);
  return buildPdfInBrowser(html.replace('</style>', () => '.exam-paper { padding-top: 4px; margin-bottom: 24px; }</style>'), null, onPage);
}

export async function printPapers(html: string, title: string): Promise<void> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error('Trình duyệt chặn khung in');
  }
  doc.open();
  doc.write(html);
  doc.close();
  await doc.fonts?.ready;
  // Tên file gợi ý khi lưu PDF từ hộp in
  const old = document.title;
  document.title = title;
  win.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
  win.focus();
  win.print();
  document.title = old;
  setTimeout(() => frame.remove(), 60_000);
}
