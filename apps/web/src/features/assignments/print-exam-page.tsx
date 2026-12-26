'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Check,
  ChevronDown,
  Columns3,
  FileDown,
  Hash,
  Heading,
  IdCard,
  Image as ImageIcon,
  ImagePlus,
  KeyRound,
  LayoutTemplate,
  PanelTop,
  ListChecks,
  Loader2,
  PencilLine,
  PenLine,
  Presentation,
  Printer,
  RotateCcw,
  Save,
  Stamp,
  StickyNote,
  Type,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ANSWER_SHEET_LABELS,
  ANSWER_SHEET_PLACES,
  PAPER_STYLE_LABELS,
  PAPER_STYLES,
  SHEET_STYLE_LABELS,
  SHEET_STYLES,
  applyPaperTemplate,
  buildWordMht,
  draftCount,
  noteBoxes,
  questionNumbers,
  MAX_CODES,
  BUBBLE_STYLE_LABELS,
  BUBBLE_STYLES,
  ESSAY_STYLE_LABELS,
  ESSAY_STYLES,
  LOGO_POS_LABELS,
  LOGO_POSITIONS,
  BAND_ALIGNS,
  BAND_EDGE,
  BAND_H,
  BAND_TEXT_MAX,
  clearQuestionStyles,
  EDIT_ALIGNS,
  LINE_SPACINGS,
  OPTION_COLS,
  QUESTION_FORMAT_DEFAULTS,
  QUESTION_FORMAT_STANDARD,
  type EditAlign,
  PAGE_BAND_DEFAULTS,
  PAGE_NUMBER_POSITIONS,
  PAGE_NUMBER_STYLES,
  pageBands,
  pageNumberText,
  PAPER_FORMATS,
  PAPER_TEMPLATES,
  paperGeometry,
  QUESTION_IMAGE_EXTENSIONS,
  QUESTION_IMAGE_MAX_MB,
  questionImageUrl,
  SCORE_STYLE_LABELS,
  SCORE_STYLES,
  WORD_PAGE,
  WORD_PAGES,
  wordFloatingImage,
  type AnswerSheetPlace,
  type BandAlign,
  type MhtImage,
  type PageNumberPos,
  type PageNumberStyle,
  type PaperFormat,
  type PaperLayout,
  type ScoreStyle,
} from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { api, saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { draftTime, readDraft, useLocalDraft } from '@/lib/local-draft';
import { useAssignment, useUpdateAssignment } from './api';
import { buildPdfInBrowser } from './client-pdf';
import { BulkFormatPanel, SelectedOutline } from './paper-bulk-format';
import { NotePosPanel, withNotePos } from './note-position';
import { PaperInlineEditor } from './paper-inline-edit';
import { ExamSheet } from './exam-sheet';
import { useUploadQuestionImage } from './question-image';
import { DrawBoard } from './draw-board';
import { placeSignature, SIGNATURE_CSS, SignatureDialog, SignaturePanel, stripSignatureUi, useSignatureDrag } from './signature';
import { BandRow, canPage, ColumnPaper, formatCss, LogoImg, logoFlex, logoMm, stampBands, toPrintFrame, watermarkBg, watermarkLines } from './paper-pages';
import { examPage } from './teach-pages';
import { errMsg } from './shared-ui';

const PRINT_CSS = `
.exam-watermark, .exam-logo { display: none; }
.print-frame { width: 100%; border-collapse: collapse; }
.print-frame > thead, .print-frame > tfoot { display: none; }
.print-frame > tbody > tr > td { padding: 0; }
@media print {
  /* Lề trang = 0 → trình duyệt không còn chỗ in ngày giờ, tiêu đề, đường dẫn ở đầu/chân trang */
  @page { size: A4 portrait; margin: 0; }
  html, body { background: #fff !important; }
  .exam-paper { width: auto !important; min-height: 0 !important; padding: 0 !important; margin: 0 !important; box-shadow: none !important; border: 0 !important; }
  .exam-paper + .exam-paper { break-before: page; page-break-before: always; }
  /* Lề giấy tự tạo: hàng đầu/cuối bảng lặp lại trên MỌI trang in, lề trái/phải bằng padding */
  .print-frame > thead { display: table-header-group; }
  .print-frame > tfoot { display: table-footer-group; }
  .print-frame > thead td { height: 14mm; padding: 0; }
  .print-frame > tfoot td { height: 14mm; padding: 0; }
  .print-frame > tbody > tr > td { padding: 0 14mm 0 18mm; }
  /* Chữ chìm: lớp cố định nằm dưới nội dung đề, lặp lại trên mọi trang in */
  .exam-paper { background: transparent !important; }
  /* Giữ position:absolute của globals.css (đặt đề lên đầu trang, không bị menu ẩn đẩy xuống) — chỉ thêm z-index */
  .print-area { z-index: 1; }
  .exam-watermark { display: flex; position: fixed; inset: 0; z-index: -1; align-items: center; justify-content: center; pointer-events: none; overflow: hidden; }
  .exam-watermark > span { white-space: pre; text-align: center; line-height: 1.25; font-family: "Times New Roman", serif; font-weight: bold; letter-spacing: 2pt; }
  /* Logo chìm: cùng cách với chữ chìm; bản xem trước dùng lớp riêng nên ẩn khi in */
  .exam-logo { display: flex !important; position: fixed; inset: 0; z-index: -1; padding: 14mm 14mm 14mm 18mm; pointer-events: none; }
  .exam-logo-preview { display: none !important; }
  .preview-zoom { zoom: 1 !important; }
}`;

/**
 * CSS của trang in riêng (khung ẩn): chỉ có tờ đề, không có menu/thanh tiêu đề của ứng dụng.
 * Lề trang = 0 nên trình duyệt không in ngày giờ, tiêu đề, đường dẫn; lề giấy do khung bảng tạo, lặp lại mọi trang.
 */
const FRAME_PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { position: relative; z-index: 1; }
.exam-logo-preview { display: none; }
.exam-paper { position: relative; width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; border: 0; background: none !important; }
.exam-paper + .exam-paper { break-before: page; page-break-before: always; }
.print-frame { width: 100%; border-collapse: collapse; }
.print-frame > thead { display: table-header-group; }
.print-frame > tfoot { display: table-footer-group; }
.print-frame > thead td, .print-frame > tfoot td { height: 14mm; padding: 0; }
.print-frame > tbody > tr > td { padding: 0 14mm 0 18mm; }
.exam-watermark, .exam-logo { display: flex; position: fixed; inset: 0; z-index: 0; pointer-events: none; overflow: hidden; }
.exam-watermark { align-items: center; justify-content: center; }
.exam-watermark > span { white-space: pre; text-align: center; line-height: 1.25; font-family: "Times New Roman", serif; font-weight: bold; letter-spacing: 2pt; }
.exam-logo { padding: 14mm 14mm 14mm 18mm; }
`;

/** Hình thu nhỏ của một khổ giấy: tờ giấy đúng tỉ lệ, mỗi cột vài dòng chữ. */
function FormatIcon({ f }: { f: PaperFormat }) {
  const k = 0.105;
  return (
    <span aria-hidden className="flex shrink-0 gap-[3px] rounded-[2px] border border-navy-300 bg-white p-[3px]" style={{ width: f.w * k, height: f.h * k }}>
      {Array.from({ length: f.cols }, (_, i) => (
        <span key={i} className="h-full flex-1 opacity-45" style={{ background: 'repeating-linear-gradient(to bottom, currentColor 0 1px, transparent 1px 4px)' }} />
      ))}
    </span>
  );
}

/** Trang chỉ chứa tờ đề — dùng chung cho In (khung ẩn) và Tải PDF (máy chủ dựng PDF từ đúng trang này). */
export function frameDocument(inner: string, title: string, layout: PaperLayout) {
  const safeTitle = title.replace(/[<>&]/g, '');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${FRAME_PRINT_CSS}${formatCss(layout, 'frame')}</style></head><body><div class="sheet">${inner}</div></body></html>`;
}

/** Máy chủ đã báo không tạo được PDF (không có Chrome) → các lần sau tạo thẳng trên trình duyệt. */
let serverPdfBroken = false;

const fileName = (title: string, ext: string) => `${title.replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'de-kiem-tra'}.${ext}`;

/** Ảnh trong suốt cỡ nguyên trang giấy (vẽ ở 2× cho nét) chứa chữ chìm + logo chìm, để đặt vào đầu trang Word. */
async function renderOverlay(layout: PaperLayout): Promise<Uint8Array | null> {
  const lines = watermarkLines(layout.watermark);
  if (!lines.length && !layout.logoId) return null;
  const S = 2;
  const PX_MM = 96 / 25.4;
  const g = paperGeometry(layout);
  const W = Math.round(g.w * PX_MM) * S;
  const H = Math.round(g.h * PX_MM) * S;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (layout.logoId) {
    const res = await fetch(questionImageUrl(layout.logoId));
    if (res.ok) {
      const bmp = await createImageBitmap(await res.blob());
      const pad = { t: 14 * PX_MM * S, r: 14 * PX_MM * S, b: 14 * PX_MM * S, l: 18 * PX_MM * S };
      const w = Math.min(logoMm(layout) * PX_MM * S, W - pad.l - pad.r, ((H - pad.t - pad.b) * bmp.width) / bmp.height);
      const h = (w * bmp.height) / bmp.width;
      const x = layout.logoPos[1] === 'l' ? pad.l : layout.logoPos[1] === 'r' ? W - pad.r - w : pad.l + (W - pad.l - pad.r - w) / 2;
      const y = layout.logoPos[0] === 't' ? pad.t : layout.logoPos[0] === 'b' ? H - pad.b - h : pad.t + (H - pad.t - pad.b - h) / 2;
      ctx.globalAlpha = layout.logoOpacity / 100;
      ctx.drawImage(bmp, x, y, w, h);
      ctx.globalAlpha = 1;
    }
  }
  if (lines.length) {
    const px = layout.watermarkSize * (96 / 72) * S;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate((layout.watermarkAngle * Math.PI) / 180);
    ctx.font = `bold ${px}px "Times New Roman", serif`;
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${3 * S}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(0,0,0,${layout.watermarkOpacity / 100})`;
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * px * 1.25));
    ctx.restore();
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

/** Tải ảnh câu hỏi về để nhúng hẳn vào file Word (mở ở máy khác, không mạng vẫn thấy ảnh). */
async function collectImages(root: HTMLElement): Promise<MhtImage[]> {
  const srcs = Array.from(new Set(Array.from(root.querySelectorAll('img')).map((i) => i.getAttribute('src') ?? ''))).filter(Boolean);
  const out = await Promise.all(
    srcs.map(async (src): Promise<MhtImage | null> => {
      try {
        const res = await fetch(src);
        if (!res.ok) return null;
        const blob = await res.blob();
        return { src, mime: blob.type || 'image/png', bytes: new Uint8Array(await blob.arrayBuffer()) };
      } catch {
        return null;
      }
    }),
  );
  return out.filter((x) => x !== null);
}

/**
 * Word bỏ qua `white-space: pre-wrap` → câu hỏi nhiều dòng (câu + phương án gõ chung một ô, đoạn dẫn, chú thích)
 * bị dồn lên một dòng. Đổi mỗi dấu xuống dòng thành thẻ <br>, dấu cách liền nhau thành dấu cách không ngắt.
 */
function keepLineBreaks(root: HTMLElement) {
  const doc = root.ownerDocument;
  root.querySelectorAll<HTMLElement>('[style*="pre-wrap"], [style*="pre-line"]').forEach((el) => {
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
    nodes.forEach((t) => {
      const raw = (t.nodeValue ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
      const fixed = raw.replace(/ {2,}/g, (m) => '  '.repeat(Math.ceil(m.length / 2)).slice(0, m.length));
      if (!fixed.includes('\n')) {
        if (fixed !== t.nodeValue) t.nodeValue = fixed;
        return;
      }
      const frag = doc.createDocumentFragment();
      fixed.split('\n').forEach((line, i) => {
        if (i > 0) frag.appendChild(doc.createElement('br'));
        if (line) frag.appendChild(doc.createTextNode(line));
      });
      t.replaceWith(frag);
    });
    el.style.removeProperty('white-space');
  });
}

/**
 * Word không hiểu khối nổi của HTML → vẽ mỗi chữ ký kèm tên thành một ảnh, đặt nổi bằng hình VML neo vào một đoạn văn
 * ngay tại mốc. Trả về các ảnh cần nhúng.
 */
async function signaturesToWord(root: HTMLElement, layout: PaperLayout): Promise<MhtImage[]> {
  const out = new Map<string, MhtImage & { left: number; w: number; h: number }>();
  for (const s of layout.signatures ?? []) {
    const res = await fetch(questionImageUrl(s.fileId));
    if (!res.ok) continue;
    const bmp = await createImageBitmap(await res.blob());
    const K = 10; // điểm ảnh trên mm
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d')!;
    const font = `bold ${(12 / 72) * 25.4 * K}px "Times New Roman", serif`;
    ctx.font = font;
    const w = Math.max(s.w, s.name ? ctx.measureText(s.name).width / K + 1 : 0);
    const h = s.w * s.ratio + (s.name ? 7 : 0);
    cv.width = Math.ceil(w * K);
    cv.height = Math.ceil(h * K);
    ctx.drawImage(bmp, ((w - s.w) / 2) * K, 0, s.w * K, s.w * s.ratio * K);
    if (s.name) {
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.fillText(s.name, cv.width / 2, (s.w * s.ratio + 5) * K);
    }
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
    if (blob) out.set(s.id, { src: `chu-ky:${s.id}`, mime: 'image/png', bytes: new Uint8Array(await blob.arrayBuffer()), left: (w - s.w) / 2, w, h });
  }
  let n = 0;
  const doc = root.ownerDocument;
  root.querySelectorAll<HTMLElement>('[data-sig-at]').forEach((mark) => {
    const p = doc.createElement('p');
    p.setAttribute('style', 'margin:0;font-size:1pt;line-height:1pt');
    mark.querySelectorAll<HTMLElement>('[data-sig]').forEach((el) => {
      const img = out.get(el.dataset.sig ?? '');
      if (img) p.append(doc.createComment(wordFloatingImage({ n: ++n, src: img.src, x: parseFloat(el.style.left) - img.left, y: parseFloat(el.style.top), w: img.w, h: img.h })));
    });
    if (!p.childNodes.length) return mark.remove();
    p.append(' ');
    mark.replaceWith(p);
  });
  return [...out.values()].map(({ src, mime, bytes }) => ({ src, mime, bytes }));
}

/** Dựng file Word (.doc MHTML) từ bản sao tờ đề đang xem trước. */
export async function buildExamWord(clone: HTMLElement, layout: PaperLayout, title: string): Promise<string> {
  // Chữ chìm và logo không đi theo HTML vào Word được → vẽ thành một ảnh phủ trang, đặt ở đầu trang Word
  clone.querySelectorAll('.exam-watermark, .exam-logo').forEach((w) => w.remove());
  // Nền trắng của tờ đề: Word biến thành "tô nền trắng" cho TỪNG đoạn văn → che mất chữ chìm/logo ở đầu trang
  // (chỉ còn thấy trong các khung bảng). Giấy vốn trắng nên bỏ hẳn nền trắng đi.
  const WHITE = /^(#fff|#ffffff|white|rgb\(255,\s*255,\s*255\))$/i;
  [clone, ...Array.from(clone.querySelectorAll<HTMLElement>('[style*="background"]'))].forEach((el) => {
    if (WHITE.test(el.style.backgroundColor.trim()) || WHITE.test(el.style.background.trim())) {
      el.style.removeProperty('background');
      el.style.removeProperty('background-color');
    }
  });
  const signs = await signaturesToWord(clone, layout);
  clone.querySelectorAll('.page-band').forEach((b) => b.remove());
  const withBands = !!pageBands(layout, 1, 1);
  const codes = Array.from(clone.querySelectorAll<HTMLElement>('.exam-paper'), (p) => Number(p.dataset.code) || null);
  // Khung lề in (bảng thead/tfoot) chỉ dùng cho trình duyệt — Word có lề trang riêng
  clone.querySelectorAll<HTMLElement>('table.print-frame').forEach((t) => {
    const cell = t.querySelector(':scope > tbody > tr > td');
    t.replaceWith(...Array.from(cell?.childNodes ?? []));
  });
  // Khổ nhiều cột: Word tự chia cột theo section, bỏ lớp chia cột của trình duyệt
  clone.querySelectorAll<HTMLElement>('.paper-cols').forEach((c) => c.replaceWith(...Array.from(c.childNodes)));
  // Bỏ khung "tờ giấy" của bản xem trước, giữ ngắt trang giữa các mã đề
  clone.querySelectorAll<HTMLElement>('.exam-paper').forEach((p, i) => {
    p.removeAttribute('class');
    p.setAttribute('style', i > 0 && !withBands ? 'page-break-before:always' : '');
    // Mỗi tờ thành một section của Word: ngắt section đã sang trang mới, bỏ ngắt trang ở khối đầu tiên
    if (withBands) {
      p.setAttribute('data-word-section', '');
      for (let el = p.firstElementChild as HTMLElement | null; el; el = el.firstElementChild as HTMLElement | null) {
        el.style.removeProperty('page-break-before');
        el.style.removeProperty('break-before');
      }
    }
  });
  // Word chép "page-break-before" của một khối div xuống TỪNG đoạn văn bên trong → mỗi đoạn một trang.
  // Thay bằng dấu ngắt trang thật của Word đặt ngay trước khối (chỉ một lần, bỏ trùng khi khối lồng nhau).
  clone.querySelectorAll<HTMLElement>('div[style*="page-break-before"], div[style*="break-before"]').forEach((el) => {
    el.setAttribute('data-word-break', '');
    el.style.removeProperty('page-break-before');
    el.style.removeProperty('break-before');
  });
  const firstBlock = (el: Element): Element => (el.parentElement && el.parentElement !== clone && el.parentElement.firstElementChild === el ? firstBlock(el.parentElement) : el);
  const breakBefore = new Set<Element>();
  clone.querySelectorAll('[data-word-break]').forEach((el) => breakBefore.add(firstBlock(el)));
  breakBefore.forEach((el) => {
    // Word chỉ nhận ngắt trang gắn với một đoạn văn (thẻ <br> đứng trước bảng bị bỏ qua) → đoạn trống cỡ 1pt
    const p = clone.ownerDocument.createElement('p');
    p.setAttribute('style', 'page-break-before:always;margin:0;font-size:1pt;line-height:1pt');
    p.innerHTML = '&nbsp;';
    el.before(p);
  });
  clone.querySelectorAll('[data-word-break]').forEach((el) => el.removeAttribute('data-word-break'));
  keepLineBreaks(clone);
  // Phông, cỡ chữ nằm ở khối bao ngoài các tờ → chép vào từng section
  const sections = withBands
    ? Array.from(clone.querySelectorAll<HTMLElement>('[data-word-section]'), (p, i) => {
        const outer = p.parentElement?.getAttribute('style') ?? '';
        const b = pageBands(layout, WORD_PAGE, WORD_PAGES, codes[i])!;
        return { html: `<div style="${outer.replace(/"/g, '&quot;')}">${p.innerHTML}</div>`, header: b.header, footer: b.footer };
      })
    : undefined;
  const [images, overlay] = await Promise.all([collectImages(clone), renderOverlay(layout).catch(() => null)]);
  return buildWordMht({ page: { ...paperGeometry(layout), rule: layout.columnRule }, title, bodyHtml: clone.innerHTML, sections, lineHeight: layout.lineSpacing || undefined, images: [...images, ...signs], overlay: overlay ? { bytes: overlay } : null });
}

/** In trong một khung ẩn chỉ chứa tờ đề, đợi ảnh (logo, ảnh câu hỏi) tải xong rồi mới mở hộp thoại in. */
async function printInFrame(inner: string, title: string, layout: PaperLayout) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  Object.assign(frame.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '0',
    height: '0',
    border: '0',
  });
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return window.print();
  }
  doc.open();
  doc.write(frameDocument(inner, title, layout));
  doc.close();
  await Promise.all(
    Array.from(doc.images).map((img) =>
      img.complete
        ? null
        : new Promise((r) => {
            img.onload = img.onerror = r;
          }),
    ),
  );
  await doc.fonts?.ready;
  // Tên file gợi ý khi "Lưu dưới dạng PDF" lấy theo tiêu đề trang
  const oldTitle = document.title;
  document.title = title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || oldTitle;
  win.focus();
  win.print();
  document.title = oldTitle;
  // Chrome/Edge chờ hộp thoại in đóng rồi mới chạy tiếp; trình duyệt khác thì đợi thêm cho chắc
  setTimeout(() => frame.remove(), 60_000);
  win.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
}

/** Logo chìm: tải ảnh, chọn vị trí trên lưới 3×3, chỉnh cỡ và độ mờ. */
function LogoField({ layout, set }: { layout: PaperLayout; set: <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadQuestionImage();
  const pick = async (f: File) => {
    if (!f.type.startsWith('image/')) return toast.error('Chỉ nhận ảnh PNG, JPG, GIF, WEBP');
    if (f.size > QUESTION_IMAGE_MAX_MB * 1024 * 1024) return toast.error(`Ảnh quá lớn (tối đa ${QUESTION_IMAGE_MAX_MB} MB)`);
    try {
      const r = await upload.mutateAsync(f);
      set('logoId', r.id);
      toast.success('Đã thêm logo chìm — bấm Lưu bố cục để giữ');
    } catch (e) {
      toast.error(errMsg(e, 'Không tải được logo'));
    }
  };
  return (
    <div className="space-y-3">
      <input
        ref={input}
        type="file"
        hidden
        accept={QUESTION_IMAGE_EXTENSIONS.join(',')}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void pick(f);
        }}
      />
      {!layout.logoId ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={upload.isPending}
          className="inline-flex items-center gap-1.5 rounded-sm border border-dashed border-ivory-300 px-3 py-2 text-[13px] text-muted hover:border-navy-300 hover:text-navy-700"
        >
          {upload.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />}
          {upload.isPending ? 'Đang tải logo…' : 'Tải logo trường / tổ lên'}
        </button>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={questionImageUrl(layout.logoId)} alt="Logo chìm" className="h-14 w-auto max-w-[120px] rounded-xs border border-ivory-200 bg-white object-contain p-1" />
            <div className="flex flex-wrap gap-2 text-[12.5px]">
              <button type="button" onClick={() => input.current?.click()} disabled={upload.isPending} className="rounded-xs border border-ivory-300 bg-white px-2 py-1 hover:bg-ivory-100">
                {upload.isPending ? 'Đang tải…' : 'Đổi logo'}
              </button>
              <button type="button" onClick={() => set('logoId', '')} className="rounded-xs border border-ivory-300 bg-white px-2 py-1 text-critical hover:bg-ivory-100">
                Bỏ logo
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div>
              <p className="mb-1 text-[12.5px] text-muted">Vị trí trên trang</p>
              {/* Lưới 3×3 mô phỏng tờ giấy: bấm ô nào, logo nằm ở đó */}
              <div role="radiogroup" aria-label="Vị trí logo" className="grid w-[84px] grid-cols-3 gap-1 rounded-xs border border-ivory-300 bg-ivory-50 p-1" style={{ aspectRatio: '210 / 297' }}>
                {LOGO_POSITIONS.map((p) => {
                  const on = layout.logoPos === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={LOGO_POS_LABELS[p]}
                      title={LOGO_POS_LABELS[p]}
                      onClick={() => set('logoPos', p)}
                      className={cn('grid place-items-center rounded-[3px] border', on ? 'border-navy-700 bg-navy-700' : 'border-ivory-300 bg-white hover:border-navy-300')}
                    >
                      <span className={cn('size-1.5 rounded-full', on ? 'bg-white' : 'bg-ivory-300')} />
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 max-w-[120px] text-[11.5px] text-subtle">{LOGO_POS_LABELS[layout.logoPos]}</p>
            </div>
            <div className="min-w-[160px] flex-1 space-y-3">
              <label className="block text-[12.5px] text-muted">
                Cỡ logo: <b className="tabular text-ink">{layout.logoSize}%</b> khổ giấy
                <input type="range" min={10} max={90} step={5} value={layout.logoSize} onChange={(e) => set('logoSize', Number(e.target.value))} className="mt-1 block w-full accent-navy-700" />
              </label>
              <label className="block text-[12.5px] text-muted">
                Độ đậm: <b className="tabular text-ink">{layout.logoOpacity}%</b> <span className="text-subtle">(8–15% là vừa)</span>
                <input type="range" min={3} max={60} value={layout.logoOpacity} onChange={(e) => set('logoOpacity', Number(e.target.value))} className="mt-1 block w-full accent-navy-700" />
              </label>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const BAND_ALIGN_LABELS: Record<BandAlign, string> = { left: 'Trái', center: 'Giữa', right: 'Phải' };
const PAGE_NUMBER_POS_LABELS: Record<PageNumberPos, string> = { tl: 'Đầu trang, trái', tc: 'Đầu trang, giữa', tr: 'Đầu trang, phải', bl: 'Chân trang, trái', bc: 'Chân trang, giữa', br: 'Chân trang, phải' };

/** Khung chọn số trang, chữ đầu trang, chữ chân trang. */
function BandsFields({ layout, set, code }: { layout: PaperLayout; set: <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => void; code: number | null }) {
  const quick = [
    ['Tên trường', layout.school],
    ['Tên đề', [layout.examName, layout.subject && `Môn ${layout.subject}`, layout.gradeLabel].filter(Boolean).join(' – ')],
    ['Năm học', layout.schoolYear && `Năm học ${layout.schoolYear}`],
  ].filter(([, v]) => v);
  const styles = PAGE_NUMBER_STYLES.filter((s) => s !== 'code' || code || layout.pageNumber === 'code');
  return (
    <>
      <OptGroup label="Số trang">
        {styles.map((s: PageNumberStyle) => (
          <Chip key={s} radio on={layout.pageNumber === s} onClick={() => set('pageNumber', s)}>
            {s === 'none' ? 'Không có số trang' : s === 'plain' ? 'Chỉ số: 1' : pageNumberText(s, 1, 4, code)}
          </Chip>
        ))}
      </OptGroup>
      {layout.pageNumber !== 'none' && (
        <>
          <Field label="Vị trí số trang">
            {(p) => (
              <Select {...p} value={layout.pageNumberPos} onChange={(e) => set('pageNumberPos', e.target.value as PageNumberPos)}>
                {PAGE_NUMBER_POSITIONS.map((k) => (
                  <option key={k} value={k}>
                    {PAGE_NUMBER_POS_LABELS[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <p className="text-[12.5px] leading-snug text-muted">Mỗi mã đề, phiếu trả lời và trang đáp án đánh số lại từ 1.</p>
        </>
      )}
      {(
        [
          ['headerText', 'headerAlign', 'Đầu trang (header)'],
          ['footerText', 'footerAlign', 'Chân trang (footer)'],
        ] as const
      ).map(([text, align, label]) => (
        <div key={text} className="space-y-2 border-t border-ivory-200 pt-3">
          <Field label={label} hint="In ở mọi trang, để trống là không in">
            {(p) => <Input {...p} maxLength={BAND_TEXT_MAX} value={layout[text]} onChange={(e) => set(text, e.target.value)} />}
          </Field>
          {quick.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
              <span className="text-subtle">Điền nhanh:</span>
              {quick.map(([name, v]) => (
                <button key={name} type="button" onClick={() => set(text, v.slice(0, BAND_TEXT_MAX))} className="font-medium text-sky-700 underline-offset-2 hover:underline">
                  {name}
                </button>
              ))}
            </div>
          )}
          {layout[text].trim() && (
            <OptGroup label="Vị trí chữ">
              {BAND_ALIGNS.map((k) => (
                <Chip key={k} radio on={layout[align] === k} onClick={() => set(align, k)}>
                  {BAND_ALIGN_LABELS[k]}
                </Chip>
              ))}
            </OptGroup>
          )}
        </div>
      ))}
    </>
  );
}

const ALIGNS: Record<EditAlign, { name: string; icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }> }> = {
  justify: { name: 'Đều hai bên', icon: AlignJustify },
  left: { name: 'Trái', icon: AlignLeft },
  center: { name: 'Giữa', icon: AlignCenter },
  right: { name: 'Phải', icon: AlignRight },
};
const ALIGN_ORDER = (['justify', 'left', 'center', 'right'] as const).filter((a) => EDIT_ALIGNS.includes(a));

function AlignPicker({ label, value, onChange }: { label: string; value: EditAlign; onChange: (v: EditAlign) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-[12.5px] font-medium text-muted">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-4 overflow-hidden rounded-sm border border-ivory-300">
        {ALIGN_ORDER.map((a) => {
          const { name, icon: Icon } = ALIGNS[a];
          const on = value === a;
          return (
            <button key={a} type="button" role="radio" aria-checked={on} onClick={() => onChange(a)} className={cn('flex flex-col items-center gap-1 border-l border-ivory-300 px-1 py-2 text-[11.5px] first:border-l-0', on ? 'bg-navy-700 font-medium text-white' : 'bg-white text-ink hover:bg-ivory-50')}>
              <Icon aria-hidden className="size-4" />
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Định dạng chung cho mọi câu trong đề. Định dạng riêng của từng câu vẫn đè lên, có nút bỏ để cả đề đều nhau. */
function QuestionFormatFields({ layout, patch }: { layout: PaperLayout; patch: (p: Partial<PaperLayout>) => void }) {
  const own = Object.entries(layout.styles).filter(([k, s]) => k.startsWith('Q:') && s.align).length;
  const standardize = () => {
    const before = { ...Object.fromEntries(Object.keys(QUESTION_FORMAT_DEFAULTS).map((k) => [k, layout[k as keyof PaperLayout]])), styles: layout.styles } as Partial<PaperLayout>;
    patch({ ...QUESTION_FORMAT_STANDARD, styles: clearQuestionStyles(layout.styles, ['align', 'font', 'size']) });
    toast.success('Đã chuẩn hoá cả đề', { description: 'Mọi câu cùng phông, cỡ chữ và căn lề. Màu chữ, tô nền, viền khung giữ nguyên.', duration: 8000, action: { label: 'Hoàn tác', onClick: () => patch(before) } });
  };
  return (
    <>
      <Button size="sm" variant="secondary" className="w-full" onClick={standardize}>
        <AlignJustify aria-hidden className="size-4" /> Chuẩn hoá cả đề
      </Button>
      <p className="text-[12.5px] leading-snug text-muted">Lời câu căn đều hai bên, phương án thụt đều, mọi câu cùng phông và cỡ chữ.</p>
      <AlignPicker label="Căn lề câu hỏi" value={layout.questionAlign} onChange={(v) => patch({ questionAlign: v })} />
      <AlignPicker label="Căn lề phương án A, B, C, D" value={layout.optionAlign} onChange={(v) => patch({ optionAlign: v })} />
      {own > 0 && (
        <p className="text-[12.5px] leading-snug text-warning">
          Có {own} chỗ đã căn lề riêng nên không theo lựa chọn chung.{' '}
          <button type="button" onClick={() => patch({ styles: clearQuestionStyles(layout.styles, ['align']) })} className="font-medium text-sky-700 underline-offset-2 hover:underline">
            Cho theo cả đề
          </button>
        </p>
      )}
      <OptGroup label="Giãn dòng">
        {LINE_SPACINGS.map((n) => (
          <Chip key={n} radio on={layout.lineSpacing === n} onClick={() => patch({ lineSpacing: n })}>
            {n ? String(n).replace('.', ',') : 'Mặc định'}
          </Chip>
        ))}
      </OptGroup>
      <OptGroup label="Số phương án trên một hàng">
        {OPTION_COLS.map((n) => (
          <Chip key={n} radio on={layout.optionCols === n} onClick={() => patch({ optionCols: n })} title={n ? undefined : 'Phương án ngắn xếp 4 trên một hàng, dài thì 2 hoặc 1'}>
            {n || 'Tự xếp'}
          </Chip>
        ))}
      </OptGroup>
      <label className="block text-[12.5px] text-muted">
        Khoảng cách giữa các câu: <b className="tabular text-ink">{layout.questionGap} pt</b>
        <input type="range" min={0} max={24} value={layout.questionGap} onChange={(e) => patch({ questionGap: Number(e.target.value) })} className="mt-1 block w-full accent-navy-700" />
      </label>
      <label className="block text-[12.5px] text-muted">
        Phương án thụt vào: <b className="tabular text-ink">{layout.optionIndent} pt</b>
        <input type="range" min={0} max={36} step={2} value={layout.optionIndent} onChange={(e) => patch({ optionIndent: Number(e.target.value) })} className="mt-1 block w-full accent-navy-700" />
      </label>
    </>
  );
}

const ESSAY_LINE_CHOICES = [5, 10, 15, 20, 30];
const SCORE_STYLE_SHORT: Record<ScoreStyle, string> = {
  none: 'Không có',
  score: 'Chỉ ô điểm',
  scoreComment: 'Điểm + lời phê',
  scoreWords: 'Số + chữ + chữ ký',
};
const ANSWER_SHEET_SHORT: Record<AnswerSheetPlace, string> = {
  none: 'Làm trên đề',
  top: 'Khung ở đầu đề',
  separate: 'Phiếu tờ riêng',
};

function OptGroup({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-[12.5px] font-medium text-muted">
        {label} {hint && <span className="font-normal text-subtle">({hint})</span>}
      </p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** Nút chọn dạng "viên": radio = chọn một trong nhóm, không radio = bật/tắt. */
function Chip({ on, onClick, radio, title, children }: { on: boolean; onClick: () => void; radio?: boolean; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role={radio ? 'radio' : 'checkbox'}
      aria-checked={on}
      title={title ?? (typeof children === 'string' ? children : undefined)}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-left text-[13px] transition',
        on ? 'border-navy-700 bg-navy-700 font-medium text-white shadow-sm' : 'border-ivory-300 bg-ivory-50 text-ink hover:border-navy-300 hover:bg-white',
      )}
    >
      {on ? <Check aria-hidden className="size-3.5 shrink-0" /> : <span aria-hidden className={cn('size-3.5 shrink-0 border border-ivory-300 bg-white', radio ? 'rounded-full' : 'rounded-[3px]')} />}
      {/* Chữ dài quá bề ngang → hiện "…", rê chuột xem đủ */}
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}

/**
 * Một khung công cụ gập/mở: dòng tiêu đề (biểu tượng + tên + tóm tắt lựa chọn hiện tại),
 * bấm vào thì xổ xuống các nút chỉnh phần đó.
 */
function Panel({
  id,
  open,
  onToggle,
  icon: Icon,
  title,
  summary,
  tone,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: (id: string) => void;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  title: string;
  summary: string;
  tone?: 'sun';
  children: ReactNode;
}) {
  const bodyId = `print-panel-${id}`;
  return (
    <section
      className={cn(
        'overflow-hidden rounded-sm border transition-shadow',
        tone === 'sun' ? 'border-sun-500/40 bg-sun-100' : 'bg-white',
        open ? (tone === 'sun' ? 'shadow-sm' : 'border-navy-300 shadow-sm') : tone === 'sun' ? '' : 'border-ivory-300',
      )}
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onToggle(id)}
          title={`${title}: ${summary}`}
          className={cn('flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors', tone === 'sun' ? 'hover:bg-sun-500/10' : 'hover:bg-ivory-50')}
        >
          <span className={cn('grid size-8 shrink-0 place-items-center rounded-xs', open ? 'bg-navy-700 text-white' : tone === 'sun' ? 'bg-white/70 text-navy-800' : 'bg-ivory-100 text-navy-700')}>
            <Icon aria-hidden className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-ink">{title}</span>
            <span className="block truncate text-[12px] text-muted">{summary}</span>
          </span>
          <ChevronDown aria-hidden className={cn('size-4 shrink-0 text-subtle transition-transform duration-200', open && 'rotate-180')} />
        </button>
      </h3>
      {open && (
        <div id={bodyId} className={cn('space-y-3 border-t px-3.5 pb-4 pt-3', tone === 'sun' ? 'border-sun-500/30' : 'border-ivory-200')}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Chế độ sửa trực tiếp: viền xanh nhạt ở chỗ đang rê chuột (chỉ phần tử trong cùng), con trỏ gõ chữ */
const INLINE_EDIT_CSS = `
.inline-edit [data-edit]{cursor:text;border-radius:2px;transition:background-color .12s,box-shadow .12s}
.inline-edit [data-edit^="Q:"]:not([data-edit*=":prompt"]):not([data-edit*=":opt"]):not([data-edit*=":stmt"]):not([data-edit*=":intro"]):not([data-edit*=":note"]):not([data-edit*=":text"]){cursor:pointer}
.inline-edit [data-edit]:hover:not(:has([data-edit]:hover)){background-color:rgba(47,116,181,.09);box-shadow:0 0 0 1.5px rgba(47,116,181,.55)}
@media print{.inline-edit [data-edit]{box-shadow:none!important;background-color:transparent!important}}
`;

export function PrintExamPage({ id, onlyCode }: { id: string; onlyCode?: number }) {
  const q = useAssignment(id);
  const update = useUpdateAssignment(id);
  const [layout, setLayout] = useState<PaperLayout | null>(null);
  const [dirty, setDirty] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  // Bản xem trước tự co cho vừa khung theo bề rộng khổ giấy (A4 dọc 210mm ≈ 794px), hoặc xem đúng 100%
  const [previewEl, setPreviewEl] = useState<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(1);
  const [actualSize, setActualSize] = useState(false);
  const [busy, setBusy] = useState<null | 'pdf' | 'word'>(null);
  const [editMode, setEditMode] = useState(true);
  // Định dạng nhiều câu: khung nổi, các câu đang chọn, chế độ bấm câu trên trang để chọn
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSel, setBulkSel] = useState<Set<string>>(() => new Set());
  const [picking, setPicking] = useState(false);
  // Đổi vị trí khung chú thích (trên / dưới câu) cho nhiều câu ngay trên trang xem thử
  const [notesOpen, setNotesOpen] = useState(false);
  // Chữ ký: hộp thoại ký, chữ ký đang chọn trên trang
  const [signing, setSigning] = useState(false);
  const [signSel, setSignSel] = useState('');
  const [board, setBoard] = useState(false);
  // Khung công cụ đang mở (mỗi lúc một khung cho gọn); bấm lại tiêu đề để gập
  const [panel, setPanel] = useState<string | null>('template');
  const togglePanel = (p: string) => setPanel((cur) => (cur === p ? null : p));
  const paperPx = (paperGeometry(layout ?? {}).w * 96) / 25.4;
  useEffect(() => {
    if (!previewEl) return;
    const measure = () => setFit(Math.min(1, Math.max(paperPx > 800 ? 0.2 : 0.35, (previewEl.clientWidth - 34) / paperPx)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(previewEl);
    return () => ro.disconnect();
  }, [previewEl, paperPx]);
  const zoom = actualSize ? 1 : fit;
  const putSigns = (signatures: PaperLayout['signatures']) => {
    setLayout((l) => l && { ...l, signatures });
    setDirty(true);
  };
  useSignatureDrag({
    enabled: !!layout?.signatures?.length,
    containerRef: sheetRef,
    signatures: layout?.signatures ?? [],
    colW: paperGeometry(layout ?? {}).colW,
    onChange: putSigns,
    onSelect: (sid) => {
      setSignSel(sid);
      if (sid) setPanel('sign');
    },
  });

  useEffect(() => {
    if (!q.data || layout) return;
    // API bản cũ (chưa deploy xong) trả bố cục thiếu `styles` → coi như chưa có định dạng riêng
    const l = { ...PAGE_BAND_DEFAULTS, ...QUESTION_FORMAT_DEFAULTS, ...q.data.paperLayout, styles: q.data.paperLayout.styles ?? {}, noteRuns: q.data.paperLayout.noteRuns ?? {} };
    // Bố cục đang chỉnh dở chưa lưu (lỡ tải lại trang / mất mạng) → khôi phục
    const d = readDraft<PaperLayout>(`exam-layout:${id}`);
    const restore = d && d.data && typeof d.data === 'object' && JSON.stringify(d.data) !== JSON.stringify(l);
    const base = restore ? { ...l, ...d.data } : l;
    // Mở từ thẻ "Mã đề" → "In mã này": chỉ chọn mã đó (chưa lưu, thầy cô vẫn đổi được)
    setLayout(onlyCode && base.codes.some((c) => c.code === onlyCode) ? { ...base, printCodes: [onlyCode] } : base);
    if (restore) {
      setDirty(true);
      toast.info(`Đã khôi phục bố cục đang chỉnh dở chưa lưu (lưu tạm lúc ${draftTime(d.at)})`, {
        description: 'Bấm “Lưu bố cục” để lưu lên máy chủ.',
        duration: 10000,
        action: {
          label: 'Bỏ bản nháp',
          onClick: () => {
            setLayout(l);
            setDirty(false);
          },
        },
      });
    }
  }, [q.data, layout, onlyCode, id]);
  // Bố cục chưa lưu được giữ tạm trên máy; lưu xong thì xoá
  useLocalDraft(layout ? `exam-layout:${id}` : undefined, q.data?.updatedAt ?? '', layout, dirty);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !layout) return <ListSkeleton rows={8} />;
  const a = q.data;
  const geo = paperGeometry(layout);
  const set = <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => {
    setLayout({ ...layout, [k]: v });
    setDirty(true);
  };
  /** Đổi một tuỳ chọn trình bày → không còn đúng mẫu đã chọn, chuyển sang "tự chỉnh". */
  const setOpt = <K extends keyof PaperLayout>(k: K, v: PaperLayout[K]) => {
    setLayout({ ...layout, [k]: v, template: 'custom' });
    setDirty(true);
  };

  // Tóm tắt lựa chọn hiện tại, hiện dưới tên từng khung khi khung đang gập
  const codesSummary = layout.codes.length
    ? `${layout.codes.length} mã đã lưu · in ${layout.printCodes.length ? layout.printCodes.join(', ') : 'tất cả'}`
    : layout.versions === 1 && !layout.showCode
      ? 'Không in mã đề'
      : `${layout.versions} mã · từ ${layout.firstCode}`;
  const studentSummary = [
    [layout.infoName && 'Họ tên', layout.infoClass && 'Lớp', layout.infoSbd && 'SBD', layout.infoRoom && 'Phòng thi', layout.showProctors && 'Giám thị'].filter(Boolean).join(', ') || 'Không in thông tin',
    SCORE_STYLE_SHORT[layout.scoreStyle],
  ].join(' · ');
  const bandsSummary =
    [
      layout.pageNumber === 'none' ? 'Không có số trang' : 'Có số trang',
      layout.headerText.trim() && 'có đầu trang',
      layout.footerText.trim() && 'có chân trang',
    ]
      .filter(Boolean)
      .join(' · ');
  const firstCode = layout.codes.length ? (layout.printCodes[0] ?? layout.codes[0].code) : layout.versions > 1 || layout.showCode ? layout.firstCode : null;
  const spaceSummary = [
    `Tự luận: ${layout.essayStyle === 'lines' ? 'dòng kẻ' : layout.essayStyle === 'box' ? 'khung' : 'giấy riêng'}`,
    `Trả lời ngắn: ${layout.answerLinesShort ? `${layout.shortLines} dòng` : 'không kẻ'}`,
  ].join(' · ');

  /** Lưu danh sách câu (sửa trên trang, đổi vị trí khung chú thích) vào đề. */
  const saveQuestions = async (questions: typeof a.questions) => {
    try {
      await update.mutateAsync({ questions });
      toast.success('Đã lưu vào đề', { description: 'Tờ đề, đáp án và thẻ “Đề kiểm tra” đều đã cập nhật.' });
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được câu hỏi'));
      return false;
    }
  };
  const hasNotes = a.questions.some((x) => noteBoxes(x.note).length > 0);
  const nums = questionNumbers(a.questions, layout.restartNumbering, layout.startNumber);

  const save = async (silent = false) => {
    try {
      await update.mutateAsync({ paperLayout: layout });
      setDirty(false);
      if (!silent) toast.success('Đã lưu bố cục đề — lần sau mở lại vẫn giữ nguyên');
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được bố cục'));
      return false;
    }
  };

  /** Bản sao tờ đề để in / xuất: bỏ logo xem trước, đường ảnh đầy đủ. */
  const printableClone = () => {
    const el = sheetRef.current;
    if (!el) return null;
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.exam-logo-preview, .sheet-back, .sheet-label').forEach((n) => n.remove());
    stripSignatureUi(clone);
    stampBands(clone, layout);
    if (geo.cols === 1) toPrintFrame(clone);
    // Bỏ dấu "sửa trực tiếp" của bản xem trước
    clone.querySelectorAll('[data-edit]').forEach((n) => {
      n.removeAttribute('data-edit');
      n.removeAttribute('data-text');
    });
    clone.querySelectorAll('img').forEach((img) => img.setAttribute('src', new URL(img.getAttribute('src') ?? '', window.location.origin).href));
    return clone;
  };

  const doPrint = async () => {
    if (dirty) await save(true);
    const clone = printableClone();
    if (!clone) return window.print();
    await printInFrame(clone.innerHTML, a.title, layout);
  };

  const doPdf = async () => {
    if (dirty) await save(true);
    const clone = printableClone();
    if (!clone) return;
    setBusy('pdf');
    const html = frameDocument(clone.innerHTML, a.title, layout);
    try {
      // 1) Máy chủ dựng PDF (chữ sắc nét, chọn/chép được) — nếu máy chủ không có Chrome thì lần sau bỏ qua luôn
      if (!serverPdfBroken) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 25_000);
        try {
          const blob = await api<Blob>('/exports/pdf', { method: 'POST', body: { html, title: a.title }, blob: true, signal: ctl.signal });
          saveBlob(blob, fileName(a.title, 'pdf'));
          toast.success('Đã tải file PDF');
          return;
        } catch {
          serverPdfBroken = true;
        } finally {
          clearTimeout(timer);
        }
      }
      // 2) Trình duyệt của thầy cô tự tạo PDF (gói hosting miễn phí không có Chrome)
      const tid = toast.loading('Đang tạo file PDF…');
      try {
        const overlay = await renderOverlay(layout).catch(() => null);
        const blob = await buildPdfInBrowser(html, overlay, (done, total) => toast.loading(`Đang tạo file PDF… trang ${done}/${total}`, { id: tid }), geo, (paper, page, total) => pageBands(layout, page, total, Number(paper.dataset.code) || null));
        saveBlob(blob, fileName(a.title, 'pdf'));
        toast.success('Đã tải file PDF', { id: tid });
        return;
      } catch (e) {
        toast.dismiss(tid);
        console.error('Tạo PDF trên trình duyệt lỗi', e);
      }
      throw new Error('pdf');
    } catch {
      // 3) Cả hai cách đều lỗi → mở hộp thoại in, chọn "Lưu dưới dạng PDF"
      setBusy(null);
      toast.info('Chọn máy in “Lưu dưới dạng PDF” (Save as PDF) rồi bấm Lưu', {
        description: 'Máy chủ chưa tạo được PDF nên hệ thống mở hộp thoại in — file PDF giống hệt bản in.',
        duration: 9000,
      });
      await printInFrame(clone.innerHTML, a.title, layout);
    } finally {
      setBusy(null);
    }
  };

  const doWord = async () => {
    if (dirty) await save(true);
    const clone = printableClone();
    if (!clone) return;
    setBusy('word');
    try {
      const doc = await buildExamWord(clone, layout, a.title);
      saveBlob(new Blob([doc], { type: 'application/msword' }), fileName(a.title, 'doc'));
      toast.success('Đã tải file Word — ảnh, chữ chìm và logo đã nằm sẵn trong file');
    } catch (e) {
      toast.error(errMsg(e, 'Không tạo được file Word'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <style>{PRINT_CSS}</style>
      <style>{formatCss(layout, 'preview')}</style>
      <style>{INLINE_EDIT_CSS}</style>
      <style>{SIGNATURE_CSS}</style>
      <SignatureDialog
        open={signing}
        onClose={() => setSigning(false)}
        onSave={(s) => {
          const sig = placeSignature(layout, s);
          putSigns([...(layout.signatures ?? []), sig]);
          setSignSel(sig.id);
          setPanel('sign');
          setSigning(false);
          toast.success('Đã đặt chữ ký vào đề', { description: 'Kéo để đổi chỗ, kéo chấm xanh ở góc để đổi cỡ. Xong thì bấm Lưu bố cục.' });
          setTimeout(() => sheetRef.current?.querySelector(`[data-sig="${sig.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
        }}
      />
      {board && <DrawBoard pages={[examPage(a, layout)]} title="Bảng giảng bài" fileTitle={a.title} onClose={() => setBoard(false)} />}
      {editMode && bulkOpen && (
        <>
          <SelectedOutline ids={bulkSel} />
          <BulkFormatPanel
            questions={a.questions}
            layout={layout}
            onLayout={set}
            selected={bulkSel}
            onSelected={setBulkSel}
            picking={picking}
            onPicking={setPicking}
            onClose={() => {
              setBulkOpen(false);
              setPicking(false);
            }}
          />
        </>
      )}
      <PaperInlineEditor
        enabled={editMode}
        containerRef={sheetRef}
        layout={layout}
        questions={a.questions}
        onLayout={set}
        onPick={
          editMode && bulkOpen && picking
            ? (id) =>
                setBulkSel((cur) => {
                  const next = new Set(cur);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
            : undefined
        }
        onQuestions={saveQuestions}
      />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href={`/teacher/assignments/${id}?tab=questions`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft aria-hidden className="size-4" /> {a.title}
        </Link>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" loading={update.isPending} disabled={!dirty} onClick={() => void save()}>
            <Save aria-hidden className="size-4" /> Lưu bố cục
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setBoard(true)} disabled={!a.questions.length}>
            <Presentation aria-hidden className="size-4" /> Chiếu đề
          </Button>
          <Button variant="secondary" size="sm" onClick={doWord} loading={busy === 'word'} disabled={!a.questions.length || !!busy}>
            <FileDown aria-hidden className="size-4 text-sky-700" /> Tải Word
          </Button>
          <Button variant="secondary" size="sm" onClick={doPdf} loading={busy === 'pdf'} disabled={!a.questions.length || !!busy}>
            <FileDown aria-hidden className="size-4 text-red-700" /> Tải PDF
          </Button>
          <Button size="sm" onClick={doPrint} disabled={!a.questions.length}>
            <Printer aria-hidden className="size-4" /> In đề
          </Button>
        </div>
      </div>

      {draftCount(a.questions) > 0 && (
        <p className="mt-3 rounded-sm border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning print:hidden">
          Đề còn <b>{draftCount(a.questions)}</b> câu khung (✎) chưa soạn — nội dung trong [ngoặc vuông] sẽ được in nguyên.{' '}
          <Link href={`/teacher/assignments/${id}?tab=questions`} className="font-medium underline">
            Soạn tiếp
          </Link>
        </p>
      )}
      <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
        <aside className="min-w-0 print:hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          {/* Mỗi nhóm công cụ là một khung riêng: bấm tên khung để mở các nút chỉnh phần đó (mỗi lúc mở một khung cho gọn) */}
          <div className="space-y-2">
            <Panel id="template" open={panel === 'template'} onToggle={togglePanel} icon={LayoutTemplate} title="Mẫu in" summary={PAPER_TEMPLATES.find((t) => t.key === layout.template)?.name ?? 'Tự chỉnh từng mục'} tone="sun">
              <Select
                id="paper-template"
                aria-label="Mẫu in"
                value={PAPER_TEMPLATES.some((t) => t.key === layout.template) ? layout.template : 'custom'}
                onChange={(e) => {
                  if (e.target.value === 'custom') set('template', 'custom');
                  else {
                    setLayout(applyPaperTemplate(layout, e.target.value));
                    setDirty(true);
                  }
                }}
              >
                {PAPER_TEMPLATES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
                <option value="custom">Tự chỉnh từng mục</option>
              </Select>
              <p className="break-words text-[12.5px] leading-snug text-muted">
                {PAPER_TEMPLATES.find((t) => t.key === layout.template)?.desc ?? 'Thầy cô mở từng khung bên dưới để chỉnh; xem trước bên phải đổi ngay.'}
              </p>
            </Panel>

            <Panel id="format" open={panel === 'format'} onToggle={togglePanel} icon={Columns3} title="Khổ giấy & số cột" summary={geo.name}>
              <div role="radiogroup" aria-label="Khổ giấy và số cột" className="grid grid-cols-2 gap-2">
                {PAPER_FORMATS.map((f) => {
                  const on = geo.key === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={f.desc}
                      onClick={() => set('pageFormat', f.key)}
                      className={cn('flex flex-col items-center gap-1.5 rounded-sm border px-2 py-2.5 text-center text-navy-700 transition', on ? 'border-navy-700 bg-navy-100 ring-1 ring-navy-700' : 'border-ivory-300 bg-ivory-50 hover:border-navy-300 hover:bg-white')}
                    >
                      <span className="grid h-[34px] place-items-center">
                        <FormatIcon f={f} />
                      </span>
                      <span className="text-[12.5px] font-semibold text-ink">{f.name}</span>
                      <span className="text-[11.5px] leading-snug text-muted">{f.desc}</span>
                    </button>
                  );
                })}
              </div>
              {geo.cols > 1 && (
                <Chip on={layout.columnRule} onClick={() => set('columnRule', !layout.columnRule)}>
                  Kẻ đường dọc giữa các cột
                </Chip>
              )}
              {geo.colW < 115 && layout.fontSize > 12 && (
                <p className="text-[12.5px] leading-snug text-muted">
                  Cột hẹp, chữ {layout.fontSize} pt sẽ xuống dòng nhiều.{' '}
                  <button type="button" onClick={() => set('fontSize', 12)} className="font-medium text-sky-700 underline-offset-2 hover:underline">
                    Đổi sang 12 pt
                  </button>
                </p>
              )}
              {geo.size === 'A3' && <p className="text-[12.5px] leading-snug text-muted">Cần máy in khổ A3. Máy chỉ có A4: trong hộp thoại in chọn giấy A4 và “Vừa trang”, chữ sẽ nhỏ lại.</p>}
              {geo.cols > 1 && layout.answerSheet === 'separate' && layout.sheetStyle === 'hsk' && <p className="text-[12.5px] leading-snug text-warning">Phiếu tô HSK in nguyên khổ giấy, không chia cột. Riêng bản Word không giữ được điều này, nên tải Word với khổ A4 dọc.</p>}
            </Panel>

            <Panel id="bands" open={panel === 'bands'} onToggle={togglePanel} icon={PanelTop} title="Số trang, đầu trang & chân trang" summary={bandsSummary}>
              <BandsFields layout={layout} set={set} code={firstCode} />
            </Panel>

            <Panel
              id="qformat"
              open={panel === 'qformat'}
              onToggle={togglePanel}
              icon={AlignJustify}
              title="Định dạng toàn bộ câu hỏi"
              summary={`Căn ${ALIGNS[layout.questionAlign].name.toLowerCase()} · giãn dòng ${layout.lineSpacing ? String(layout.lineSpacing).replace('.', ',') : 'mặc định'}`}
            >
              <QuestionFormatFields
                layout={layout}
                patch={(p) => {
                  setLayout((l) => l && { ...l, ...p });
                  setDirty(true);
                }}
              />
            </Panel>

            <Panel id="header" open={panel === 'header'} onToggle={togglePanel} icon={Heading} title="Tiêu đề đề kiểm tra" summary={[layout.school, layout.examName].filter(Boolean).join(' · ') || 'Chưa điền tên trường, tên đề'}>
              <Field label="Đơn vị chủ quản" hint="Ví dụ: PHÒNG GD&ĐT HUYỆN … (có thể để trống)">
                {(p) => <Input {...p} value={layout.agency} onChange={(e) => set('agency', e.target.value)} />}
              </Field>
              <Field label="Tên trường">{(p) => <Input {...p} value={layout.school} onChange={(e) => set('school', e.target.value)} />}</Field>
              <Field label="Tên đề">{(p) => <Input {...p} value={layout.examName} onChange={(e) => set('examName', e.target.value)} />}</Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Môn">{(p) => <Input {...p} value={layout.subject} onChange={(e) => set('subject', e.target.value)} />}</Field>
                <Field label="Lớp / khối">{(p) => <Input {...p} value={layout.gradeLabel} onChange={(e) => set('gradeLabel', e.target.value)} />}</Field>
                <Field label="Năm học">{(p) => <Input {...p} value={layout.schoolYear} onChange={(e) => set('schoolYear', e.target.value)} />}</Field>
                <Field label="Thời gian">{(p) => <Input {...p} value={layout.duration} onChange={(e) => set('duration', e.target.value)} />}</Field>
              </div>
              {layout.paperStyle === 'worksheet' && (
                <Field label="Dòng phụ dưới tên phiếu" hint="Vd: ÔN TẬP NGỮ PHÁP & TỪ VỰNG CHUYÊN SÂU">
                  {(p) => <Input {...p} value={layout.subtitle} onChange={(e) => set('subtitle', e.target.value)} />}
                </Field>
              )}
              <Field label={layout.paperStyle === 'worksheet' ? 'Lời nhắc dưới tiêu đề' : 'Ghi chú dưới tiêu đề'}>{(p) => <Input {...p} value={layout.note} onChange={(e) => set('note', e.target.value)} />}</Field>
            </Panel>

            <Panel id="codes" open={panel === 'codes'} onToggle={togglePanel} icon={Hash} title="Mã đề" summary={codesSummary}>
              {layout.codes.length > 0 ? (
                <OptGroup label={`Mã đề cần in (${layout.printCodes.length || layout.codes.length}/${layout.codes.length})`} hint="bấm một mã để in riêng mã đó, bấm thêm để in nhiều mã">
                  <Chip radio on={!layout.printCodes.length} onClick={() => set('printCodes', [])}>
                    In tất cả
                  </Chip>
                  {layout.codes.map((c) => {
                    const all = !layout.printCodes.length;
                    return (
                      <Chip
                        key={c.code}
                        on={!all && layout.printCodes.includes(c.code)}
                        onClick={() => {
                          // Đang "in tất cả" → bấm một mã = chỉ in mã đó; sau đó bấm để thêm / bỏ
                          const next = all ? [c.code] : layout.printCodes.includes(c.code) ? layout.printCodes.filter((n) => n !== c.code) : [...layout.printCodes, c.code];
                          set('printCodes', next.length === layout.codes.length ? [] : layout.codes.map((x) => x.code).filter((n) => next.includes(n)));
                        }}
                        title={`Mã đề ${c.code}`}
                      >
                        Mã {c.code}
                      </Chip>
                    );
                  })}
                  <Link href={`/teacher/assignments/${id}?tab=codes`} className="inline-flex h-8 items-center px-1 text-[12.5px] font-medium text-sky-700 underline-offset-2 hover:underline">
                    Xem / sửa mã đề →
                  </Link>
                </OptGroup>
              ) : (
                <>
                  <OptGroup label="Số mã đề" hint="từ mã thứ 2 trở đi đảo câu và phương án">
                    <Chip
                      radio
                      on={layout.versions === 1 && !layout.showCode}
                      onClick={() => {
                        setLayout({ ...layout, versions: 1, showCode: false, template: 'custom' });
                        setDirty(true);
                      }}
                    >
                      Không in mã đề
                    </Chip>
                    {[1, 2, 3, 4].map((n) => (
                      <Chip
                        key={n}
                        radio
                        on={layout.versions === n && (n > 1 || layout.showCode)}
                        onClick={() => {
                          setLayout({ ...layout, versions: n, showCode: true, template: 'custom' });
                          setDirty(true);
                        }}
                      >
                        {n} mã đề
                      </Chip>
                    ))}
                  </OptGroup>
                  {(layout.versions > 1 || layout.showCode) && (
                    <label className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                      Mã đề bắt đầu từ
                      <Input
                        aria-label="Mã đề đầu"
                        type="number"
                        min={1}
                        max={9990}
                        className="h-8 w-24 text-[13px]"
                        value={layout.firstCode}
                        onChange={(e) => set('firstCode', Number(e.target.value))}
                      />
                      <span className="min-w-0 break-words text-subtle">→ {Array.from({ length: layout.versions }, (_, i) => layout.firstCode + i).join(', ')}</span>
                    </label>
                  )}
                  <p className="text-[12.5px] text-muted">
                    Muốn tạo nhiều mã (tới {MAX_CODES}), xem lại và sửa riêng từng mã:{' '}
                    <Link href={`/teacher/assignments/${id}?tab=codes`} className="font-medium text-sky-700 underline-offset-2 hover:underline">
                      Tạo và lưu mã đề →
                    </Link>
                  </p>
                </>
              )}
            </Panel>

            <Panel id="student" open={panel === 'student'} onToggle={togglePanel} icon={IdCard} title="Thông tin học sinh & khung điểm" summary={studentSummary}>
              <OptGroup label="Thông tin học sinh" hint="bấm để bật / tắt">
                <Chip on={layout.infoName} onClick={() => setOpt('infoName', !layout.infoName)}>
                  Họ và tên
                </Chip>
                <Chip on={layout.infoClass} onClick={() => setOpt('infoClass', !layout.infoClass)}>
                  Lớp
                </Chip>
                <Chip on={layout.infoSbd} onClick={() => setOpt('infoSbd', !layout.infoSbd)}>
                  Số báo danh
                </Chip>
                <Chip on={layout.infoRoom} onClick={() => setOpt('infoRoom', !layout.infoRoom)}>
                  Phòng thi
                </Chip>
                <Chip on={layout.showProctors} onClick={() => setOpt('showProctors', !layout.showProctors)}>
                  Chữ ký giám thị
                </Chip>
              </OptGroup>
              <OptGroup label="Khung điểm">
                {SCORE_STYLES.map((k) => (
                  <Chip key={k} radio on={layout.scoreStyle === k} onClick={() => setOpt('scoreStyle', k)} title={SCORE_STYLE_LABELS[k]}>
                    {SCORE_STYLE_SHORT[k]}
                  </Chip>
                ))}
              </OptGroup>
            </Panel>

            <Panel id="sheet" open={panel === 'sheet'} onToggle={togglePanel} icon={ListChecks} title="Kiểu đề & phiếu trả lời" summary={`${layout.paperStyle === 'exam' ? 'Đề kiểm tra' : 'Phiếu bài tập'} · ${ANSWER_SHEET_SHORT[layout.answerSheet]}`}>
              <OptGroup label="Kiểu trình bày">
                {PAPER_STYLES.map((k) => (
                  <Chip key={k} radio on={layout.paperStyle === k} onClick={() => setOpt('paperStyle', k)} title={PAPER_STYLE_LABELS[k]}>
                    {k === 'exam' ? 'Đề kiểm tra (đen trắng)' : 'Phiếu bài tập (màu, DẠNG 1, 2…)'}
                  </Chip>
                ))}
              </OptGroup>
              <OptGroup label="Phiếu / khung trả lời">
                {ANSWER_SHEET_PLACES.map((k) => (
                  <Chip key={k} radio on={layout.answerSheet === k} onClick={() => setOpt('answerSheet', k)} title={ANSWER_SHEET_LABELS[k]}>
                    {ANSWER_SHEET_SHORT[k]}
                  </Chip>
                ))}
              </OptGroup>
              {layout.answerSheet === 'separate' && (
                <OptGroup label="Mẫu phiếu trả lời tờ riêng">
                  {SHEET_STYLES.map((k) => (
                    <Chip key={k} radio on={layout.sheetStyle === k} onClick={() => setOpt('sheetStyle', k)} title={SHEET_STYLE_LABELS[k]}>
                      {k === 'standard' ? 'Phiếu chung' : 'Phiếu tô HSK 答题卡'}
                    </Chip>
                  ))}
                </OptGroup>
              )}
              {layout.answerSheet !== 'none' && (
                <OptGroup label="Ô trả lời trắc nghiệm">
                  {BUBBLE_STYLES.map((k) => (
                    <Chip key={k} radio on={layout.bubbleStyle === k} onClick={() => setOpt('bubbleStyle', k)} title={BUBBLE_STYLE_LABELS[k]}>
                      {k === 'boxes' ? 'Ô viết chữ cái' : 'Khoanh Ⓐ Ⓑ Ⓒ Ⓓ'}
                    </Chip>
                  ))}
                  <Chip on={layout.sheetAllParts} onClick={() => setOpt('sheetAllParts', !layout.sheetAllParts)}>
                    Thêm Đúng/Sai & trả lời ngắn
                  </Chip>
                </OptGroup>
              )}
            </Panel>

            <Panel id="space" open={panel === 'space'} onToggle={togglePanel} icon={PenLine} title="Chỗ làm bài" summary={spaceSummary}>
              <OptGroup label="Chỗ làm tự luận">
                {ESSAY_STYLES.map((k) => (
                  <Chip key={k} radio on={layout.essayStyle === k} onClick={() => setOpt('essayStyle', k)} title={ESSAY_STYLE_LABELS[k]}>
                    {k === 'lines' ? 'Dòng kẻ chấm' : k === 'box' ? 'Khung trống' : 'Giấy riêng'}
                  </Chip>
                ))}
              </OptGroup>
              {layout.essayStyle !== 'none' && (
                <>
                  <OptGroup label={layout.essayStyle === 'box' ? 'Độ cao khung mỗi câu tự luận (dòng)' : 'Số dòng kẻ mỗi câu tự luận'}>
                    {ESSAY_LINE_CHOICES.map((n) => (
                      <Chip key={n} radio on={layout.essayLines === n} onClick={() => setOpt('essayLines', n)}>
                        {n} dòng
                      </Chip>
                    ))}
                    <Chip radio on={layout.essayLines === 0} onClick={() => setOpt('essayLines', 0)} title="Câu nhiều điểm được nhiều dòng hơn">
                      Theo điểm câu
                    </Chip>
                    <label className="inline-flex items-center gap-1 text-[13px] text-muted">
                      Khác:
                      <Input
                        aria-label="Số dòng tự nhập"
                        type="number"
                        min={1}
                        max={60}
                        className="h-8 w-16 text-[13px]"
                        value={layout.essayLines > 0 && !ESSAY_LINE_CHOICES.includes(layout.essayLines) ? layout.essayLines : ''}
                        placeholder="…"
                        onChange={(e) => e.target.value && setOpt('essayLines', Math.min(60, Math.max(1, Math.round(Number(e.target.value)))))}
                      />
                    </label>
                  </OptGroup>
                  {layout.essayLines === 0 && (
                    <OptGroup label="Số dòng cho mỗi 1 điểm">
                      {[2, 3, 4, 5, 6, 8, 10].map((n) => (
                        <Chip key={n} radio on={layout.linesPerPoint === n} onClick={() => setOpt('linesPerPoint', n)}>
                          {n}
                        </Chip>
                      ))}
                    </OptGroup>
                  )}
                </>
              )}
              <OptGroup label="Số dòng mỗi câu trả lời ngắn">
                {[1, 2, 3, 4].map((n) => (
                  <Chip
                    key={n}
                    radio
                    on={layout.answerLinesShort && layout.shortLines === n}
                    onClick={() => {
                      setLayout({ ...layout, answerLinesShort: true, shortLines: n, template: 'custom' });
                      setDirty(true);
                    }}
                  >
                    {n} dòng
                  </Chip>
                ))}
                <Chip radio on={!layout.answerLinesShort} onClick={() => setOpt('answerLinesShort', false)} title="Không kẻ dòng (ví dụ khi học sinh làm trên phiếu trả lời)">
                  Không kẻ
                </Chip>
              </OptGroup>
            </Panel>

            <Panel id="text" open={panel === 'text'} onToggle={togglePanel} icon={Type} title="Chữ & đánh số câu" summary={`Cỡ ${layout.fontSize} pt · ${layout.numberLabel === 'Question' ? 'Question' : layout.numberLabel === '' ? '1. 2. 3.' : 'Câu'} ${layout.startNumber}…`}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cỡ chữ">
                  {(p) => (
                    <Select {...p} value={layout.fontSize} onChange={(e) => set('fontSize', Number(e.target.value))}>
                      {[11, 12, 13, 14].map((n) => (
                        <option key={n} value={n}>
                          {n} pt
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Ghi số câu">
                  {(p) => (
                    <Select {...p} value={['Câu', 'Question', ''].includes(layout.numberLabel) ? layout.numberLabel : 'Câu'} onChange={(e) => set('numberLabel', e.target.value)}>
                      <option value="Câu">Câu 1, Câu 2…</option>
                      <option value="Question">Question 1, 2…</option>
                      <option value="">Chỉ số: 1. 2. 3.</option>
                    </Select>
                  )}
                </Field>
                <Field label="Bắt đầu từ câu" hint="TOEIC Reading: 101">
                  {(p) => <Input {...p} type="number" min={1} max={999} value={layout.startNumber} onChange={(e) => set('startNumber', Math.max(1, Math.min(999, Math.round(Number(e.target.value)) || 1)))} />}
                </Field>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Chip on={layout.showPoints} onClick={() => set('showPoints', !layout.showPoints)} title="In số điểm sau tên phần và ở câu tự luận, Đúng – Sai">
                  In điểm từng phần
                </Chip>
                <Chip on={layout.restartNumbering} onClick={() => set('restartNumbering', !layout.restartNumbering)} title="Mỗi phần đánh số lại từ câu 1 (như đề tốt nghiệp THPT)">
                  Mỗi phần đánh số lại từ 1
                </Chip>
              </div>
              <Field label="Dòng kết thúc">{(p) => <Input {...p} value={layout.endText} onChange={(e) => set('endText', e.target.value)} />}</Field>
            </Panel>

            <Panel id="key" open={panel === 'key'} onToggle={togglePanel} icon={KeyRound} title="Đáp án & ký duyệt" summary={layout.includeKey ? (layout.showSignatures ? 'In kèm đáp án · có ký duyệt' : 'In kèm đáp án') : 'Không in đáp án'}>
              <div className="flex flex-wrap gap-1.5">
                <Chip on={layout.includeKey} onClick={() => setOpt('includeKey', !layout.includeKey)}>
                  In kèm đáp án
                </Chip>
                {layout.includeKey && (
                  <Chip on={layout.showSignatures} onClick={() => setOpt('showSignatures', !layout.showSignatures)}>
                    Ký duyệt đáp án
                  </Chip>
                )}
              </div>
              {layout.showSignatures && layout.includeKey && (
                <div>
                  <p className="mb-1.5 text-[12.5px] font-medium text-muted">Người ký</p>
                  <div className="grid grid-cols-3 gap-2">
                    {layout.signers.map((s, i) => (
                      <Input
                        key={i}
                        aria-label={`Người ký ${i + 1}`}
                        className="h-9 text-[12.5px]"
                        value={s}
                        onChange={(e) => set('signers', layout.signers.map((x, j) => (j === i ? e.target.value : x)) as PaperLayout['signers'])}
                      />
                    ))}
                  </div>
                </div>
              )}
            </Panel>

            <Panel id="sign" open={panel === 'sign'} onToggle={togglePanel} icon={PenLine} title="Chữ ký" summary={layout.signatures?.length ? `${layout.signatures.length} chữ ký trên đề` : 'Ký trực tiếp hoặc tải ảnh lên'}>
              <SignaturePanel
                layout={layout}
                selected={signSel}
                onSelect={(sid) => {
                  setSignSel(sid);
                  sheetRef.current?.querySelector(`[data-sig="${sid}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }}
                onChange={putSigns}
                onAdd={() => setSigning(true)}
              />
            </Panel>

            <Panel id="watermark" open={panel === 'watermark'} onToggle={togglePanel} icon={Stamp} title="Chữ chìm (bản quyền)" summary={watermarkLines(layout.watermark).join(' ') || 'Không có'}>
              <Field label="Nội dung chữ chìm" hint="Nhấn Enter để xuống dòng (tối đa 5 dòng) — để trống là không in">
                {(p) => (
                  <Textarea
                    {...p}
                    rows={3}
                    maxLength={200}
                    placeholder={'Ví dụ:\nBẢN QUYỀN\nTHUONG-COMPUTER SCIENCES'}
                    value={layout.watermark}
                    onChange={(e) => set('watermark', e.target.value.split('\n').slice(0, 5).join('\n'))}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {['BẢN QUYỀN – THUONG-COMPUTER SCIENCES', 'BẢN QUYỀN', 'LƯU HÀNH NỘI BỘ', 'KHÔNG SAO CHÉP', 'ĐỀ CHÍNH THỨC', 'ĐỀ THAM KHẢO'].map((t) => (
                  <Chip key={t} radio on={layout.watermark === t} onClick={() => set('watermark', t)}>
                    {t}
                  </Chip>
                ))}
                {layout.watermark && (
                  <button type="button" onClick={() => set('watermark', '')} className="rounded-full px-2 text-[12.5px] text-critical hover:underline">
                    Bỏ chữ chìm
                  </button>
                )}
              </div>
              {layout.watermark.trim() && (
                <div className="space-y-3">
                  <label className="block text-[12.5px] text-muted">
                    Độ đậm: <b className="tabular text-ink">{layout.watermarkOpacity}%</b> <span className="text-subtle">(8–15% là vừa, không che chữ)</span>
                    <input type="range" min={3} max={40} value={layout.watermarkOpacity} onChange={(e) => set('watermarkOpacity', Number(e.target.value))} className="mt-1 block w-full accent-navy-700" />
                  </label>
                  <label className="block text-[12.5px] text-muted">
                    Cỡ chữ: <b className="tabular text-ink">{layout.watermarkSize} pt</b>
                    <input type="range" min={24} max={160} step={4} value={layout.watermarkSize} onChange={(e) => set('watermarkSize', Number(e.target.value))} className="mt-1 block w-full accent-navy-700" />
                  </label>
                  <div>
                    <label className="block text-[12.5px] text-muted">
                      Góc nghiêng: <b className="tabular text-ink">{layout.watermarkAngle}°</b>
                      <input type="range" min={-90} max={90} step={5} value={layout.watermarkAngle} onChange={(e) => set('watermarkAngle', Number(e.target.value))} className="mt-1 block w-full accent-navy-700" />
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        { v: -45, t: '↗ Chéo lên 45°' },
                        { v: -35, t: '↗ 35°' },
                        { v: 0, t: '→ Nằm ngang' },
                        { v: 35, t: '↘ 35°' },
                        { v: 45, t: '↘ Chéo xuống 45°' },
                        { v: -90, t: '↑ Dọc' },
                      ].map(({ v, t }) => (
                        <Chip key={v} radio on={layout.watermarkAngle === v} onClick={() => set('watermarkAngle', v)}>
                          {t}
                        </Chip>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Panel>

            <Panel id="logo" open={panel === 'logo'} onToggle={togglePanel} icon={ImageIcon} title="Logo chìm" summary={layout.logoId ? `Có · ${LOGO_POS_LABELS[layout.logoPos]}` : 'Không có'}>
              <LogoField layout={layout} set={set} />
            </Panel>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  // Mã đề đã lưu và chữ ký không thuộc phần trình bày — giữ nguyên
                  setLayout({ ...PAGE_BAND_DEFAULTS, ...QUESTION_FORMAT_DEFAULTS, ...a.layoutDefaults, styles: {}, noteRuns: {}, codes: layout.codes, printCodes: layout.printCodes, signatures: layout.signatures ?? [] });
                  setDirty(true);
                }}
              >
                <RotateCcw aria-hidden className="size-3.5" /> Khôi phục mặc định
              </Button>
            </div>
            <p className="text-[12px] leading-snug text-subtle">
              Nội dung câu hỏi sửa ở thẻ “Đề kiểm tra” của bài. Khi in: chọn giấy {geo.size}{geo.w > geo.h ? ', hướng ngang' : ''}, mục “Lề” chọn Mặc định (không chọn “Tuỳ chỉnh” — sẽ in thêm ngày giờ, đường dẫn trang). Đề tự có lề giấy chuẩn.
            </p>
          </div>
        </aside>

        <div ref={setPreviewEl} className="min-w-0 overflow-x-auto rounded-sm bg-ivory-200/60 p-4 print:overflow-visible print:bg-transparent print:p-0">
          {a.questions.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-end gap-2 text-[12.5px] print:hidden">
              <button
                type="button"
                aria-pressed={editMode}
                onClick={() => setEditMode((v) => !v)}
                title="Bấm vào chữ bất kỳ trên trang đề để sửa ngay tại chỗ"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-medium transition-colors',
                  !editMode && 'mr-auto',
                  editMode ? 'border-sky-600 bg-sky-600 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100',
                )}
              >
                <PencilLine aria-hidden className="size-3.5" /> Sửa trực tiếp trên trang {editMode ? 'đang bật' : 'đang tắt'}
              </button>
              {editMode && (
                <button
                  type="button"
                  aria-pressed={bulkOpen}
                  onClick={() => {
                    setBulkOpen((v) => !v);
                    setPicking(false);
                  }}
                  title="Chọn tất cả / theo phần / từng câu rồi đổi phông, cỡ, màu, căn lề, đậm, nghiêng… cho cả loạt"
                  className={cn(
                    'mr-auto inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-medium transition-colors',
                    bulkOpen ? 'border-navy-700 bg-navy-700 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100',
                  )}
                >
                  <ListChecks aria-hidden className="size-3.5" /> Định dạng nhiều câu
                </button>
              )}
              {hasNotes && (
                <button
                  type="button"
                  aria-pressed={notesOpen}
                  onClick={() => setNotesOpen((v) => !v)}
                  title="Chọn tất cả / theo phần / từng câu rồi đưa khung chú thích lên trên hoặc xuống dưới câu"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-medium transition-colors',
                    notesOpen ? 'border-amber-600 bg-amber-600 text-white' : 'border-ivory-300 bg-white text-navy-800 hover:bg-ivory-100',
                  )}
                >
                  <StickyNote aria-hidden className="size-3.5" /> Vị trí chú thích
                </button>
              )}
              <span className="text-muted">Xem trước:</span>
              <span className="inline-flex rounded-sm border border-ivory-300 bg-white" role="group" aria-label="Cỡ xem trước">
                <button type="button" aria-pressed={!actualSize} onClick={() => setActualSize(false)} className={cn('rounded-l-sm px-2.5 py-1', !actualSize ? 'bg-navy-700 text-white' : 'hover:bg-ivory-100')}>
                  Vừa khung ({Math.round(fit * 100)}%)
                </button>
                <button type="button" aria-pressed={actualSize} onClick={() => setActualSize(true)} className={cn('rounded-r-sm border-l border-ivory-300 px-2.5 py-1', actualSize ? 'bg-navy-700 text-white' : 'hover:bg-ivory-100')}>
                  100%
                </button>
              </span>
            </div>
          )}
          {notesOpen && hasNotes && (
            <NotePosPanel
              defaultOpen
              className="mb-3 print:hidden"
              questions={a.questions}
              label={(x) => `Câu ${nums.get(x.id) ?? ''}`.trim()}
              busy={update.isPending}
              onApply={(ids, pos) => saveQuestions(withNotePos(a.questions, ids, pos))}
            />
          )}
          {!a.questions.length ? (
            <EmptyState title="Đề chưa có câu hỏi" description="Soạn câu hỏi (hoặc nhập từ Word) ở thẻ “Đề kiểm tra”, rồi quay lại đây để in." />
          ) : (
            <div className="preview-zoom" style={{ zoom }}>
            {editMode && <p className="mb-2 text-center text-[12.5px] text-sky-700 print:hidden">Rê chuột lên trang để thấy chỗ sửa được · bấm vào chữ để sửa · bấm vào khoảng trống của một câu để sửa cả câu (đáp án, ảnh, điểm)</p>}
            <div ref={sheetRef} className={cn('print-area sig-edit', editMode && 'inline-edit')}>
              {layout.watermark.trim() && (
                // Chỉ hiện khi in: phần tử cố định được trình duyệt in lặp lại trên mọi trang
                <div aria-hidden className="exam-watermark">
                  <span
                    style={{
                      fontSize: `${layout.watermarkSize}pt`,
                      color: `rgba(0,0,0,${layout.watermarkOpacity / 100})`,
                      transform: `rotate(${layout.watermarkAngle}deg)`,
                    }}
                  >
                    {watermarkLines(layout.watermark).join('\n')}
                  </span>
                </div>
              )}
              {layout.logoId && (
                <div aria-hidden className="exam-logo" style={logoFlex(layout.logoPos)}>
                  <LogoImg layout={layout} />
                </div>
              )}
              <ExamSheet
                seed={a.id}
                title={a.title}
                questions={a.questions}
                layout={layout}
                totalPoints={a.totalPoints}
                selectedSign={signSel}
                pageWrap={(node, key, wide, code) =>
                  geo.cols > 1 || canPage() ? (
                    <ColumnPaper key={key} layout={layout} wide={!!wide} code={code}>
                      {node}
                    </ColumnPaper>
                  ) : (
                  <div key={key} data-code={code ?? undefined} className={cn('exam-paper relative mx-auto mb-6 w-[210mm] min-h-[297mm] bg-white px-[16mm] py-[15mm] shadow-paper')} style={watermarkBg(layout)}>
                    {layout.logoId && (
                      // Xem trước logo ở trang đầu của mỗi tờ; khi in, logo lặp lại trên mọi trang
                      <div aria-hidden className="exam-logo-preview pointer-events-none absolute inset-x-0 top-0 flex h-[297mm] py-[14mm] pl-[18mm] pr-[14mm]" style={logoFlex(layout.logoPos)}>
                        <LogoImg layout={layout} />
                      </div>
                    )}
                    {(() => {
                      // Trình duyệt không chia trang được: chỉ cho thấy đầu trang đầu tiên và chân trang cuối
                      const b = pageBands(layout, 1, '…', code);
                      return (
                        b && (
                          <div aria-hidden className="sheet-label">
                            <BandRow cells={b.header} layout={layout} top={BAND_EDGE} />
                            <div className="absolute inset-x-0 bottom-0" style={{ height: `${BAND_EDGE + BAND_H}mm` }}>
                              <BandRow cells={b.footer} layout={layout} top={0} />
                            </div>
                          </div>
                        )
                      );
                    })()}
                    <table className="print-frame relative">
                      <thead aria-hidden>
                        <tr>
                          <td />
                        </tr>
                      </thead>
                      <tfoot aria-hidden>
                        <tr>
                          <td />
                        </tr>
                      </tfoot>
                      <tbody>
                        <tr>
                          <td>{node}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              />
            </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
