/**
 * Tạo file PDF ngay trên trình duyệt (không cần máy chủ có Chrome — ví dụ Render gói miễn phí).
 * Tờ đề được dựng trong khung ẩn rộng đúng khổ A4, tự chia trang sao cho không cắt ngang dòng chữ,
 * hàng bảng, ảnh hay khối "không ngắt" (câu hỏi), rồi chụp từng trang thành ảnh nét (2×) ghép vào PDF.
 */

const PAGE_W = 794; // A4 ở 96 dpi
const PAGE_H = 1123;
const MARGIN_Y = Math.round((14 * 96) / 25.4); // lề trên/dưới 14 mm như bản in
const CONTENT_H = PAGE_H - 2 * MARGIN_Y;
const SCALE = 2;

/** Bỏ khung lề lặp của bản in (lề do PDF tự thêm), ẩn chữ chìm/logo (vẽ riêng dưới nội dung), nền trong suốt. */
const EXTRA_CSS = `
html, body { background: transparent !important; width: ${PAGE_W}px; }
.print-frame > thead, .print-frame > tfoot { display: none !important; }
.exam-watermark, .exam-logo, .exam-logo-preview { display: none !important; }
`;

interface Atom {
  top: number;
  bottom: number;
  forced: boolean;
  keepWithNext: boolean;
}

const avoids = (v: string) => v === 'avoid' || v === 'avoid-page';

/** Các khối không được cắt ngang, theo thứ tự trên → dưới. */
function collectAtoms(root: HTMLElement, win: Window, offset: number): Atom[] {
  const atoms: Atom[] = [];
  let pendingForce = false;

  const walk = (el: Element) => {
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none') return;
    if (cs.breakBefore === 'page' || cs.pageBreakBefore === 'always') pendingForce = true;
    const r = el.getBoundingClientRect();
    const blockKids = Array.from(el.children).filter((c) => {
      const d = win.getComputedStyle(c).display;
      return d !== 'none' && d !== 'inline' && d !== 'contents';
    });
    const small = r.height <= CONTENT_H;
    const atomic = el.tagName === 'IMG' || el.tagName === 'TR' || el.tagName === 'svg' || blockKids.length === 0 || (small && (avoids(cs.breakInside) || avoids(cs.pageBreakInside)));
    const keep = avoids(cs.breakAfter) || avoids(cs.pageBreakAfter);
    if (atomic && (small || blockKids.length === 0)) {
      if (r.height > 0) {
        atoms.push({ top: r.top + offset, bottom: r.bottom + offset, forced: pendingForce, keepWithNext: keep });
        pendingForce = false;
      }
    } else {
      blockKids.forEach(walk);
      if (keep && atoms.length) atoms[atoms.length - 1].keepWithNext = true;
    }
  };
  Array.from(root.children).forEach(walk);
  return atoms.sort((a, b) => a.top - b.top || a.bottom - b.bottom);
}

/** Điểm bắt đầu của từng trang trong một tờ đề. */
function paginate(atoms: Atom[], top: number, bottom: number): Array<[number, number]> {
  const starts = [top];
  let start = top;
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (a.forced && a.top > start + 2) {
      start = a.top;
      starts.push(start);
    }
    let guard = 0;
    while (a.bottom > start + CONTENT_H && guard++ < 500) {
      let cut = a.top;
      // Tiêu đề phần/câu "dính" với khối ngay sau
      const prev = atoms[i - 1];
      if (prev?.keepWithNext && prev.top > start + 2 && a.top - prev.bottom < 40) cut = Math.min(cut, prev.top);
      // Không cắt ngang khối nằm song song (cột đáp án, phương án chia cột…)
      for (const b of atoms) if (b.top < cut && b.bottom > cut && b.top > start + 2 && b.bottom - b.top <= CONTENT_H) cut = b.top;
      if (cut <= start + 2) cut = start + CONTENT_H; // khối cao hơn cả trang → đành cắt
      else {
        // Dấu thanh tiếng Việt (ế, ữ, ả…) nhô lên trên khung chữ → lùi điểm cắt vào khoảng trắng phía trên
        // (không lấn vào khối đã nằm trọn ở trang này)
        let above = start + 2;
        for (const b of atoms) if (b.bottom <= cut && b.bottom > above) above = b.bottom;
        cut = Math.max(above, cut - 8);
      }
      start = cut;
      starts.push(start);
    }
  }
  return starts
    .map((s, i): [number, number] => [s, Math.min(starts[i + 1] ?? bottom, s + CONTENT_H, bottom)])
    .filter(([s, e]) => e - s > 4);
}

const waitImages = (doc: Document) =>
  Promise.all(
    Array.from(doc.images).map((img) =>
      img.complete
        ? null
        : new Promise((r) => {
            img.onload = img.onerror = r;
          }),
    ),
  );

/**
 * @param html trang tờ đề đầy đủ (frameDocument)
 * @param overlayPng ảnh trong suốt cỡ trang A4 chứa chữ chìm + logo (in chồng lên mọi trang)
 */
export async function buildPdfInBrowser(html: string, overlayPng: Uint8Array | null, onPage?: (done: number, total: number) => void): Promise<Blob> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([import('jspdf'), import('html2canvas-pro')]);

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  Object.assign(frame.style, { position: 'fixed', left: '-12000px', top: '0', width: `${PAGE_W}px`, height: `${PAGE_H}px`, border: '0' });
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) throw new Error('Không tạo được khung dựng PDF');
    doc.open();
    doc.write(html.replace('</head>', `<style>${EXTRA_CSS}</style></head>`));
    doc.close();
    await waitImages(doc);
    await doc.fonts?.ready;
    const fullH = Math.max(doc.documentElement.scrollHeight, PAGE_H);
    frame.style.height = `${fullH}px`;
    await new Promise((r) => requestAnimationFrame(() => r(null)));

    // Mỗi tờ (.exam-paper — nhiều mã đề, phiếu trả lời riêng) bắt đầu trang mới
    const papers = Array.from(doc.querySelectorAll<HTMLElement>('.exam-paper'));
    const roots = papers.length ? papers : [doc.body];
    const pages: Array<[number, number]> = [];
    for (const root of roots) {
      const r = root.getBoundingClientRect();
      const offset = win.scrollY;
      pages.push(...paginate(collectAtoms(root, win, offset), r.top + offset, r.bottom + offset));
    }
    if (!pages.length) throw new Error('Tờ đề trống');

    const overlay = overlayPng ? await createImageBitmap(new Blob([overlayPng as BlobPart], { type: 'image/png' })) : null;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    const sheet = document.createElement('canvas');
    sheet.width = PAGE_W * SCALE;
    sheet.height = PAGE_H * SCALE;
    const ctx = sheet.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ canvas');

    for (let i = 0; i < pages.length; i++) {
      const [y0, y1] = pages[i];
      const shot = await html2canvas(doc.body, {
        x: 0,
        y: y0,
        width: PAGE_W,
        height: Math.ceil(y1 - y0),
        windowWidth: PAGE_W,
        windowHeight: fullH,
        scrollX: 0,
        scrollY: 0,
        scale: SCALE,
        backgroundColor: null,
        useCORS: true,
        logging: false,
      });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.drawImage(shot, 0, MARGIN_Y * SCALE);
      // Tờ đề có nền trắng riêng → vẽ chữ chìm/logo LÊN TRÊN kiểu "multiply": giấy trắng hiện chữ chìm mờ,
      // chữ đen của đề vẫn đen nguyên (giống mực in chồng lên nhau), không bị nền trắng che mất.
      if (overlay) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(overlay, 0, 0, sheet.width, sheet.height);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(sheet.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      onPage?.(i + 1, pages.length);
    }
    overlay?.close();
    return pdf.output('blob');
  } finally {
    frame.remove();
  }
}
