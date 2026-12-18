/**
 * Tạo file PDF ngay trên trình duyệt (không cần máy chủ có Chrome — ví dụ Render gói miễn phí).
 * Tờ đề được dựng trong khung ẩn rộng đúng khổ A4, chia trang theo quy tắc dàn trang (xem paginate),
 * rồi chụp từng trang thành ảnh nét (3× ≈ 288 dpi) ghép vào PDF.
 */

const PAGE_W = 794; // A4 ở 96 dpi
const PAGE_H = 1123;
const MARGIN_Y = Math.round((14 * 96) / 25.4); // lề trên/dưới 14 mm như bản in
const CONTENT_H = PAGE_H - 2 * MARGIN_Y;
const SCALE = 3;

/** Bỏ khung lề lặp của bản in (lề do PDF tự thêm), ẩn chữ chìm/logo (vẽ riêng), nền trong suốt. */
const EXTRA_CSS = `
html, body { background: transparent !important; width: ${PAGE_W}px; }
.print-frame > thead, .print-frame > tfoot { display: none !important; }
.exam-watermark, .exam-logo, .exam-logo-preview { display: none !important; }
`;

type Band = [top: number, bottom: number];

/** Một khối không cắt ngang trừ khi buộc phải (khi đó chỉ cắt giữa hai dòng). */
interface Atom {
  el: Element;
  offset: number;
  top: number;
  bottom: number;
  /** ngắt trang bắt buộc ngay trước khối (đáp án, phiếu trả lời, mã đề sau) */
  forced: boolean;
  /** dính với khối ngay sau (tiêu đề phần, khung chú thích) */
  keepWithNext: boolean;
  /** khối "không ngắt" (một câu hỏi) */
  avoid: boolean;
  bands?: Band[];
}

/** Các dải dòng (trên, dưới) trong một khối: dòng chữ, ảnh, hàng kẻ trống — gộp các phần chồng lên nhau. */
function lineBands(a: Atom): Band[] {
  if (a.bands) return a.bands;
  const doc = a.el.ownerDocument;
  const rects: Band[] = [];
  const add = (r: DOMRect) => {
    if (r.height > 0 && r.width > 0) rects.push([r.top + a.offset, r.bottom + a.offset]);
  };
  const walker = doc.createTreeWalker(a.el, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue?.trim()) continue;
    range.selectNodeContents(n);
    Array.from(range.getClientRects()).forEach(add);
  }
  // Ảnh và dòng kẻ trống để viết (hàng bảng không có chữ) cũng là "dòng" không được cắt ngang
  a.el.querySelectorAll('img, svg, canvas').forEach((x) => add(x.getBoundingClientRect()));
  if (a.el.tagName === 'TR' && !a.el.textContent?.trim()) add(a.el.getBoundingClientRect());
  a.el.querySelectorAll('tr').forEach((tr) => {
    if (!tr.textContent?.trim()) add(tr.getBoundingClientRect());
  });
  rects.sort((x, y) => x[0] - y[0]);
  const bands: Band[] = [];
  for (const [t, b] of rects) {
    const last = bands[bands.length - 1];
    if (last && t < last[1] - 1) last[1] = Math.max(last[1], b);
    else bands.push([t, b]);
  }
  a.bands = bands;
  return bands;
}

/**
 * Điểm ngắt đẹp nhất giữa hai dòng của khối `a` (phần trên vừa trang hiện tại):
 * mỗi bên giữ ít nhất `min` dòng — không để dòng lẻ trơ trọi cuối/đầu trang. null nếu không ngắt được.
 */
function lineCut(a: Atom, start: number, limit: number, min: number): number | null {
  const bands = lineBands(a).filter(([t]) => t >= start - 1); // phần khối còn lại trên trang này
  for (let k = bands.length - 1; k >= 1; k--) {
    if (k < min || bands.length - k < min) continue;
    const prevBottom = bands[k - 1][1];
    if (prevBottom > limit) continue;
    const cut = Math.max(prevBottom, Math.min(limit, (prevBottom + bands[k][0]) / 2));
    if (cut > start + 2) return cut;
  }
  return null;
}

const avoids = (v: string) => v === 'avoid' || v === 'avoid-page';

/** Các khối theo thứ tự trên → dưới. */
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
    const avoid = avoids(cs.breakInside) || avoids(cs.pageBreakInside);
    const atomic = el.tagName === 'IMG' || el.tagName === 'TR' || el.tagName === 'svg' || blockKids.length === 0 || (small && avoid);
    const keep = avoids(cs.breakAfter) || avoids(cs.pageBreakAfter);
    if (atomic && (small || blockKids.length === 0)) {
      if (r.height > 0) {
        atoms.push({ el, offset, top: r.top + offset, bottom: r.bottom + offset, forced: pendingForce, keepWithNext: keep, avoid });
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

/**
 * "Điểm xấu" cộng thêm cho từng cách ngắt (đơn vị: px khoảng trắng bỏ phí cuối trang tương đương).
 * Mỗi chỗ ngắt chọn cách có tổng (khoảng trắng + điểm xấu) nhỏ nhất — cùng ý tưởng với Word/InDesign:
 * ưu tiên giữ khối nguyên vẹn, nhưng không đổi lấy một khoảng trắng lớn.
 */
const COST = {
  /** chia một khung/đoạn thường (khung chú thích dài, đoạn dẫn) giữa hai dòng */
  splitBlock: 70,
  /** chia một câu hỏi (khối "không ngắt") giữa hai dòng */
  splitQuestion: 160,
  /** để khung chú thích/tiêu đề nhiều dòng ở cuối trang, câu đi kèm sang trang sau */
  strand: 110,
  /** để tiêu đề ngắn (1–2 dòng) trơ trọi cuối trang */
  strandHeading: 600,
  /** chỉ giữ 1 dòng ở một bên chỗ ngắt (dòng lẻ) */
  widow: 300,
  /** cắt ngang (khối cao hơn cả trang, không có chỗ ngắt giữa dòng) */
  hard: 100_000,
};

/** Các trang [đầu, cuối] của một tờ đề. */
function paginate(atoms: Atom[], top: number, bottom: number): Array<[number, number]> {
  const starts = [top];
  let start = top;

  /** Không cắt ngang khối nằm song song (cột phương án…); lùi vào khoảng trắng để dấu thanh (ế, ữ…) không lọt sang trang trước. */
  const tidy = (cut: number) => {
    for (const b of atoms) if (b.top < cut && b.bottom > cut && b.top > start + 2 && b.bottom - b.top <= CONTENT_H) cut = b.top;
    let above = start + 2;
    for (const b of atoms) if (b.bottom <= cut && b.bottom > above) above = b.bottom;
    return Math.max(above, cut - 8);
  };

  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    if (a.forced && a.top > start + 2) {
      start = a.top;
      starts.push(start);
    }
    let guard = 0;
    while (a.bottom > start + CONTENT_H && guard++ < 500) {
      const limit = start + CONTENT_H;
      const options: Array<{ cut: number | null; cost: number }> = [];
      const prev = atoms[i - 1];
      const glued = !!prev?.keepWithNext && prev.top > start + 2 && a.top - prev.bottom < 40;
      const splitCost = a.avoid ? COST.splitQuestion : COST.splitBlock;

      // 1) Đẩy nguyên khối (kèm khối dính trước nó) sang trang sau
      if (a.top > start + 2) options.push({ cut: tidy(glued ? prev.top : a.top), cost: 0 });
      if (glued) {
        // 2) Chia khung chú thích: ≥2 dòng cuối của khung đi cùng câu hỏi sang trang sau
        options.push({ cut: lineCut(prev, start, limit, 2), cost: COST.splitBlock });
        // 3) Để nguyên khung ở trang này, câu hỏi sang trang sau
        options.push({ cut: tidy(a.top), cost: lineBands(prev).length <= 2 ? COST.strandHeading : COST.strand });
      }
      // 4) Chia chính khối này giữa hai dòng (mỗi bên ≥2 dòng; bất đắc dĩ mới chịu 1 dòng)
      options.push({ cut: lineCut(a, start, limit, 2), cost: splitCost });
      options.push({ cut: lineCut(a, start, limit, 1), cost: splitCost + COST.widow });
      // 5) Cắt ngang
      options.push({ cut: limit, cost: COST.hard });

      let best = limit;
      let bestScore = Infinity;
      for (const o of options) {
        if (o.cut === null || o.cut <= start + 2 || o.cut > limit) continue;
        const score = limit - o.cut + o.cost;
        if (score < bestScore) {
          bestScore = score;
          best = o.cut;
        }
      }
      start = best;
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
      pdf.addImage(sheet.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      onPage?.(i + 1, pages.length);
    }
    overlay?.close();
    return pdf.output('blob');
  } finally {
    frame.remove();
  }
}
