import { buildPdfInBrowser } from '@/features/assignments/client-pdf';
import { api } from '@/lib/api-client';
import { PAPER_CSS } from './paper-model';

/** Chiều cao phần chữ trên một tờ A4 (lề trên dưới 14 mm) */
const PAGE_MM = 269;
const WIDTH_MM = 178;
const px = (mm: number) => (mm * 96) / 25.4;

/** Chiều cao mỗi giấy khi in 2 hoặc 3 giấy một tờ (chừa 10 mm cho đường cắt) */
const partMm = (n: number) => Math.floor((PAGE_MM - 1 - 10 * (n - 1)) / n);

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
.paper .half { box-sizing: content-box; }
.half + .half { margin-top: 5mm; border-top: 1px dashed #000; padding-top: 5mm; }
`;

export interface Layout {
  /** Cỡ chữ (pt) */
  size: number;
  perSheet: 1 | 2 | 3;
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
 * Cỡ chữ thật khi in. Nhiều giấy một tờ thì thu chữ dần (tới 10,5) cho vừa, không vừa thì bớt số giấy trên tờ.
 */
export function fitLayout(papers: string[], want: Layout): Layout & { tight: boolean } {
  for (const n of [3, 2] as const)
    if (n <= want.perSheet) for (let size = want.size; size >= 10.5; size -= 0.5) if (measure(papers, size) <= px(partMm(n))) return { size, perSheet: n, tight: size < want.size || n < want.perSheet };
  // Một giấy một tờ: nhỏ chữ đi một chút (không dưới 11) nếu nhờ vậy bớt được một trang
  const pagesAt = (size: number) => Math.ceil((measure(papers, size) + 12) / px(PAGE_MM));
  let best = { size: want.size, pages: pagesAt(want.size) };
  if (best.pages > 1)
    for (let size = want.size - 0.5; size >= 11; size -= 0.5) {
      const pages = pagesAt(size);
      if (pages < best.pages) best = { size, pages };
    }
  return { size: best.size, perSheet: 1, tight: want.perSheet > 1 || best.size < want.size };
}

export const pageCount = (html: string, size: number) => Math.max(1, Math.ceil((measure([html], size) + 12) / px(PAGE_MM)));

export function paperDocument(papers: string[], layout: Layout, title: string): string {
  const sheets: string[] = [];
  const n = layout.perSheet;
  if (n > 1) for (let i = 0; i < papers.length; i += n) sheets.push(papers.slice(i, i + n).map((p) => `<div class="half" style="height:${partMm(n)}mm">${p}</div>`).join(''));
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
    // Bảng ghi tay ngắn thì giữ nguyên khối, chỉ danh sách dài mới lặp tiêu đề
    if (!head || head.closest('table')!.tBodies[0].rows.length < 15 || box.scrollHeight <= px(PAGE_MM)) return html;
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
