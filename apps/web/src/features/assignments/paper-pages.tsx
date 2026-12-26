/** Tờ đề chia thành từng trang giấy: khổ giấy, cột, đầu trang, chân trang, chữ chìm. Dùng cho bản xem trước, bản in và bảng chiếu. */
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { BAND_EDGE, BAND_H, BAND_PT, pageBands, PAPER_MARGIN_Y, paperGeometry, questionImageUrl, type LogoPos, type PageBands, type PaperLayout } from '@teacheros/shared';
import { cn } from '@/lib/cn';

/** Trình duyệt chia được đề thành từng trang giấy xếp dọc ngay trên bản xem trước (Chrome, Edge bản mới) */
export const canPage = () => typeof CSS !== 'undefined' && CSS.supports('column-wrap', 'wrap');

/** Khoảng trống giữa hai trang giấy trên bản xem trước (mm) */
const SHEET_GAP = 7;

/**
 * CSS của khổ nhiều cột. Trên màn hình: chữ chảy qua các cột rồi xuống trang giấy kế tiếp (column-wrap), giống hệt bản in.
 * Khi in: trình duyệt tự chia cột theo trang; lề trên / dưới lặp lại mọi trang nhờ box-decoration-break.
 * A4 dọc một cột: xem trước cũng chia trang như vậy, còn in thì dùng khung bảng print-frame (xem toPrintFrame).
 */
export function formatCss(layout: PaperLayout, target: 'preview' | 'frame'): string {
  const g = paperGeometry(layout);
  // Khung in không có CSS nền của trang web: đặt lại cho giống để ngắt trang, ngắt cột trùng với bản xem trước
  const reset = `*, *::before, *::after { box-sizing: border-box; } p { margin: 0; }`;
  if (g.cols === 1 && target === 'frame') return reset;
  if (g.cols === 1 && !canPage()) return '';
  const pad = `${PAPER_MARGIN_Y}mm ${g.right}mm ${PAPER_MARGIN_Y}mm ${g.left}mm`;
  const cols = `
.paper-cols { column-count: ${g.cols}; column-gap: ${g.gap}mm; column-fill: auto; }
.paper-rule .paper-cols { column-rule: 1px solid #000; }
.paper-wide .paper-cols { column-count: 1; }
.paper-cols > div { break-before: auto !important; page-break-before: auto !important; }`;
  const print = `
.exam-paper { width: auto !important; min-height: 0 !important; margin: 0 !important; padding: ${pad} !important; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.paper-cols { height: auto !important; column-height: auto !important; column-wrap: nowrap !important; }
.sheet-back, .sheet-label { display: none !important; }`;
  const page = `@page { size: ${g.w}mm ${g.h}mm; margin: 0; }`;
  if (target === 'frame') return `${reset}${page}${cols}${print}`;
  return `${cols}
@media screen {
  .print-area > div { background: transparent !important; }
  .exam-paper { position: relative; box-sizing: border-box; width: ${g.w}mm; padding: ${pad}; margin: 0 auto ${SHEET_GAP}mm; }
  .paper-cols { position: relative; column-height: ${g.contentH}mm; column-wrap: wrap; row-gap: ${2 * PAPER_MARGIN_Y + SHEET_GAP}mm; }
  .sheet-back { position: absolute; left: 0; width: ${g.w}mm; height: ${g.h}mm; overflow: hidden; background-color: #fff; }
  .sheet-label { position: absolute; left: 0; width: ${g.w}mm; height: ${SHEET_GAP}mm; line-height: ${SHEET_GAP}mm; }
}
/* Trình duyệt chưa có column-wrap: các trang nối nhau sang phải, kéo ngang để xem */
@supports not (column-wrap: wrap) {
  @media screen { .exam-paper { overflow-x: auto; } .paper-cols { height: ${g.contentH}mm; } }
}
@media print { ${page}${print} }`;
}

const BAND_FONT = `${BAND_PT}pt/${BAND_H}mm "Times New Roman", Times, serif`;
const BAND_TEXT_ALIGN = ['left', 'center', 'right'] as const;

/** Một dòng đầu trang / chân trang: chữ ở trái, giữa, phải; `top` = khoảng cách từ đầu tờ (mm). */
export function BandRow({ cells, layout, top }: { cells: PageBands['header']; layout: PaperLayout; top: number }) {
  const g = paperGeometry(layout);
  return (
    <div className="page-band" style={{ position: 'absolute', top: `${top}mm`, left: `${g.left}mm`, width: `${g.w - g.left - g.right}mm`, height: `${BAND_H}mm`, font: BAND_FONT, color: '#000' }}>
      {cells.map((t, i) => t && (
        <span key={i} style={{ position: 'absolute', inset: 0, textAlign: BAND_TEXT_ALIGN[i], whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {t}
        </span>
      ))}
    </div>
  );
}

/** Đếm số trang của một tờ khi trình duyệt không chia trang được trên bản xem trước: dàn chữ sang ngang, mỗi cột cao bằng một trang. */
function countPages(node: Element, layout: PaperLayout, wide: boolean): number {
  const g = paperGeometry(layout);
  const cols = wide ? 1 : g.cols;
  const w = wide ? g.w - g.left - g.right : g.colW;
  const box = document.createElement('div');
  box.setAttribute('style', `position:absolute;left:-30000px;top:0;visibility:hidden;width:${w}mm;height:${g.contentH}mm;column-width:${w}mm;column-gap:0;column-fill:auto;font:${layout.fontSize}pt/${layout.lineSpacing || 1.35} "Times New Roman",serif`);
  box.append(...Array.from(node.childNodes, (n) => n.cloneNode(true)));
  document.body.append(box);
  const n = Math.round(box.scrollWidth / box.clientWidth);
  box.remove();
  return Math.max(1, Math.ceil(n / cols));
}

/** Đặt đầu trang, chân trang vào từng trang của bản in. Vị trí tính theo số trang nên mỗi mã đề đánh số lại từ 1. */
export function stampBands(root: HTMLElement, layout: PaperLayout) {
  if (!pageBands(layout, 1, 1)) return;
  const g = paperGeometry(layout);
  root.querySelectorAll<HTMLElement>('.exam-paper').forEach((paper) => {
    const total = Number(paper.dataset.pages) || countPages(paper.querySelector('.paper-cols, .print-frame > tbody > tr > td') ?? paper, layout, paper.classList.contains('paper-wide'));
    for (let i = 0; i < total; i++) {
      const bands = pageBands(layout, i + 1, total, Number(paper.dataset.code) || null)!;
      for (const [cells, y] of [[bands.header, BAND_EDGE], [bands.footer, g.h - BAND_EDGE - BAND_H]] as const) {
        if (!cells.some(Boolean)) continue;
        const row = document.createElement('div');
        row.className = 'page-band';
        row.setAttribute('style', `position:absolute;top:${i * g.h + y}mm;left:${g.left}mm;width:${g.w - g.left - g.right}mm;height:${BAND_H}mm;font:${BAND_FONT};color:#000`);
        cells.forEach((t, k) => {
          if (!t) return;
          const s = document.createElement('span');
          s.setAttribute('style', `position:absolute;top:0;left:0;right:0;bottom:0;text-align:${BAND_TEXT_ALIGN[k]};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`);
          s.textContent = t;
          row.append(s);
        });
        paper.append(row);
      }
    }
  });
}

/** A4 dọc một cột: bản xem trước chia trang bằng cột, bản in dùng khung bảng có hàng đầu / cuối lặp lại mọi trang. */
export function toPrintFrame(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.exam-paper > .paper-cols').forEach((c) => {
    c.parentElement!.removeAttribute('style');
    const table = document.createElement('table');
    table.className = 'print-frame';
    table.innerHTML = '<thead aria-hidden="true"><tr><td></td></tr></thead><tfoot aria-hidden="true"><tr><td></td></tr></tfoot><tbody><tr><td></td></tr></tbody>';
    table.querySelector('tbody td')!.append(...Array.from(c.childNodes));
    c.replaceWith(table);
  });
}

/** Tờ đề trên bản xem trước: các trang giấy xếp dọc, số trang tính theo nội dung thật. */
export function ColumnPaper({ layout, wide, code, children }: { layout: PaperLayout; wide: boolean; code?: number | null; children: ReactNode }) {
  const g = paperGeometry(layout);
  const ref = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const { w, left, right, contentH } = g;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const mm = r.width / (w - left - right); // điểm ảnh trên 1 mm, đã tính mức thu phóng
      const gap = 2 * PAPER_MARGIN_Y + SHEET_GAP;
      if (mm > 0) setPages(Math.max(1, Math.round((r.height / mm + gap) / (contentH + gap))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, left, right, contentH]);
  return (
    <div data-pages={canPage() ? pages : undefined} data-code={code ?? undefined} className={cn('exam-paper', wide && 'paper-wide', layout.columnRule && !wide && g.cols > 1 && 'paper-rule')} style={{ minHeight: `${pages * g.h + (pages - 1) * SHEET_GAP}mm` }}>
      {Array.from({ length: pages }, (_, i) => {
        const bands = pageBands(layout, i + 1, pages, code);
        return (
        <Fragment key={i}>
        <div aria-hidden className="sheet-back shadow-paper" style={{ top: `${i * (g.h + SHEET_GAP)}mm`, ...watermarkBg(layout) }}>
          {layout.logoId && (
            <div className="exam-logo-preview flex h-full py-[14mm] pl-[18mm] pr-[14mm]" style={logoFlex(layout.logoPos)}>
              <LogoImg layout={layout} />
            </div>
          )}
          {bands && <BandRow cells={bands.header} layout={layout} top={BAND_EDGE} />}
          {bands && <BandRow cells={bands.footer} layout={layout} top={g.h - BAND_EDGE - BAND_H} />}
        </div>
        {/* Nhãn nằm ngoài tờ giấy, không in */}
        <span aria-hidden className="sheet-label text-center text-[11px] text-subtle" style={{ top: `${i * (g.h + SHEET_GAP) + g.h}mm` }}>
          Tờ xem trước {i + 1}/{pages}
        </span>
        </Fragment>
        );
      })}
      <div ref={ref} className="paper-cols">
        {children}
      </div>
    </div>
  );
}

/** Căn logo theo vị trí: hàng t/m/b → dọc, cột l/c/r → ngang. */
export function logoFlex(pos: LogoPos): CSSProperties {
  const map = {
    t: 'flex-start',
    m: 'center',
    b: 'flex-end',
    l: 'flex-start',
    c: 'center',
    r: 'flex-end',
  } as const;
  return {
    alignItems: map[pos[0] as 't' | 'm' | 'b'],
    justifyContent: map[pos[1] as 'l' | 'c' | 'r'],
  };
}

/** Bề rộng logo (mm): % cạnh ngắn của tờ giấy */
export const logoMm = (layout: PaperLayout) => {
  const g = paperGeometry(layout);
  return (layout.logoSize * Math.min(g.w, g.h)) / 100;
};

export function LogoImg({ layout }: { layout: PaperLayout }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={questionImageUrl(layout.logoId)}
      alt=""
      style={{
        width: `${logoMm(layout).toFixed(1)}mm`,
        maxWidth: '100%',
        maxHeight: '100%',
        objectFit: 'contain',
        height: 'auto',
        opacity: layout.logoOpacity / 100,
        display: 'block',
      }}
    />
  );
}

export function watermarkLines(text: string) {
  const lines = text.split('\n').map((l) => l.trim());
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  while (lines.length && !lines[0]) lines.shift();
  return lines.slice(0, 5);
}

/** Chữ chìm trên bản xem trước: ảnh SVG chữ chéo, lặp lại theo từng trang giấy. */
export function watermarkBg(layout: PaperLayout): CSSProperties | undefined {
  const lines = watermarkLines(layout.watermark);
  if (!lines.length) return undefined;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const px = Math.round(layout.watermarkSize * 1.333);
  const lh = px * 1.25;
  const g = paperGeometry(layout);
  const [W, H] = [Math.round((g.w * 96) / 25.4), Math.round((g.h * 96) / 25.4)];
  const [cx, cy] = [Math.floor(W / 2), Math.floor(H / 2)];
  // Các dòng xếp quanh tâm trang, rồi xoay cả khối theo góc đã chọn
  const tspans = lines.map((l, i) => `<tspan x="${cx}" y="${(cy + (i - (lines.length - 1) / 2) * lh).toFixed(1)}">${esc(l) || ' '}</tspan>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><text text-anchor="middle" dominant-baseline="middle" transform="rotate(${layout.watermarkAngle} ${cx} ${cy})" font-family="Times New Roman, serif" font-weight="bold" letter-spacing="3" font-size="${px}" fill="#000" fill-opacity="${layout.watermarkOpacity / 100}">${tspans}</text></svg>`;
  return {
    backgroundImage: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`,
    backgroundRepeat: 'repeat-y',
    backgroundSize: `${g.w}mm ${g.h}mm`,
    backgroundPosition: 'top center',
  };
}
