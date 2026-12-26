/**
 * Dựng file Word (.doc dạng "Trang web một tệp" — MHTML) từ HTML tờ đề:
 * - ảnh được NHÚNG trong file (mở ở máy khác, không có mạng vẫn thấy);
 * - chữ chìm + logo chìm: một ảnh PNG trong suốt cỡ nguyên trang A4 (trình duyệt vẽ sẵn đúng góc, độ mờ, vị trí),
 *   đặt ở đầu trang của Word, nằm sau chữ → hiện trên mọi trang.
 *   (Đã thử chữ nghệ thuật VML/WordArt: Word mở file ngoài vẽ sai — chữ chỉ còn một nét — nên dùng ảnh.)
 * Hàm thuần (không gọi mạng/DOM) để dùng được ở trình duyệt và trong kiểm thử.
 */

export interface MhtImage {
  /** Đường dẫn ảnh trong HTML cần thay (ví dụ http://…/api/v1/files/images/<id>) */
  src: string;
  mime: string;
  bytes: Uint8Array;
}

/** Ảnh phủ nguyên trang A4 (PNG trong suốt) chứa chữ chìm và/hoặc logo chìm. */
export interface WordOverlay {
  bytes: Uint8Array;
}

/** Khổ giấy và số cột (mm); bỏ trống = A4 dọc một cột. */
export interface WordPage {
  w: number;
  h: number;
  left: number;
  right: number;
  cols: number;
  gap: number;
  /** kẻ đường dọc giữa các cột */
  rule: boolean;
}

/** Chỗ Word tự đếm số trang / tổng số trang của section trong chữ đầu trang, chân trang */
export const WORD_PAGE = '\u0001';
export const WORD_PAGES = '\u0002';

/** Một phần của file (mỗi mã đề một phần): có đầu trang, chân trang riêng, số trang đánh lại từ 1. */
export interface WordSection {
  html: string;
  /** Chữ ở ba vị trí trái, giữa, phải; được chứa WORD_PAGE, WORD_PAGES */
  header: string[];
  footer: string[];
}

const BASE = 'file:///C:/TeacherOS/';
const MAIN = `${BASE}de-kiem-tra.htm`;
const FILES = `${BASE}de-kiem-tra_files/`;
const BOUNDARY = '----=_NextPart_TeacherOS_Exam';
/** Khổ A4 (pt) và lề trang Word: trên/dưới/phải 14 mm, trái 18 mm — giống bản in trình duyệt */
export const A4_PT = { w: 595.3, h: 841.9 };
const MM = 2.835;
const MARGIN = { top: 14 * MM, right: 14 * MM, bottom: 14 * MM, left: 18 * MM };

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[c & 63] : '=';
  }
  return out.replace(/.{76}/g, '$&\r\n');
}

const utf8 = (s: string) => new TextEncoder().encode(s);
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Word đọc sai số đo thập phân trong một số thuộc tính VML → làm tròn về số nguyên pt
const pt = (n: number) => `${Math.round(n)}pt`;
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

const SHAPETYPE_PICTURE = `<v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f">
<v:stroke joinstyle="miter"/><v:formulas><v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/><v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/><v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/><v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas>
<v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype>`;

/**
 * Nội dung chú thích điều kiện (đặt trong <!-- -->) vẽ một ảnh nổi trên chữ, không đẩy chữ chạy quanh.
 * Vị trí tính từ đoạn văn chứa nó; số đo mm. `src` phải có trong danh sách ảnh của buildWordMht.
 */
export function wordFloatingImage(o: { n: number; src: string; x: number; y: number; w: number; h: number }): string {
  return `[if gte vml 1]>${SHAPETYPE_PICTURE}<v:shape id="TeacherOSSign${o.n}" o:spid="_x0000_s${1100 + o.n}" type="#_x0000_t75" style='position:absolute;margin-left:${pt(o.x * MM)};margin-top:${pt(o.y * MM)};width:${pt(o.w * MM)};height:${pt(o.h * MM)};z-index:${10 + o.n};mso-position-horizontal-relative:text;mso-position-vertical-relative:text'><v:imagedata src="${o.src}" o:title="chu-ky"/></v:shape><![endif]`;
}

/** Word chỉ đọc đầy đủ hình VML khi tài liệu tự nhận là Word.Document — giống file Word tự lưu. */
const WORD_META = `<meta name=ProgId content=Word.Document><meta name=Generator content="Microsoft Word 15"><meta name=Originator content="Microsoft Word 15">`;
const SHAPE_DEFAULTS = `<!--[if gte mso 9]><xml><o:shapedefaults v:ext="edit" spidmax="3000"/></xml><![endif]--><!--[if gte mso 9]><xml><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1,2"/></o:shapelayout></xml><![endif]-->`;
const NS = 'xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns:m="http://schemas.microsoft.com/office/2004/12/omml" xmlns="http://www.w3.org/TR/REC-html40"';

function part(location: string, mime: string, body: Uint8Array, charset = false): string {
  return `--${BOUNDARY}\r\nContent-Location: ${location}\r\nContent-Transfer-Encoding: base64\r\nContent-Type: ${mime}${charset ? '; charset="utf-8"' : ''}\r\n\r\n${toBase64(body)}\r\n\r\n`;
}

const field = (name: string) =>
  `<!--[if supportFields]><span style='mso-element:field-begin'></span> ${name} <span style='mso-element:field-separator'></span><![endif]-->1<!--[if supportFields]><span style='mso-element:field-end'></span><![endif]-->`;
/** Một dòng đầu trang / chân trang: trái, giữa, phải cách nhau bằng điểm dừng tab. */
function bandLine(cls: string, cells: string[], width: number, extra = ''): string {
  const text = cells.map((c) => xml(c).split(WORD_PAGE).join(field('PAGE')).split(WORD_PAGES).join(field('SECTIONPAGES')));
  while (text.length > 1 && !text[text.length - 1]) text.pop();
  const line = text.join("<span style='mso-tab-count:1'>\t</span>");
  return `<p class=${cls} style='margin:0;line-height:normal;tab-stops:center ${pt(width / 2)} right ${pt(width)};font-size:10.0pt;font-family:"Times New Roman",serif'>${line}${extra}</p>`;
}

/** Trả về nội dung file .doc (MHTML). `sections` (nếu có) thay cho `bodyHtml`. `bodyHtml` là HTML tờ đề đã bỏ khung xem trước. */
export function buildWordMht(opts: { title: string; bodyHtml: string; images: MhtImage[]; overlay?: WordOverlay | null; page?: WordPage; sections?: WordSection[]; /** Giãn dòng, mặc định 1.35 */ lineHeight?: number }): string {
  const lh = Math.round((opts.lineHeight || 1.35) * 100);
  const pg = opts.page;
  const size = pg ? { w: Math.round(pg.w * MM * 10) / 10, h: Math.round(pg.h * MM * 10) / 10 } : A4_PT;
  const side = pg ? { left: pg.left * MM, right: pg.right * MM } : MARGIN;
  // Word chia cột bằng thuộc tính của section; "even" = các cột rộng bằng nhau
  const flow = [
    pg && pg.w > pg.h && 'mso-page-orientation:landscape; ',
    pg && pg.cols > 1 && `mso-columns:${pg.cols} even ${pt(pg.gap * MM)}; `,
    pg && pg.cols > 1 && pg.rule && 'mso-column-separator:solid; ',
  ]
    .filter(Boolean)
    .join('');
  const sections = opts.sections ?? [];
  // Các phần nối nhau bằng ngắt section (sang trang mới)
  let body = sections.length
    ? sections.map((s, i) => `<div class=Section${i + 1}>${s.html}</div>`).join("<span><br clear=all style='page-break-before:always;mso-break-type:section-break'></span>")
    : `<div class=Section1>${opts.bodyHtml}</div>`;
  const parts: string[] = [];
  opts.images.forEach((img, i) => {
    const loc = `${FILES}image${String(i + 1).padStart(3, '0')}.${EXT[img.mime] ?? 'png'}`;
    body = body.split(`"${img.src}"`).join(`"${loc}"`);
    parts.push(part(loc, img.mime, img.bytes));
  });

  let header = '';
  let drawing = '';
  if (opts.overlay) {
    const loc = `${FILES}chu-chim.png`;
    parts.push(part(loc, 'image/png', opts.overlay.bytes));
    const shape = `<v:shape id="TeacherOSWatermark" o:spid="_x0000_s2049" type="#_x0000_t75" style='position:absolute;margin-left:0;margin-top:0;width:${pt(size.w)};height:${pt(size.h)};z-index:-251655168;mso-position-horizontal-relative:page;mso-position-vertical-relative:page' o:allowincell="f"><v:imagedata src="${loc}" o:title="chu-chim"/><w:wrap anchorx="page" anchory="page"/></v:shape>`;
    drawing = `<span style='mso-no-proof:yes'><!--[if gte vml 1]>${SHAPETYPE_PICTURE}${shape}<![endif]--></span>`;
    header = `mso-header:url("${FILES}header.htm") h1;`;
  }
  const textW = size.w - side.left - side.right;
  const bands = sections.length
    ? sections
        .map((s, i) => {
          // Mỗi section một bản hình chìm: mã hình không được trùng nhau
          const own = drawing.replace('TeacherOSWatermark', `TeacherOSWatermark${i + 1}`).replace('_x0000_s2049', `_x0000_s${2049 + i}`);
          return `<div style='mso-element:header' id=h${i + 1}>${bandLine('MsoHeader', s.header, textW, own)}</div><div style='mso-element:footer' id=f${i + 1}>${bandLine('MsoFooter', s.footer, textW)}</div>`;
        })
        .join('')
    : drawing && `<div style='mso-element:header' id=h1><p class=MsoHeader>${drawing}</p></div>`;
  if (bands) {
    const headerHtml = `<html ${NS}><head><meta http-equiv=Content-Type content="text/html; charset=utf-8">${WORD_META}<link id=Main-File rel=Main-File href="../de-kiem-tra.htm">${SHAPE_DEFAULTS}</head><body lang=VI>${bands}</body></html>`;
    parts.push(part(`${FILES}header.htm`, 'text/html', utf8(headerHtml), true));
  }
  const pageRule = (n: number, extra: string) =>
    `@page Section${n} {size:${size.w}pt ${size.h}pt; ${flow}margin:${pt(MARGIN.top)} ${pt(side.right)} ${pt(MARGIN.bottom)} ${pt(side.left)}; mso-header-margin:20pt; mso-footer-margin:20pt; ${extra} mso-paper-source:0;}
div.Section${n} {page:Section${n};}`;
  const pageRules = sections.length
    ? sections.map((_, i) => pageRule(i + 1, `mso-page-numbers:1; mso-header:url("${FILES}header.htm") h${i + 1}; mso-footer:url("${FILES}header.htm") f${i + 1};`)).join('\n')
    : pageRule(1, header);

  const title = xml(opts.title);
  const main = `<html ${NS}><head><meta http-equiv=Content-Type content="text/html; charset=utf-8">${WORD_META}<title>${title}</title>${SHAPE_DEFAULTS}
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/><w:Compatibility><w:DoNotExpandShiftReturn/></w:Compatibility></w:WordDocument></xml><![endif]-->
<style>v\\:* {behavior:url(#default#VML);} o\\:* {behavior:url(#default#VML);} w\\:* {behavior:url(#default#VML);}
${pageRules} body {font-family:"Times New Roman";} table {border-collapse:collapse;} p {margin:0 0 3pt 0; line-height:${lh}%;} td {line-height:${lh}%;}</style></head>
<body lang=VI>${body}</body></html>`;

  return `MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${BOUNDARY}"; type="text/html"\r\n\r\nThis is a multi-part message in MIME format.\r\n\r\n${part(MAIN, 'text/html', utf8(main), true)}${parts.join('')}--${BOUNDARY}--\r\n`;
}
