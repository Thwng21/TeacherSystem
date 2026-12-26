/**
 * Bố cục đề kiểm tra in giấy (theo mẫu đề thường dùng ở trường THCS/THPT):
 * tiêu đề hai cột (đơn vị chủ quản – trường | tên đề – môn – thời gian), ô thông tin học sinh,
 * ô điểm/lời phê, các phần I, II, III…, "HẾT", trang đáp án – hướng dẫn chấm.
 */
import { normalizeNoteRuns, validNoteRuns, type NoteRuns } from './note-runs';
import { isFileId, isSectioned, MAX_QUESTIONS, parseBlanks, seededShuffle, validateQuestions, type AssessmentQuestion, type AssessmentQuestionType } from './assessment';

/**
 * Một mã đề đã lưu. Không chép cả đề: chỉ ghi thứ tự câu, thứ tự phương án và câu thay riêng,
 * nên sửa lỗi chính tả ở đề gốc thì mọi mã đề đều nhận theo.
 */
export interface ExamCode {
  /** Số mã đề in trên giấy, ví dụ 101 */
  code: number;
  /** Mã câu (id câu gốc) theo thứ tự của mã đề này */
  order: string[];
  /** Thứ tự phương án theo câu: vị trí k in phương án gốc thứ order[k] */
  options?: Record<string, number[]>;
  /** Câu thay riêng cho mã đề này (đổi số liệu, đổi câu tương đương) — theo id câu gốc */
  replace?: Record<string, AssessmentQuestion>;
}

export const MAX_CODES = 24;

/** Làm sạch danh sách mã đề đọc từ CSDL / gửi lên. */
export function normalizeCodes(v: unknown): ExamCode[] {
  if (!Array.isArray(v)) return [];
  const out: ExamCode[] = [];
  for (const raw of v.slice(0, MAX_CODES)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Partial<ExamCode>;
    const code = Math.round(Number(r.code));
    if (!Number.isFinite(code) || code < 1 || code > 9999 || out.some((c) => c.code === code)) continue;
    const order = Array.isArray(r.order) ? [...new Set(r.order.filter((x): x is string => typeof x === 'string' && x.length <= 60))].slice(0, 200) : [];
    const c: ExamCode = { code, order };
    if (r.options && typeof r.options === 'object') {
      const o: Record<string, number[]> = {};
      for (const [id, perm] of Object.entries(r.options).slice(0, 200)) if (Array.isArray(perm) && perm.length <= 8 && perm.every((n) => Number.isInteger(n) && n >= 0 && n < 8)) o[id] = perm;
      if (Object.keys(o).length) c.options = o;
    }
    if (r.replace && typeof r.replace === 'object') {
      const rep: Record<string, AssessmentQuestion> = {};
      for (const [id, q] of Object.entries(r.replace).slice(0, 200)) if (q && typeof q === 'object' && !validateQuestions([q]).length) rep[id] = q;
      if (Object.keys(rep).length) c.replace = rep;
    }
    out.push(c);
  }
  return out;
}

function validateCodes(v: unknown): string[] {
  if (!Array.isArray(v)) return ['Danh sách mã đề không hợp lệ'];
  if (v.length > MAX_CODES) return [`Tối đa ${MAX_CODES} mã đề`];
  const errors: string[] = [];
  const seen = new Set<number>();
  v.forEach((raw, i) => {
    const r = (raw ?? {}) as Partial<ExamCode>;
    const code = Number(r.code);
    if (!Number.isInteger(code) || code < 1 || code > 9999) errors.push(`Mã đề thứ ${i + 1}: số mã không hợp lệ (1–9999)`);
    else if (seen.has(code)) errors.push(`Mã đề ${code} bị trùng`);
    seen.add(code);
    if (!Array.isArray(r.order) || r.order.length > MAX_QUESTIONS || r.order.some((x) => typeof x !== 'string' || x.length > 60)) errors.push(`Mã đề ${code}: thứ tự câu không hợp lệ`);
    if (r.options !== undefined && (typeof r.options !== 'object' || r.options === null || Object.values(r.options).some((p) => !Array.isArray(p) || p.length > 8 || p.some((n) => !Number.isInteger(n)))))
      errors.push(`Mã đề ${code}: thứ tự phương án không hợp lệ`);
    if (r.replace !== undefined) {
      if (typeof r.replace !== 'object' || r.replace === null || Object.keys(r.replace).length > MAX_QUESTIONS) errors.push(`Mã đề ${code}: câu thay riêng không hợp lệ`);
      else {
        const e = validateQuestions(Object.values(r.replace));
        if (e.length) errors.push(`Mã đề ${code}: ${e[0]}`);
      }
    }
  });
  return errors.slice(0, 10);
}

export interface PaperLayout {
  /** Dòng 1 bên trái, ví dụ "PHÒNG GD&ĐT QUẬN 1" (có thể để trống) */
  agency: string;
  /** Dòng 2 bên trái, ví dụ "TRƯỜNG THCS NGUYỄN DU" */
  school: string;
  /** Tên đề, ví dụ "ĐỀ KIỂM TRA GIỮA HỌC KỲ I" */
  examName: string;
  subject: string;
  /** "Lớp 6" / "Khối 6" */
  gradeLabel: string;
  schoolYear: string;
  /** "45 phút" */
  duration: string;
  /** Ghi chú dưới tiêu đề: "(Đề có 2 trang)", "(Học sinh làm bài trực tiếp vào đề)"… */
  note: string;
  /** Số mã đề cần in (1–4). Mã đề đầu giữ nguyên thứ tự, các mã sau đảo câu và phương án. */
  versions: number;
  /** Mã đề đầu tiên, các mã tiếp theo tăng dần (101, 102…) */
  firstCode: number;
  /** In ô "Mã đề" (khi có từ 2 mã đề trở lên thì luôn in) */
  showCode: boolean;
  /** Mã đề đã tạo và lưu (xem, sửa riêng từng mã ở thẻ "Mã đề"). Rỗng = trộn tự động theo `versions` lúc in. */
  codes: ExamCode[];
  /** Mã đề chọn để in (rỗng = in tất cả mã đã lưu) */
  printCodes: number[];
  /** Chữ chìm in chéo, mờ trên mọi trang (bản quyền) — để trống là không in */
  watermark: string;
  /** Độ đậm chữ chìm, % (3–40) */
  watermarkOpacity: number;
  /** Cỡ chữ chìm, pt (24–160) */
  watermarkSize: number;
  /** Góc nghiêng chữ chìm, độ (-90…90; âm = nghiêng lên phải) */
  watermarkAngle: number;
  /** Logo chìm: mã ảnh đã tải lên (xem questionImageUrl), '' = không in */
  logoId: string;
  /** Vị trí logo trên trang: hàng (t/m/b) + cột (l/c/r), ví dụ 'mc' = chính giữa */
  logoPos: LogoPos;
  /** Bề rộng logo, % khổ giấy (10–90) */
  logoSize: number;
  /** Độ đậm logo, % (3–60) */
  logoOpacity: number;
  /** Mẫu in đang dùng (PAPER_TEMPLATES), 'custom' khi thầy cô đã chỉnh riêng */
  template: string;
  // Dòng thông tin học sinh
  infoName: boolean;
  infoClass: boolean;
  infoSbd: boolean;
  infoRoom: boolean;
  /** Ô chữ ký giám thị 1, 2 (thi tập trung) */
  showProctors: boolean;
  /** Khung điểm: không có / chỉ điểm / điểm + lời phê / điểm bằng số – bằng chữ + chữ ký giám khảo */
  scoreStyle: ScoreStyle;
  /** Phiếu trả lời: không có / ở đầu đề / tờ riêng sau mỗi mã đề */
  answerSheet: AnswerSheetPlace;
  /** Kiểu ô trả lời trắc nghiệm: ô trống để viết chữ cái, hoặc khoanh tròn A B C D */
  bubbleStyle: BubbleStyle;
  /** Phiếu trả lời có thêm bảng Đúng/Sai và dòng trả lời ngắn */
  sheetAllParts: boolean;
  /** Phần tự luận: dòng kẻ chấm / khung trống / làm ra giấy riêng */
  essayStyle: EssayStyle;
  /** Số dòng kẻ (hoặc độ cao khung) cho mỗi 1 điểm của câu tự luận */
  linesPerPoint: number;
  /** Số dòng cố định cho mỗi câu tự luận (0 = tính theo điểm câu × linesPerPoint) */
  essayLines: number;
  /** Số dòng "Trả lời:" cho mỗi câu trả lời ngắn (1–4) */
  shortLines: number;
  /** Dòng kẻ sau câu trả lời ngắn / điền khuyết (làm trực tiếp vào đề) */
  answerLinesShort: boolean;
  /** In kèm trang đáp án – hướng dẫn chấm */
  includeKey: boolean;
  /** Ký duyệt ở trang đáp án */
  showSignatures: boolean;
  signers: [string, string, string];
  /** Chữ ký đặt trên tờ đề (ký trực tiếp hoặc ảnh tải lên), kéo thả được */
  signatures: PaperSignature[];
  fontSize: number;
  endText: string;
  /** Mẫu đề đã dùng để tạo (EXAM_TEMPLATES), '' = tự soạn */
  examTemplate: string;
  /** Chữ đứng trước số câu: "Câu" / "Question" / '' (chỉ in "1.") */
  numberLabel: string;
  /** In số điểm ở tên phần và câu tự luận/Đúng–Sai (đề chứng chỉ quốc tế thường không in) */
  showPoints: boolean;
  /** Mỗi phần đánh số lại từ câu 1 (như đề thi tốt nghiệp THPT từ 2025) */
  restartNumbering: boolean;
  /** Số câu đầu tiên (vd đề TOEIC Reading bắt đầu từ câu 101) */
  startNumber: number;
  /** Kiểu trình bày: đề kiểm tra (đen trắng, tiêu đề trường – đề) hoặc phiếu bài tập (tiêu đề màu, thanh "DẠNG n") */
  paperStyle: PaperStyle;
  /** Dòng phụ dưới tên phiếu bài tập, vd "ÔN TẬP NGỮ PHÁP & TỪ VỰNG CHUYÊN SÂU" */
  subtitle: string;
  /** Kiểu phiếu trả lời tờ riêng: phiếu chung hoặc phiếu tô HSK (答题卡) như kỳ thi thật */
  sheetStyle: SheetStyle;
  /**
   * Định dạng riêng từng chỗ trên tờ đề (sửa trực tiếp): khoá = mã chỗ sửa `data-edit`
   * (L:school, S:<id câu>, Q:<id>:note, Q:<id>:snote = khung chú thích của phần, Q:<id>:prompt, Q:<id>:opt:1…).
   */
  styles: Record<string, EditStyle>;
  /** Định dạng riêng từng chữ trong khung chú thích, theo mã câu */
  noteRuns: Record<string, NoteRuns>;
  /** Khổ giấy và số cột (PAPER_FORMATS) */
  pageFormat: PaperFormatKey;
  /** Kẻ đường dọc giữa các cột (khổ nhiều cột) */
  columnRule: boolean;
  /** Chữ in ở lề trên / lề dưới của mọi trang, '' = không in */
  headerText: string;
  headerAlign: BandAlign;
  footerText: string;
  footerAlign: BandAlign;
  /** Số trang: không in / kiểu ghi; đánh lại từ 1 ở mỗi mã đề, phiếu trả lời, trang đáp án */
  pageNumber: PageNumberStyle;
  pageNumberPos: PageNumberPos;
  /** Căn lề của mọi câu (lời câu, đoạn dẫn, khung chú thích, các ý); định dạng riêng của từng chỗ vẫn đè lên */
  questionAlign: EditAlign;
  /** Căn lề của mọi phương án A B C D */
  optionAlign: EditAlign;
  /** Giãn dòng (1 – 2); 0 = theo kiểu trình bày */
  lineSpacing: number;
  /** Khoảng cách trước mỗi câu, pt */
  questionGap: number;
  /** Phương án thụt vào so với lề, pt */
  optionIndent: number;
  /** Số phương án trên một hàng; 0 = tự xếp theo độ dài */
  optionCols: number;
}

// ───────── Định dạng chung cho mọi câu ─────────

export const LINE_SPACINGS = [0, 1, 1.15, 1.35, 1.5] as const;
export const OPTION_COLS = [0, 1, 2, 4] as const;

export const QUESTION_FORMAT_DEFAULTS = {
  questionAlign: 'left',
  optionAlign: 'left',
  lineSpacing: 0,
  questionGap: 5,
  optionIndent: 12,
  optionCols: 0,
} satisfies Pick<PaperLayout, 'questionAlign' | 'optionAlign' | 'lineSpacing' | 'questionGap' | 'optionIndent' | 'optionCols'>;

/** Kiểu trình bày chuẩn của đề kiểm tra: lời câu căn đều hai bên, phương án căn trái và thụt đều */
export const QUESTION_FORMAT_STANDARD = { ...QUESTION_FORMAT_DEFAULTS, questionAlign: 'justify' } as const;

/** Bỏ một số thuộc tính riêng ở mọi câu (vd căn lề từng câu) để định dạng chung có tác dụng; màu, viền… giữ nguyên. */
export function clearQuestionStyles(styles: Record<string, EditStyle>, fields: (keyof EditStyle)[]): Record<string, EditStyle> {
  const out: Record<string, EditStyle> = {};
  for (const [k, s] of Object.entries(styles)) {
    if (!k.startsWith('Q:')) {
      out[k] = s;
      continue;
    }
    const left = { ...s };
    fields.forEach((f) => delete left[f]);
    if (Object.keys(left).length) out[k] = left;
  }
  return out;
}

// ───────── Đầu trang, chân trang, số trang ─────────

export const BAND_ALIGNS = ['left', 'center', 'right'] as const;
export type BandAlign = (typeof BAND_ALIGNS)[number];
export const PAGE_NUMBER_STYLES = ['none', 'plain', 'page', 'total', 'code'] as const;
export type PageNumberStyle = (typeof PAGE_NUMBER_STYLES)[number];
/** Hàng t (đầu trang) / b (chân trang) + cột l / c / r */
export const PAGE_NUMBER_POSITIONS = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'] as const;
export type PageNumberPos = (typeof PAGE_NUMBER_POSITIONS)[number];
export const BAND_TEXT_MAX = 150;
/** Cỡ chữ (pt) và khoảng cách từ mép giấy tới dòng đầu trang / chân trang (mm); dòng cao BAND_H mm, nằm gọn trong lề 14 mm */
export const BAND_PT = 10;
export const BAND_EDGE = 6;
export const BAND_H = 5;

export const PAGE_BAND_DEFAULTS = {
  headerText: '',
  headerAlign: 'left',
  footerText: '',
  footerAlign: 'left',
  pageNumber: 'none',
  pageNumberPos: 'bc',
} satisfies Pick<PaperLayout, 'headerText' | 'headerAlign' | 'footerText' | 'footerAlign' | 'pageNumber' | 'pageNumberPos'>;

/** Chữ ở ba vị trí trái, giữa, phải của một dòng */
export type Band = [string, string, string];
export interface PageBands {
  header: Band;
  footer: Band;
}

/** Số trang theo kiểu đã chọn. `page`, `total` nhận cả chữ để Word thay bằng trường tự đếm. */
export function pageNumberText(style: PageNumberStyle | undefined, page: number | string, total: number | string, code?: number | null): string {
  if (style === 'plain') return String(page);
  if (style === 'page') return `Trang ${page}`;
  if (style === 'total') return `Trang ${page}/${total}`;
  if (style === 'code') return `${code ? `Mã đề ${code} – ` : ''}Trang ${page}/${total}`;
  return '';
}

/** Nội dung đầu trang, chân trang của một trang; null = không in gì. Số trang trùng chỗ với chữ thì nối sau chữ. */
export function pageBands(layout: Partial<PaperLayout>, page: number | string, total: number | string, code?: number | null): PageBands | null {
  const row = (text: string | undefined, align: BandAlign | undefined): Band => BAND_ALIGNS.map((a) => (a === (align ?? 'left') ? (text ?? '').trim() : '')) as Band;
  const out: PageBands = { header: row(layout.headerText, layout.headerAlign), footer: row(layout.footerText, layout.footerAlign) };
  const no = pageNumberText(layout.pageNumber, page, total, code);
  if (no) {
    const pos = layout.pageNumberPos ?? 'bc';
    const band = pos[0] === 't' ? out.header : out.footer;
    const i = 'lcr'.indexOf(pos[1]);
    band[i] = band[i] ? `${band[i]} – ${no}` : no;
  }
  return [...out.header, ...out.footer].some(Boolean) ? out : null;
}

// ───────── Khổ giấy & số cột ─────────

export const PAPER_FORMAT_KEYS = ['a4p1', 'a4p2', 'a4l2', 'a4l3', 'a3l2', 'a3l3'] as const;
export type PaperFormatKey = (typeof PAPER_FORMAT_KEYS)[number];
/** Lề trên / dưới của mọi khổ giấy (mm) */
export const PAPER_MARGIN_Y = 14;

export interface PaperFormat {
  key: PaperFormatKey;
  name: string;
  desc: string;
  size: 'A4' | 'A3';
  /** Bề rộng, bề cao tờ giấy; lề trái, lề phải; khoảng cách giữa hai cột (mm) */
  w: number;
  h: number;
  left: number;
  right: number;
  cols: number;
  gap: number;
}
export const PAPER_FORMATS: PaperFormat[] = [
  { key: 'a4p1', name: 'A4 dọc', desc: '1 cột — đề thông thường', size: 'A4', w: 210, h: 297, left: 18, right: 14, cols: 1, gap: 0 },
  { key: 'a4p2', name: 'A4 dọc · 2 cột', desc: 'Tiết kiệm giấy, hợp đề trắc nghiệm câu ngắn', size: 'A4', w: 210, h: 297, left: 14, right: 12, cols: 2, gap: 8 },
  { key: 'a4l2', name: 'A4 ngang · 2 cột', desc: 'Hai cột rộng như hai trang sách', size: 'A4', w: 297, h: 210, left: 14, right: 14, cols: 2, gap: 12 },
  { key: 'a4l3', name: 'A4 ngang · 3 cột', desc: 'Gọn nhất, hợp câu ngắn, cỡ chữ 11–12', size: 'A4', w: 297, h: 210, left: 12, right: 12, cols: 3, gap: 9 },
  { key: 'a3l2', name: 'A3 ngang · 2 cột', desc: 'Gấp đôi thành tờ đề, mỗi nửa bằng một trang A4', size: 'A3', w: 420, h: 297, left: 18, right: 18, cols: 2, gap: 28 },
  { key: 'a3l3', name: 'A3 ngang · 3 cột', desc: 'Đề dài nhiều câu trên một tờ lớn', size: 'A3', w: 420, h: 297, left: 14, right: 14, cols: 3, gap: 12 },
];

export type PaperGeometry = PaperFormat & { colW: number; contentH: number };
/** Số đo khổ giấy đang chọn (bố cục cũ chưa có → A4 dọc 1 cột): `colW` = bề rộng một cột chữ, `contentH` = bề cao vùng chữ, mm. */
export function paperGeometry(layout: { pageFormat?: string }): PaperGeometry {
  const f = PAPER_FORMATS.find((x) => x.key === layout.pageFormat) ?? PAPER_FORMATS[0];
  return { ...f, colW: (f.w - f.left - f.right - (f.cols - 1) * f.gap) / f.cols, contentH: f.h - 2 * PAPER_MARGIN_Y };
}

// ───────── Chữ ký trên tờ đề ─────────

/** Bề rộng vùng chữ của tờ A4 (mm): lề trái 18, lề phải 14 */
export const PAPER_CONTENT_MM = 178;
export const MAX_SIGNATURES = 6;
/** Bề rộng chữ ký cho phép (mm) */
export const SIGNATURE_W = { min: 15, max: 120, initial: 45 } as const;

/**
 * Một chữ ký trên tờ đề. Vị trí tính từ một "mốc" trong nội dung chứ không từ mép trang,
 * nên bản in, PDF, Word ngắt trang khác nhau chữ ký vẫn nằm đúng cạnh câu / mục đã đặt.
 */
export interface PaperSignature {
  id: string;
  /** Ảnh chữ ký nền trong suốt (xem questionImageUrl) */
  fileId: string;
  /** Tên in dưới chữ ký, '' = không in */
  name: string;
  /** Bề rộng ảnh, mm */
  w: number;
  /** Cao / rộng của ảnh */
  ratio: number;
  /** Mốc: top (đầu đề), q:<id câu>, end (cuối đề), kt (đầu trang đáp án), ks (hàng ký duyệt) */
  at: string;
  /** Khoảng cách từ mốc, mm */
  x: number;
  y: number;
}

const SIG_AT = /^(top|end|kt|ks|q:.{1,60})$/;
const clampMm = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n)) * 10) / 10 : min;
};

export function normalizeSignatures(v: unknown): PaperSignature[] {
  if (!Array.isArray(v)) return [];
  const out: PaperSignature[] = [];
  for (const raw of v) {
    if (out.length >= MAX_SIGNATURES) break;
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Partial<PaperSignature>;
    if (!isFileId(r.fileId) || typeof r.id !== 'string' || !r.id || r.id.length > 40 || out.some((s) => s.id === r.id)) continue;
    const ratio = Number(r.ratio);
    const w = clampMm(r.w, SIGNATURE_W.min, SIGNATURE_W.max);
    out.push({
      id: r.id,
      fileId: r.fileId,
      name: typeof r.name === 'string' ? r.name.replace(/\s+/g, ' ').slice(0, 80) : '',
      w,
      ratio: Number.isFinite(ratio) ? Math.min(3, Math.max(0.05, ratio)) : 0.4,
      at: typeof r.at === 'string' && SIG_AT.test(r.at) ? r.at : 'end',
      x: clampMm(r.x, 0, PAPER_CONTENT_MM - w),
      y: clampMm(r.y, 0, 280),
    });
  }
  return out;
}

/** Bỏ chữ ký khỏi bố cục (đề chép sang giáo viên khác không được mang theo chữ ký của người soạn). */
export function withoutSignatures<T>(layout: T): T {
  if (!layout || typeof layout !== 'object' || !('signatures' in layout)) return layout;
  const copy = { ...layout } as Record<string, unknown>;
  delete copy.signatures;
  return copy as T;
}

// ───────── Định dạng từng chỗ trên tờ đề ─────────

/** Kiểu viền khung: không viền / mảnh / đậm / nét đứt / chấm / viền đôi */
export const EDIT_BORDERS = ['none', 'thin', 'thick', 'dashed', 'dotted', 'double'] as const;
export type EditBorder = (typeof EDIT_BORDERS)[number];
export const EDIT_BORDER_LABELS: Record<EditBorder, string> = { none: 'Không viền', thin: 'Mảnh', thick: 'Đậm', dashed: 'Nét đứt', dotted: 'Chấm', double: 'Viền đôi' };
export const EDIT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type EditAlign = (typeof EDIT_ALIGNS)[number];

/** Phông chữ chọn được (có sẵn trên Windows/Word; chữ Hán dùng KaiTi, SimSun, Microsoft YaHei). */
export const EDIT_FONTS: { key: string; name: string; css: string }[] = [
  { key: 'times', name: 'Times New Roman', css: '"Times New Roman", Times, serif' },
  { key: 'arial', name: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { key: 'calibri', name: 'Calibri', css: 'Calibri, Carlito, sans-serif' },
  { key: 'cambria', name: 'Cambria', css: 'Cambria, Caladea, serif' },
  { key: 'tahoma', name: 'Tahoma', css: 'Tahoma, Verdana, sans-serif' },
  { key: 'verdana', name: 'Verdana', css: 'Verdana, sans-serif' },
  { key: 'georgia', name: 'Georgia', css: 'Georgia, serif' },
  { key: 'segoe', name: 'Segoe UI', css: '"Segoe UI", Arial, sans-serif' },
  { key: 'courier', name: 'Courier New', css: '"Courier New", Courier, monospace' },
  { key: 'kaiti', name: 'KaiTi 楷体', css: 'KaiTi, STKaiti, "楷体", serif' },
  { key: 'simsun', name: 'SimSun 宋体', css: 'SimSun, "宋体", serif' },
  { key: 'yahei', name: 'Microsoft YaHei 微软雅黑', css: '"Microsoft YaHei", "微软雅黑", "PingFang SC", sans-serif' },
];
export const EDIT_SIZES = [9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40] as const;

export interface EditStyle {
  /** màu chữ #rrggbb */
  color?: string;
  /** màu nền / tô khung #rrggbb */
  bg?: string;
  /** màu viền #rrggbb */
  borderColor?: string;
  border?: EditBorder;
  /** khoá trong EDIT_FONTS */
  font?: string;
  /** cỡ chữ, pt (8–40) */
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: EditAlign;
}

const HEX = /^#[0-9a-f]{6}$/i;
/** Đủ cho đề 1.000 câu định dạng hàng loạt (dòng câu + phương án + khung…) */
const MAX_STYLES = 20000;

/** Làm sạch một định dạng; trả null nếu rỗng. */
export function normalizeEditStyle(v: unknown): EditStyle | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const s: EditStyle = {};
  for (const k of ['color', 'bg', 'borderColor'] as const) if (typeof r[k] === 'string' && HEX.test(r[k] as string)) s[k] = (r[k] as string).toLowerCase();
  if (EDIT_BORDERS.includes(r.border as EditBorder)) s.border = r.border as EditBorder;
  if (typeof r.font === 'string' && EDIT_FONTS.some((f) => f.key === r.font)) s.font = r.font;
  const size = Number(r.size);
  if (r.size !== undefined && Number.isFinite(size)) s.size = Math.min(40, Math.max(8, Math.round(size * 2) / 2));
  for (const k of ['bold', 'italic', 'underline'] as const) if (typeof r[k] === 'boolean') s[k] = r[k] as boolean;
  if (EDIT_ALIGNS.includes(r.align as EditAlign)) s.align = r.align as EditAlign;
  return Object.keys(s).length ? s : null;
}

export function normalizeEditStyles(v: unknown): Record<string, EditStyle> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, EditStyle> = {};
  for (const [k, raw] of Object.entries(v).slice(0, MAX_STYLES)) {
    if (k.length > 90 || !/^[LSQ]:/.test(k)) continue;
    const s = normalizeEditStyle(raw);
    if (s) out[k] = s;
  }
  return out;
}

const BORDER_CSS: Record<EditBorder, (c: string) => string> = {
  none: () => 'none',
  thin: (c) => `1px solid ${c}`,
  thick: (c) => `2.25px solid ${c}`,
  dashed: (c) => `1px dashed ${c}`,
  dotted: (c) => `1.5px dotted ${c}`,
  double: (c) => `3px double ${c}`,
};

/**
 * CSS (tên thuộc tính kiểu React) của một định dạng — dùng chung cho xem trước, in, PDF và Word.
 * Viền: chọn màu viền mà chưa chọn kiểu → giữ kiểu viền sẵn có, chỉ đổi màu.
 */
export function editStyleCss(s: EditStyle | undefined): Record<string, string> {
  if (!s) return {};
  const css: Record<string, string> = {};
  if (s.color) css.color = s.color;
  if (s.bg) css.backgroundColor = s.bg;
  if (s.border) css.border = BORDER_CSS[s.border](s.borderColor ?? '#000000');
  else if (s.borderColor) css.borderColor = s.borderColor;
  if (s.font) css.fontFamily = EDIT_FONTS.find((f) => f.key === s.font)?.css ?? '';
  if (s.size) css.fontSize = `${s.size}pt`;
  if (s.bold !== undefined) css.fontWeight = s.bold ? 'bold' : 'normal';
  if (s.italic !== undefined) css.fontStyle = s.italic ? 'italic' : 'normal';
  if (s.underline !== undefined) css.textDecoration = s.underline ? 'underline' : 'none';
  if (s.align) css.textAlign = s.align;
  return css;
}

/** Định dạng có tô nền hoặc viền (chữ ngắn trên một dòng cần thêm khoảng đệm cho đẹp). */
export const editStyleBoxed = (s: EditStyle | undefined) => !!s && (!!s.bg || (!!s.border && s.border !== 'none'));

export const LOGO_POSITIONS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'] as const;
export type LogoPos = (typeof LOGO_POSITIONS)[number];
export const LOGO_POS_LABELS: Record<LogoPos, string> = {
  tl: 'Góc trên trái',
  tc: 'Giữa phía trên',
  tr: 'Góc trên phải',
  ml: 'Giữa bên trái',
  mc: 'Chính giữa trang',
  mr: 'Giữa bên phải',
  bl: 'Góc dưới trái',
  bc: 'Giữa phía dưới',
  br: 'Góc dưới phải',
};

export const SCORE_STYLES = ['none', 'score', 'scoreComment', 'scoreWords'] as const;
export type ScoreStyle = (typeof SCORE_STYLES)[number];
export const SCORE_STYLE_LABELS: Record<ScoreStyle, string> = {
  none: 'Không có khung điểm',
  score: 'Chỉ ô điểm',
  scoreComment: 'Ô điểm + lời phê',
  scoreWords: 'Điểm bằng số, bằng chữ + chữ ký giám khảo',
};
export const ANSWER_SHEET_PLACES = ['none', 'top', 'separate'] as const;
export type AnswerSheetPlace = (typeof ANSWER_SHEET_PLACES)[number];
export const ANSWER_SHEET_LABELS: Record<AnswerSheetPlace, string> = {
  none: 'Không có — làm trực tiếp lên đề',
  top: 'Khung trả lời ở đầu đề',
  separate: 'Phiếu trả lời in tờ riêng',
};
export const BUBBLE_STYLES = ['boxes', 'bubbles'] as const;
export type BubbleStyle = (typeof BUBBLE_STYLES)[number];
export const BUBBLE_STYLE_LABELS: Record<BubbleStyle, string> = { boxes: 'Ô trống — học sinh viết chữ cái', bubbles: 'Khoanh tròn / tô A B C D' };
export const ESSAY_STYLES = ['lines', 'box', 'none'] as const;
export type EssayStyle = (typeof ESSAY_STYLES)[number];
export const ESSAY_STYLE_LABELS: Record<EssayStyle, string> = { lines: 'Dòng kẻ chấm để viết', box: 'Khung trống để viết', none: 'Không chừa chỗ — làm ra giấy riêng' };
export const PAPER_STYLES = ['exam', 'worksheet'] as const;
export type PaperStyle = (typeof PAPER_STYLES)[number];
export const PAPER_STYLE_LABELS: Record<PaperStyle, string> = {
  exam: 'Đề kiểm tra — tiêu đề trường / tên đề, đen trắng',
  worksheet: 'Phiếu bài tập — tiêu đề màu, thanh "DẠNG 1, 2…", đáp án & giải thích cuối phiếu',
};
export const SHEET_STYLES = ['standard', 'hsk'] as const;
export type SheetStyle = (typeof SHEET_STYLES)[number];
export const SHEET_STYLE_LABELS: Record<SheetStyle, string> = {
  standard: 'Phiếu trả lời chung (khoanh / ghi đáp án)',
  hsk: 'Phiếu tô HSK 答题卡 — giống phiếu thi HSK thật: lưới số báo danh, [A] [B] [C], [√] [×]',
};

/** Mẫu in có sẵn: chọn một mẫu là đặt sẵn mọi tuỳ chọn trình bày, sau đó vẫn chỉnh từng mục được. */
export const PAPER_TEMPLATES: { key: string; name: string; desc: string; patch: Partial<PaperLayout> }[] = [
  {
    key: 'standard',
    name: 'Đề kiểm tra chuẩn',
    desc: 'Ô mã đề; họ tên – lớp – SBD, ô điểm và lời phê, làm bài trực tiếp trên đề',
    patch: { showCode: true, infoName: true, infoClass: true, infoSbd: true, infoRoom: false, showProctors: false, scoreStyle: 'scoreComment', answerSheet: 'none', essayStyle: 'lines', answerLinesShort: true },
  },
  {
    key: 'answerTop',
    name: 'Có khung trả lời trắc nghiệm',
    desc: 'Ô mã đề; bảng ô đáp án ở đầu đề cho học sinh điền, có điểm và lời phê',
    patch: { showCode: true, infoName: true, infoClass: true, infoSbd: false, infoRoom: false, showProctors: false, scoreStyle: 'scoreComment', answerSheet: 'top', bubbleStyle: 'boxes', sheetAllParts: true, essayStyle: 'lines', answerLinesShort: false },
  },
  {
    key: 'separateSheet',
    name: 'Đề + phiếu trả lời riêng',
    desc: '2 mã đề; học sinh tô/khoanh đáp án và ghi mã đề trên phiếu trả lời in tờ riêng',
    patch: { showCode: true, versions: 2, infoName: true, infoClass: true, infoSbd: true, infoRoom: false, showProctors: false, scoreStyle: 'scoreComment', answerSheet: 'separate', bubbleStyle: 'bubbles', sheetAllParts: true, essayStyle: 'none', answerLinesShort: false },
  },
  {
    key: 'simple',
    name: 'Đề gọn',
    desc: 'Chỉ họ tên và lớp — không mã đề, khung điểm, lời phê, số báo danh',
    patch: { showCode: false, versions: 1, infoName: true, infoClass: true, infoSbd: false, infoRoom: false, showProctors: false, scoreStyle: 'none', answerSheet: 'none', essayStyle: 'lines', answerLinesShort: true },
  },
  {
    key: 'worksheet',
    name: 'Phiếu bài tập / ôn tập',
    desc: 'Không thông tin thi, không khung điểm, không đáp án kèm theo',
    patch: { showCode: false, versions: 1, infoName: true, infoClass: true, infoSbd: false, infoRoom: false, showProctors: false, scoreStyle: 'none', answerSheet: 'none', essayStyle: 'lines', answerLinesShort: true, includeKey: false, note: '' },
  },
  {
    key: 'formal',
    name: 'Đề thi tập trung',
    desc: '2 mã đề, SBD, phòng thi, chữ ký giám thị; điểm bằng số – bằng chữ, chữ ký giám khảo',
    patch: { showCode: true, infoName: true, infoClass: true, infoSbd: true, infoRoom: true, showProctors: true, scoreStyle: 'scoreWords', answerSheet: 'none', essayStyle: 'lines', answerLinesShort: true, versions: 2 },
  },
];

const KIND_EXAM_NAME: Record<string, string> = {
  TX: 'KIỂM TRA THƯỜNG XUYÊN',
  GK: 'ĐỀ KIỂM TRA GIỮA HỌC KỲ',
  CK: 'ĐỀ KIỂM TRA CUỐI HỌC KỲ',
  OTHER: 'ĐỀ KIỂM TRA',
};

export function defaultPaperLayout(ctx: { school?: string | null; schoolYear?: string | null; subject?: string | null; gradeLevel?: number | null; kind?: string | null; termName?: string | null; timeLimitMinutes?: number | null }): PaperLayout {
  const term = ctx.termName ? ` ${ctx.termName.replace(/^học kỳ\s*/i, '').toUpperCase()}` : '';
  const kind = ctx.kind ?? 'TX';
  return {
    agency: '',
    school: (ctx.school ?? '').toUpperCase(),
    examName: KIND_EXAM_NAME[kind] + (kind === 'GK' || kind === 'CK' ? term : ''),
    subject: ctx.subject ?? 'Tin học',
    gradeLabel: ctx.gradeLevel ? `Lớp ${ctx.gradeLevel}` : '',
    schoolYear: (ctx.schoolYear ?? '').replace(/\s*-\s*/, ' – '),
    duration: `${ctx.timeLimitMinutes ?? (kind === 'TX' ? 15 : 45)} phút`,
    note: '(Không kể thời gian phát đề)',
    versions: 1,
    codes: [],
    printCodes: [],
    firstCode: 101,
    showCode: false,
    watermark: '',
    watermarkOpacity: 10,
    watermarkSize: 64,
    watermarkAngle: -35,
    logoId: '',
    logoPos: 'mc',
    logoSize: 45,
    logoOpacity: 10,
    template: 'standard',
    infoName: true,
    infoClass: true,
    infoSbd: true,
    infoRoom: false,
    showProctors: false,
    scoreStyle: 'scoreComment',
    answerSheet: 'none',
    bubbleStyle: 'boxes',
    sheetAllParts: true,
    essayStyle: 'lines',
    linesPerPoint: 3,
    essayLines: 10,
    shortLines: 1,
    answerLinesShort: true,
    includeKey: true,
    showSignatures: true,
    signers: ['Người ra đề', 'Tổ trưởng chuyên môn', 'Duyệt của BGH'],
    signatures: [],
    fontSize: 13,
    endText: '------------- HẾT -------------',
    examTemplate: '',
    numberLabel: 'Câu',
    showPoints: true,
    restartNumbering: false,
    startNumber: 1,
    paperStyle: 'exam',
    subtitle: '',
    sheetStyle: 'standard',
    styles: {},
    noteRuns: {},
    pageFormat: 'a4p1',
    columnRule: true,
    ...PAGE_BAND_DEFAULTS,
    ...QUESTION_FORMAT_DEFAULTS,
  };
}

/** Ghép bố cục đã lưu với mặc định (bố cục cũ thiếu trường mới vẫn dùng được). */
export function normalizePaperLayout(saved: unknown, defaults: PaperLayout): PaperLayout {
  const s = { ...((saved && typeof saved === 'object' ? saved : {}) as Partial<PaperLayout> & Record<string, unknown>) };
  // Chuyển bố cục kiểu cũ (showStudentInfo / showScoreBox / showAnswerGrid) sang tuỳ chọn mới
  if (s.showStudentInfo === false && s.infoName === undefined) Object.assign(s, { infoName: false, infoClass: false, infoSbd: false });
  if (s.showScoreBox === false && s.scoreStyle === undefined) s.scoreStyle = 'none';
  if (s.showAnswerGrid === true && s.answerSheet === undefined) s.answerSheet = 'top';
  if (s.linesPerPoint === 0 && s.essayStyle === undefined) s.essayStyle = 'none';
  const out = { ...defaults };
  for (const k of Object.keys(defaults) as (keyof PaperLayout)[]) {
    const v = s[k];
    if (v === undefined || v === null) continue;
    if (typeof defaults[k] === typeof v || (k === 'signers' && Array.isArray(v))) (out as Record<string, unknown>)[k] = v;
  }
  out.versions = Math.min(4, Math.max(1, Math.round(out.versions)));
  out.codes = normalizeCodes(out.codes);
  out.printCodes = Array.isArray(out.printCodes) ? [...new Set(out.printCodes.filter((n) => out.codes.some((c) => c.code === n)))] : [];
  out.fontSize = Math.min(15, Math.max(11, Math.round(out.fontSize)));
  out.linesPerPoint = Math.min(10, Math.max(0, Math.round(out.linesPerPoint)));
  out.essayLines = Math.min(60, Math.max(0, Math.round(out.essayLines)));
  out.shortLines = Math.min(4, Math.max(1, Math.round(out.shortLines)));
  out.watermark = out.watermark.split('\n').slice(0, 5).join('\n').slice(0, 200);
  out.watermarkAngle = Math.min(90, Math.max(-90, Math.round(out.watermarkAngle)));
  if (out.logoId && !isFileId(out.logoId)) out.logoId = '';
  if (!LOGO_POSITIONS.includes(out.logoPos)) out.logoPos = defaults.logoPos;
  out.logoSize = Math.min(90, Math.max(10, Math.round(out.logoSize)));
  out.logoOpacity = Math.min(60, Math.max(3, Math.round(out.logoOpacity)));
  out.watermarkOpacity = Math.min(40, Math.max(3, Math.round(out.watermarkOpacity)));
  out.watermarkSize = Math.min(160, Math.max(24, Math.round(out.watermarkSize)));
  out.firstCode = Math.min(9990, Math.max(1, Math.round(out.firstCode)));
  if (!Array.isArray(out.signers) || out.signers.length !== 3) out.signers = defaults.signers;
  out.signatures = normalizeSignatures(s.signatures);
  out.numberLabel = out.numberLabel.trim().slice(0, 20);
  out.examTemplate = out.examTemplate.slice(0, 40);
  out.startNumber = Math.min(999, Math.max(1, Math.round(out.startNumber) || 1));
  if (!SCORE_STYLES.includes(out.scoreStyle)) out.scoreStyle = defaults.scoreStyle;
  if (!ANSWER_SHEET_PLACES.includes(out.answerSheet)) out.answerSheet = defaults.answerSheet;
  if (!BUBBLE_STYLES.includes(out.bubbleStyle)) out.bubbleStyle = defaults.bubbleStyle;
  if (!ESSAY_STYLES.includes(out.essayStyle)) out.essayStyle = defaults.essayStyle;
  if (!PAPER_STYLES.includes(out.paperStyle)) out.paperStyle = defaults.paperStyle;
  // Đề HSK tạo trước khi có phiếu 答题卡: mặc định dùng phiếu HSK
  if (s.sheetStyle === undefined && /^hsk\d$/.test(out.examTemplate)) out.sheetStyle = 'hsk';
  if (!SHEET_STYLES.includes(out.sheetStyle)) out.sheetStyle = defaults.sheetStyle;
  if (!PAPER_FORMAT_KEYS.includes(out.pageFormat)) out.pageFormat = 'a4p1';
  for (const k of ['headerText', 'footerText'] as const) out[k] = out[k].replace(/\s+/g, ' ').slice(0, BAND_TEXT_MAX);
  for (const k of ['headerAlign', 'footerAlign'] as const) if (!BAND_ALIGNS.includes(out[k])) out[k] = defaults[k];
  if (!PAGE_NUMBER_STYLES.includes(out.pageNumber)) out.pageNumber = defaults.pageNumber;
  if (!PAGE_NUMBER_POSITIONS.includes(out.pageNumberPos)) out.pageNumberPos = defaults.pageNumberPos;
  for (const k of ['questionAlign', 'optionAlign'] as const) if (!EDIT_ALIGNS.includes(out[k])) out[k] = defaults[k];
  out.lineSpacing = out.lineSpacing ? Math.min(2, Math.max(1, out.lineSpacing)) : 0;
  out.questionGap = Math.min(30, Math.max(0, Math.round(out.questionGap)));
  out.optionIndent = Math.min(40, Math.max(0, Math.round(out.optionIndent)));
  if (!(OPTION_COLS as readonly number[]).includes(out.optionCols)) out.optionCols = 0;
  out.subtitle = out.subtitle.slice(0, 200);
  out.styles = normalizeEditStyles(s.styles);
  out.noteRuns = normalizeNoteRuns(s.noteRuns, normalizeEditStyle);
  return out;
}

/** Áp một mẫu in lên bố cục hiện tại (giữ tên trường, tên đề… thầy cô đã sửa). */
export function applyPaperTemplate(layout: PaperLayout, key: string): PaperLayout {
  const t = PAPER_TEMPLATES.find((x) => x.key === key);
  return t ? { ...layout, ...t.patch, template: key } : layout;
}

export function validatePaperLayout(v: unknown): string[] {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return ['Bố cục đề không hợp lệ'];
  const errors: string[] = [];
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (k === 'codes') {
      errors.push(...validateCodes(val));
      continue;
    }
    if (k === 'styles') {
      if (!val || typeof val !== 'object' || Array.isArray(val) || Object.keys(val).length > MAX_STYLES || Object.keys(val).some((x) => x.length > 90)) errors.push('Định dạng tờ đề không hợp lệ');
      else if (Object.values(val).some((x) => !x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).length > 12)) errors.push('Định dạng tờ đề không hợp lệ');
      continue;
    }
    if (k === 'noteRuns') {
      if (!validNoteRuns(val)) errors.push('Định dạng khung chú thích không hợp lệ');
      continue;
    }
    if (k === 'signatures') {
      if (!Array.isArray(val) || val.length > MAX_SIGNATURES || normalizeSignatures(val).length !== val.length) errors.push('Chữ ký trên đề không hợp lệ');
      continue;
    }
    if (k === 'printCodes') {
      if (!Array.isArray(val) || val.length > MAX_CODES || val.some((n) => !Number.isInteger(n))) errors.push('Danh sách mã đề cần in không hợp lệ');
      continue;
    }
    if (typeof val === 'string' && val.length > 300) errors.push(`Trường "${k}" quá dài`);
    if (Array.isArray(val) && (val.length > 3 || val.some((x) => typeof x !== 'string' || x.length > 100))) errors.push(`Trường "${k}" không hợp lệ`);
  }
  return errors;
}

// ───────── Chia phần đề ─────────

export interface ExamPart {
  key: 'CHOICE' | 'TRUE_FALSE' | 'SHORT' | 'ESSAY';
  title: string;
  hint: string;
  questions: AssessmentQuestion[];
  points: number;
}

const PART_OF: Record<AssessmentQuestionType, ExamPart['key']> = {
  SINGLE_CHOICE: 'CHOICE',
  MULTIPLE_CHOICE: 'CHOICE',
  TRUE_FALSE: 'TRUE_FALSE',
  FILL_BLANK: 'SHORT',
  SHORT_ANSWER: 'SHORT',
  ESSAY: 'ESSAY',
};

const PART_INFO: Record<ExamPart['key'], { title: string; hint: string }> = {
  CHOICE: { title: 'TRẮC NGHIỆM NHIỀU LỰA CHỌN', hint: 'Học sinh khoanh tròn vào chữ cái đứng trước câu trả lời đúng.' },
  TRUE_FALSE: { title: 'TRẮC NGHIỆM ĐÚNG – SAI', hint: 'Trong mỗi ý a), b), c), d) ở mỗi câu, học sinh chọn Đúng (Đ) hoặc Sai (S).' },
  SHORT: { title: 'TRẢ LỜI NGẮN', hint: 'Học sinh viết câu trả lời vào chỗ trống.' },
  ESSAY: { title: 'TỰ LUẬN', hint: '' },
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];

export function examParts(questions: AssessmentQuestion[]): (ExamPart & { roman: string })[] {
  const order: ExamPart['key'][] = ['CHOICE', 'TRUE_FALSE', 'SHORT', 'ESSAY'];
  return order
    .map((key) => {
      const qs = questions.filter((q) => PART_OF[q.type] === key);
      return { key, ...PART_INFO[key], questions: qs, points: Math.round(qs.reduce((t, q) => t + q.points, 0) * 100) / 100 };
    })
    .filter((p) => p.questions.length)
    .map((p, i) => ({ ...p, roman: ROMAN[i] }));
}

/** Một phần khi in đề: theo dạng câu (đề thường) hoặc theo tên phần (đề tạo từ mẫu). */
export interface ExamGroup {
  id: string;
  /** Dạng câu chung của phần (đề thường); null = phần theo mẫu, có thể trộn dạng */
  kind: PartKey | null;
  title: string;
  hint: string;
  roman: string;
  questions: AssessmentQuestion[];
  points: number;
}

/**
 * Chia phần để in: đề có tên phần → mỗi dãy câu liền nhau cùng tên là một phần, giữ nguyên thứ tự;
 * đề thường → gom theo dạng câu (trắc nghiệm, Đúng–Sai, trả lời ngắn, tự luận).
 */
export function examGroups(questions: AssessmentQuestion[]): ExamGroup[] {
  if (!isSectioned(questions)) return examParts(questions).map((p) => ({ id: p.key, kind: p.key, title: p.title, hint: p.hint, roman: p.roman, questions: p.questions, points: p.points }));
  const groups: ExamGroup[] = [];
  for (const q of questions) {
    const title = q.section?.trim() ?? '';
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.questions.push(q);
    else groups.push({ id: `g${groups.length}`, kind: null, title, hint: '', roman: ROMAN[groups.length] ?? String(groups.length + 1), questions: [q], points: 0 });
  }
  for (const g of groups) g.points = Math.round(g.questions.reduce((t, q) => t + q.points, 0) * 100) / 100;
  return groups;
}

/** Số thứ tự in của từng câu (theo mã câu): liên tục cả đề, hoặc đánh lại từ 1 ở mỗi phần. */
export function questionNumbers(questions: AssessmentQuestion[], restart = false, start = 1): Map<string, number> {
  const out = new Map<string, number>();
  let no = start - 1;
  for (const g of examGroups(questions)) {
    if (restart) no = start - 1;
    for (const q of g.questions) out.set(q.id, ++no);
  }
  return out;
}

/** Đảo phương án của một câu trắc nghiệm (trừ kiểu "Cả A và B", "Tất cả đều đúng", phương án chỉ là chữ cái). */
function shuffleOptionsOf(q: AssessmentQuestion, s: string): AssessmentQuestion {
  const order = optionOrder(q, s);
  return order ? permuteOptions(q, order) : q;
}

/** Thứ tự phương án sau khi trộn (vị trí mới k hiện phương án gốc order[k]); null = câu không trộn phương án. */
export function optionOrder(q: AssessmentQuestion, s: string): number[] | null {
  if (q.type !== 'SINGLE_CHOICE' && q.type !== 'MULTIPLE_CHOICE') return null;
  if (q.options.some((o) => /(cả|tất cả).*(đúng|sai|trên)|^(a|b|c) và (b|c|d)|^(all|none|both) of|not given/i.test(o))) return null;
  if (lettersOnly(q.options) || q.options.every((o) => FIXED_OPTION.test(o.trim()))) return null;
  return seededShuffle(
    q.options.map((_, i) => i),
    `${s}:${q.id}`,
  );
}

/** Áp thứ tự phương án cho một câu trắc nghiệm (đáp án ánh xạ theo). Thứ tự không hợp lệ → giữ nguyên. */
export function permuteOptions(q: AssessmentQuestion, order: number[]): AssessmentQuestion {
  if (q.type !== 'SINGLE_CHOICE' && q.type !== 'MULTIPLE_CHOICE') return q;
  if (order.length !== q.options.length || new Set(order).size !== order.length || order.some((i) => !Number.isInteger(i) || i < 0 || i >= order.length)) return q;
  const options = order.map((i) => q.options[i]);
  const optionImages = q.optionImages ? order.map((i) => q.optionImages?.[i] ?? null) : undefined;
  if (q.type === 'SINGLE_CHOICE') return { ...q, options, optionImages, answer: order.indexOf(q.answer) };
  return { ...q, options, optionImages, answers: q.answers.map((a) => order.indexOf(a)).sort((a, b) => a - b) };
}

/** Phương án cố định theo thứ tự quen thuộc: TRUE/FALSE/NOT GIVEN, YES/NO, √/×, Đúng/Sai, số La Mã i–x. */
const FIXED_OPTION = /^(true|false|not given|yes|no|√|×|đúng|sai|x{0,1}(i{1,3}|iv|v|vi{1,3}|ix|x))$/i;

/** Phương án chỉ là chữ cái A, B, C… (câu nghe / chọn tranh — nội dung nằm ở băng nghe hoặc tranh). */
export function lettersOnly(options: string[]): boolean {
  return options.length > 0 && options.every((o, i) => o.trim().replace(/[().]/g, '').toUpperCase() === String.fromCharCode(65 + i));
}

/**
 * Tạo một mã đề: mã đầu (index 0) giữ nguyên; các mã sau đảo thứ tự câu trong từng phần
 * và đảo phương án trắc nghiệm (đáp án được ánh xạ lại tương ứng).
 * Đề chia phần theo mẫu / có bài đọc dùng chung: giữ thứ tự câu, chỉ đảo phương án.
 */
export function examVersion(questions: AssessmentQuestion[], index: number, seed: string): AssessmentQuestion[] {
  if (index === 0) return questions;
  const s = `${seed}:${index}`;
  if (isSectioned(questions)) return questions.map((q) => shuffleOptionsOf(q, s));
  const parts = examParts(questions);
  return parts.flatMap((p) => seededShuffle(p.questions, `${s}:${p.key}`).map((q) => shuffleOptionsOf(q, s)));
}

// Độ rộng ký tự của Times New Roman (phần nghìn em) — để ước lượng phương án có vừa một cột hay không.
const TIMES_UPPER = [722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611];
const TIMES_LOWER = [444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444];
const TIMES_PUNCT: Record<string, number> = {
  ' ': 250, '.': 250, ',': 250, ':': 278, ';': 278, '(': 333, ')': 333, '[': 333, ']': 333, '{': 480, '}': 480,
  '=': 564, '+': 564, '<': 564, '>': 564, '-': 333, '–': 500, '—': 1000, '/': 278, '\\': 278, '"': 408, "'": 180,
  '%': 833, '&': 778, '*': 500, '_': 500, '#': 500, '$': 500, '@': 921, '!': 333, '?': 444, '^': 469, '|': 200, '…': 1000,
};

/** Độ rộng ước lượng của chuỗi (đơn vị em) khi in bằng Times New Roman. */
export function textWidthEm(text: string): number {
  // Bỏ dấu tiếng Việt: chữ có dấu rộng bằng chữ gốc
  const base = text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  let w = 0;
  for (const ch of base) {
    const c = ch.charCodeAt(0);
    if (c >= 65 && c <= 90) w += TIMES_UPPER[c - 65];
    else if (c >= 97 && c <= 122) w += TIMES_LOWER[c - 97];
    else if (c >= 48 && c <= 57) w += 500;
    else if (ch in TIMES_PUNCT) w += TIMES_PUNCT[ch];
    else if (c > 0x2e80) w += 1000; // chữ CJK, biểu tượng rộng
    else w += 500;
  }
  return w / 1000;
}

/**
 * Cách xếp phương án: 4 cột nếu mọi phương án vừa 1/4 dòng, 2 cột nếu vừa nửa dòng, còn lại 1 cột.
 * Tính theo độ rộng thật (chữ in hoa, số, ký hiệu rộng hơn chữ thường) và cỡ chữ của đề,
 * để công thức như "=AVERAGE(F2:F40)" không bị đẩy xuống dòng dưới chữ "A.".
 * Vùng chữ A4 ≈ 178 mm ≈ 504 pt (`widthPt`, nhỏ hơn khi in nhiều cột); mỗi ô trừ 15 pt lề và ~1,3 em cho "A. ".
 */
export function optionColumns(options: string[], hasImages = false, fontSize = 13, widthPt = 504): 1 | 2 | 4 {
  if (hasImages) return options.length > 2 && widthPt >= 330 ? 4 : 2;
  const fits = (cols: number) => {
    const budget = (widthPt / cols - 15) / fontSize - 1.3; // em còn lại cho nội dung
    return options.every((o) => !o.includes('\n') && textWidthEm(o.trim()) <= budget * 0.95);
  };
  if (fits(4)) return 4;
  if (fits(2)) return 2;
  return 1;
}

/** Đoạn điền khuyết khi in: thay [đáp án] bằng chỗ chấm có đánh số. */
export function blankText(text: string): string {
  const { parts, answers } = parseBlanks(text);
  return parts.map((p, i) => p + (i < answers.length ? `(${i + 1})………………` : '')).join('');
}

// ───────── Tự chia điểm cho đủ thang ─────────

export type PartKey = ExamPart['key'];
export const PART_KEYS: PartKey[] = ['CHOICE', 'TRUE_FALSE', 'SHORT', 'ESSAY'];
export const PART_NAMES: Record<PartKey, string> = {
  CHOICE: 'Trắc nghiệm nhiều lựa chọn',
  TRUE_FALSE: 'Trắc nghiệm Đúng – Sai',
  SHORT: 'Trả lời ngắn / điền khuyết',
  ESSAY: 'Tự luận',
};
export function partOf(type: AssessmentQuestionType): PartKey {
  return PART_OF[type];
}

/**
 * auto  — tự tính từ số điểm còn lại;
 * each  — mỗi câu `value` điểm;
 * total — cả phần `value` điểm (chia đều cho các câu trong phần);
 * keep  — giữ nguyên điểm từng câu đang có.
 */
export type PartPointMode = 'auto' | 'each' | 'total' | 'keep';
export interface PartPointPlan {
  mode: PartPointMode;
  value?: number;
}

/**
 * Trọng số gợi ý khi tự tính (theo cấu trúc đề phổ biến: trắc nghiệm 0,25đ/câu,
 * Đúng–Sai 1đ/câu, trả lời ngắn 0,5đ/câu, tự luận nặng nhất).
 */
export const PART_WEIGHTS: Record<PartKey, number> = { CHOICE: 1, TRUE_FALSE: 4, SHORT: 2, ESSAY: 6 };

export interface PointPlanResult {
  /** Điểm mới của từng câu (theo id) */
  points: Record<string, number>;
  parts: { key: PartKey; count: number; mode: PartPointMode; total: number; min: number; max: number }[];
  total: number;
  /** Lỗi chặn áp dụng */
  error: string | null;
  /** Cảnh báo (vẫn áp dụng được) */
  warning: string | null;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Chia `amount` điểm cho các câu theo trọng số, mỗi câu là bội số của `step` (0,25 điểm),
 * tổng đúng bằng `amount`. Phần lẻ ưu tiên cộng cho câu có phần dư lớn hơn, rồi câu ở cuối (thường khó hơn).
 */
export function splitPoints(weights: number[], amount: number, step = 0.25): number[] {
  const n = weights.length;
  if (!n) return [];
  const ws = weights.some((w) => w > 0) ? weights : weights.map(() => 1);
  const W = ws.reduce((t, w) => t + w, 0);
  const ideal = ws.map((w) => (amount * w) / W);
  const units = Math.floor(amount / step + 1e-9);
  const base = ideal.map((x) => Math.floor(x / step + 1e-9));
  let left = units - base.reduce((t, b) => t + b, 0);
  const order = ideal.map((x, i) => ({ i, frac: x / step - base[i] })).sort((a, b) => b.frac - a.frac || b.i - a.i);
  for (let k = 0; left > 0 && n > 0; k = (k + 1) % n, left--) base[order[k].i] += 1;
  const out = base.map((b) => r2(b * step));
  // Tổng không chia hết cho bước (vd 10 điểm nhưng bước 0,3) → phần dư cộng vào câu cuối
  const rest = r2(amount - out.reduce((t, x) => t + x, 0));
  if (rest) out[n - 1] = r2(out[n - 1] + rest);
  return out;
}

/**
 * Lập bảng điểm: các phần đã cố định (mỗi câu / cả phần / giữ nguyên) trừ trước,
 * số điểm còn lại chia cho các phần "tự tính" theo trọng số dạng câu (hoặc chia đều nếu `equal`).
 */
export function planPoints(questions: AssessmentQuestion[], totalPoints: number, plans: Partial<Record<PartKey, PartPointPlan>>, opts: { equal?: boolean; step?: number } = {}): PointPlanResult {
  const step = opts.step ?? 0.25;
  const points: Record<string, number> = {};
  const groups = PART_KEYS.map((key) => ({ key, qs: questions.filter((q) => PART_OF[q.type] === key), plan: plans[key] ?? { mode: 'auto' as const } })).filter((g) => g.qs.length);
  let error: string | null = null;
  let fixed = 0;
  for (const g of groups) {
    const v = Number(g.plan.value);
    if ((g.plan.mode === 'each' || g.plan.mode === 'total') && !(v > 0)) {
      error ??= `${PART_NAMES[g.key]}: hãy nhập số điểm lớn hơn 0`;
      continue;
    }
    if (g.plan.mode === 'each') g.qs.forEach((q) => (points[q.id] = r2(v)));
    else if (g.plan.mode === 'total') splitPoints(g.qs.map(() => 1), v, step).forEach((p, i) => (points[g.qs[i].id] = p));
    else if (g.plan.mode === 'keep') g.qs.forEach((q) => (points[q.id] = q.points));
    else continue;
    fixed += g.qs.reduce((t, q) => t + points[q.id], 0);
  }
  fixed = r2(fixed);
  const auto = groups.filter((g) => g.plan.mode === 'auto');
  const remaining = r2(totalPoints - fixed);
  let warning: string | null = null;
  if (auto.length) {
    const qs = auto.flatMap((g) => g.qs);
    if (remaining <= 0) error ??= `Các phần đã đặt điểm chiếm ${fixed}/${totalPoints} điểm — không còn điểm cho phần tự tính`;
    else {
      const split = splitPoints(
        qs.map((q) => (opts.equal ? 1 : PART_WEIGHTS[PART_OF[q.type]])),
        remaining,
        step,
      );
      qs.forEach((q, i) => (points[q.id] = split[i]));
      if (split.some((p) => p <= 0)) error ??= `Còn ${remaining} điểm, không đủ chia cho ${qs.length} câu tự tính (mỗi câu ít nhất ${step} điểm)`;
    }
  } else if (Math.abs(remaining) > 0.001) {
    if (remaining < 0) error ??= `Tổng các phần là ${fixed} điểm, vượt thang ${totalPoints} điểm`;
    else warning = `Tổng các phần là ${fixed} điểm, còn thiếu ${remaining} điểm so với thang ${totalPoints}. Đặt một phần là “Tự tính” để hệ thống bù cho đủ.`;
  }
  if (fixed - totalPoints > 0.001) error ??= `Tổng các phần đã đặt là ${fixed} điểm, vượt thang ${totalPoints} điểm`;
  const parts = groups.map((g) => {
    const ps = g.qs.map((q) => points[q.id] ?? 0);
    return { key: g.key, count: g.qs.length, mode: g.plan.mode, total: r2(ps.reduce((t, x) => t + x, 0)), min: Math.min(...ps), max: Math.max(...ps) };
  });
  return { points, parts, total: r2(parts.reduce((t, p) => t + p.total, 0)), error, warning };
}
