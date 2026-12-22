/**
 * Bài tập & kiểm tra: dạng câu hỏi, kiểm tra dữ liệu, chấm tự động.
 * Dùng chung: API chấm lại khi học sinh nộp (không tin điểm từ trình duyệt), web dùng để xem trước.
 *
 * Quy ước điểm:
 *  - Mỗi câu có `points` (điểm thô). Điểm bài = tổng điểm đạt / tổng điểm thô × thang điểm (mặc định 10),
 *    làm tròn 2 chữ số.
 *  - Câu Đúng/Sai 4 ý theo cách tính của đề thi mới: đúng 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100% điểm câu.
 *    Số ý khác 4: chia đều theo số ý đúng.
 *  - Nhiều lựa chọn: (số lựa chọn đúng đã chọn − số lựa chọn sai đã chọn) / số đáp án đúng, không âm.
 *  - Điền khuyết: chia đều theo số chỗ trống. Tự luận: giáo viên chấm tay.
 */

export const QUESTION_TYPES = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY'] as const;
export type AssessmentQuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_INFO: Record<AssessmentQuestionType, { name: string; short: string; hint: string; auto: boolean }> = {
  SINGLE_CHOICE: { name: 'Trắc nghiệm một đáp án', short: 'Một đáp án', hint: 'Chọn 1 trong các phương án A, B, C, D…', auto: true },
  MULTIPLE_CHOICE: { name: 'Trắc nghiệm nhiều đáp án', short: 'Nhiều đáp án', hint: 'Có thể đúng nhiều phương án; chọn sai bị trừ.', auto: true },
  TRUE_FALSE: { name: 'Đúng / Sai (nhiều ý)', short: 'Đúng/Sai', hint: 'Mỗi ý a, b, c, d chọn Đúng hoặc Sai. 4 ý: 0,1 – 0,25 – 0,5 – 1.', auto: true },
  FILL_BLANK: { name: 'Điền vào chỗ trống', short: 'Điền khuyết', hint: 'Viết đáp án trong ngoặc vuông: "CPU là [bộ xử lý trung tâm]". Nhiều đáp án chấp nhận: [RAM|bộ nhớ trong].', auto: true },
  SHORT_ANSWER: { name: 'Trả lời ngắn', short: 'Trả lời ngắn', hint: 'Học sinh gõ một từ/cụm từ/số; khớp một trong các đáp án chấp nhận.', auto: true },
  ESSAY: { name: 'Tự luận', short: 'Tự luận', hint: 'Học sinh viết bài; thầy chấm tay theo hướng dẫn chấm.', auto: false },
};

/** Ảnh minh họa của câu hỏi: mã file ảnh (xem questionImageUrl) và độ rộng khi hiển thị/in (% khổ giấy). */
export interface QuestionImage {
  id: string;
  width?: number;
  /** Vị trí ảnh: trái / giữa / phải (mặc định trái) */
  align?: ImageAlign;
  /** Ảnh nằm cạnh chữ (chữ chạy bên cạnh) — chỉ dùng khi căn trái hoặc phải */
  wrap?: boolean;
}
export const IMAGE_ALIGNS = ['left', 'center', 'right'] as const;
export type ImageAlign = (typeof IMAGE_ALIGNS)[number];
export const QUESTION_IMAGE_MAX_MB = 5;
export const QUESTION_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp'] as const;
/** Đường dẫn công khai của ảnh câu hỏi (mã UUID khó đoán; chỉ phục vụ file ảnh đề). */
export const questionImageUrl = (id: string) => `/api/v1/files/images/${id}`;

interface QBase {
  /** Mã ổn định do trình soạn sinh ra (giữ nguyên khi sửa để chấm lại đúng câu) */
  id: string;
  prompt: string;
  points: number;
  explain?: string;
  image?: QuestionImage | null;
  /** Tên phần của đề (vd "PHẦN I. …", "PART 5. Incomplete Sentences"). Các câu liền nhau cùng tên = một phần. */
  section?: string;
  /** Đoạn dẫn in ngay trước câu này: hướng dẫn phần, bài đọc, đoạn hội thoại… dùng chung cho các câu sau nó. */
  intro?: string;
  /** Khung chú thích (lưu ý, ghi chú, gợi ý…) in trong một khung viền ngay trước câu này. */
  note?: string;
  /**
   * Vị trí khung chú thích riêng của câu: 'middle' = giữa lời câu hỏi và phần trả lời (phương án, dòng chấm…),
   * 'below' = ngay dưới câu; không có = phía trên câu (mặc định).
   */
  notePos?: 'middle' | 'below';
  /** Số khung đầu (tách bằng ---) là khung chú thích của cả phần — luôn in phía trên câu. Không ghi = tự nhận biết. */
  noteSection?: number;
  /** Câu khung do "Tạo đề" sinh ra, thầy cô chưa soạn nội dung (tự bỏ khi sửa câu). */
  draft?: boolean;
  /** Mã câu gốc trong ngân hàng câu hỏi (để thống kê độ khó); không gửi cho học sinh. */
  bankId?: string;
}
export interface SingleChoiceQ extends QBase {
  type: 'SINGLE_CHOICE';
  options: string[];
  /** Ảnh cho từng phương án (cùng thứ tự với options); null = không có ảnh */
  optionImages?: (string | null)[];
  answer: number;
}
export interface MultipleChoiceQ extends QBase {
  type: 'MULTIPLE_CHOICE';
  options: string[];
  optionImages?: (string | null)[];
  answers: number[];
}
export interface TrueFalseQ extends QBase {
  type: 'TRUE_FALSE';
  statements: { text: string; answer: boolean }[];
}
export interface FillBlankQ extends QBase {
  type: 'FILL_BLANK';
  /** Đoạn văn có chỗ trống trong ngoặc vuông */
  text: string;
}
export interface ShortAnswerQ extends QBase {
  type: 'SHORT_ANSWER';
  accepted: string[];
}
export interface EssayQ extends QBase {
  type: 'ESSAY';
  /** Hướng dẫn chấm (chỉ giáo viên thấy) */
  guide?: string;
}
export type AssessmentQuestion = SingleChoiceQ | MultipleChoiceQ | TrueFalseQ | FillBlankQ | ShortAnswerQ | EssayQ;

/** Câu trả lời theo dạng câu. */
export type QuestionAnswer = number | null | number[] | (boolean | null)[] | string[] | string;
export type AnswerSheet = Record<string, QuestionAnswer | undefined>;

/** Câu hỏi gửi cho học sinh: đã bỏ đáp án; phương án mang chỉ số gốc (có thể đã xáo trộn). */
export type PublicQuestion =
  | (QBase & { type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'; options: { key: number; text: string; image?: string | null }[]; explain?: undefined })
  | (QBase & { type: 'TRUE_FALSE'; statements: string[]; explain?: undefined })
  | (QBase & { type: 'FILL_BLANK'; parts: string[]; blanks: number; explain?: undefined })
  | (QBase & { type: 'SHORT_ANSWER' | 'ESSAY'; explain?: undefined });

export interface QuestionGrade {
  /** Điểm tự chấm; null = cần chấm tay */
  auto: number | null;
  correct: boolean | null;
  max: number;
}

export interface SheetGrade {
  items: Record<string, QuestionGrade>;
  /** Tổng điểm thô tự chấm được */
  earned: number;
  maxRaw: number;
  pendingManual: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export const roundScore = round2;

/** Số câu tối đa một đề / bài kiểm tra (đề luyện tập lớn, ngân hàng câu hỏi). */
export const MAX_QUESTIONS = 1000;

export function normalizeText(s: string): string {
  return s.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('vi').replace(/[.;,!]+$/, '');
}

/** Tách đoạn điền khuyết: phần chữ và các đáp án ở chỗ trống. */
export function parseBlanks(text: string): { parts: string[]; answers: string[][] } {
  const parts: string[] = [];
  const answers: string[][] = [];
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    parts.push(text.slice(last, m.index));
    answers.push(
      m[1]
        .split('|')
        .map((x) => x.trim())
        .filter(Boolean),
    );
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return { parts, answers };
}

/** Phần trăm điểm của câu Đúng/Sai theo số ý đúng. */
export function trueFalseRatio(correct: number, total: number): number {
  if (total <= 0) return 0;
  if (total === 4) return [0, 0.1, 0.25, 0.5, 1][correct] ?? 0;
  return correct / total;
}

export const isFileId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Đề có chia phần theo mẫu hoặc có đoạn dẫn dùng chung (bài đọc, hội thoại…). */
export function isSectioned(questions: { section?: string; intro?: string }[]): boolean {
  return questions.some((q) => !!q.section?.trim() || !!q.intro?.trim());
}

/** Số câu khung (chưa soạn) còn lại. */
export function draftCount(questions: { draft?: boolean }[]): number {
  return questions.filter((q) => q.draft).length;
}

/** Mọi mã ảnh được dùng trong đề (để kiểm tra quyền sở hữu khi lưu). */
export function questionImageIds(questions: AssessmentQuestion[]): string[] {
  const ids = new Set<string>();
  for (const q of questions) {
    if (q.image?.id) ids.add(q.image.id);
    if ((q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && q.optionImages) q.optionImages.forEach((x) => x && ids.add(x));
  }
  return [...ids];
}

/** Trả về danh sách lỗi (rỗng = hợp lệ). */
export function validateQuestions(input: unknown): string[] {
  const errors: string[] = [];
  if (!Array.isArray(input)) return ['Danh sách câu hỏi không hợp lệ'];
  if (input.length > MAX_QUESTIONS) errors.push(`Tối đa ${MAX_QUESTIONS} câu hỏi`);
  const ids = new Set<string>();
  input.forEach((raw, i) => {
    const n = `Câu ${i + 1}`;
    const q = raw as Partial<AssessmentQuestion> & Record<string, unknown>;
    if (!q || typeof q !== 'object') return errors.push(`${n}: không hợp lệ`);
    if (typeof q.id !== 'string' || !q.id || q.id.length > 40) errors.push(`${n}: thiếu mã câu`);
    else if (ids.has(q.id)) errors.push(`${n}: trùng mã câu`);
    else ids.add(q.id);
    if (!QUESTION_TYPES.includes(q.type as AssessmentQuestionType)) return errors.push(`${n}: dạng câu không hợp lệ`);
    const img = q.image as unknown;
    if (img !== undefined && img !== null) {
      const im = img as Partial<QuestionImage>;
      if (typeof im !== 'object' || !isFileId(im.id)) errors.push(`${n}: ảnh không hợp lệ`);
      else if (im.width !== undefined && (typeof im.width !== 'number' || im.width < 10 || im.width > 100)) errors.push(`${n}: độ rộng ảnh phải từ 10% đến 100%`);
      else if (im.align !== undefined && !IMAGE_ALIGNS.includes(im.align)) errors.push(`${n}: vị trí ảnh không hợp lệ`);
      else if (im.wrap !== undefined && typeof im.wrap !== 'boolean') errors.push(`${n}: ảnh không hợp lệ`);
    }
    const hasImage = !!(img && typeof img === 'object');
    if (typeof q.prompt !== 'string' || (q.type !== 'FILL_BLANK' && !q.prompt.trim() && !hasImage)) errors.push(`${n}: chưa có nội dung câu hỏi`);
    if (typeof q.prompt === 'string' && q.prompt.length > 4000) errors.push(`${n}: nội dung quá dài`);
    if (typeof q.points !== 'number' || !(q.points > 0) || q.points > 100) errors.push(`${n}: điểm phải lớn hơn 0`);
    if (q.section !== undefined && (typeof q.section !== 'string' || q.section.length > 300)) errors.push(`${n}: tên phần quá dài (tối đa 300 ký tự)`);
    if (q.intro !== undefined && (typeof q.intro !== 'string' || q.intro.length > 12000)) errors.push(`${n}: đoạn dẫn quá dài (tối đa 12.000 ký tự)`);
    if (q.note !== undefined && (typeof q.note !== 'string' || q.note.length > 4000)) errors.push(`${n}: khung chú thích quá dài (tối đa 4.000 ký tự)`);
    if (q.notePos !== undefined && q.notePos !== 'below' && q.notePos !== 'middle') errors.push(`${n}: vị trí khung chú thích không hợp lệ`);
    if (q.noteSection !== undefined && (!Number.isInteger(q.noteSection) || q.noteSection < 0 || q.noteSection > 50)) errors.push(`${n}: khung chú thích của phần không hợp lệ`);
    if (q.draft !== undefined && typeof q.draft !== 'boolean') errors.push(`${n}: không hợp lệ`);
    const opts = q.options as unknown;
    switch (q.type) {
      case 'SINGLE_CHOICE':
      case 'MULTIPLE_CHOICE': {
        const oi = (q as SingleChoiceQ).optionImages as unknown;
        const oiOk = oi === undefined || oi === null || (Array.isArray(oi) && oi.every((x) => x === null || isFileId(x)));
        if (!oiOk) errors.push(`${n}: ảnh phương án không hợp lệ`);
        const oimg = (k: number) => (Array.isArray(oi) ? !!oi[k] : false);
        if (!Array.isArray(opts) || opts.length < 2 || opts.length > 8) errors.push(`${n}: cần 2–8 phương án`);
        else if (opts.some((o, k) => typeof o !== 'string' || (!o.trim() && !oimg(k)))) errors.push(`${n}: có phương án để trống (cần chữ hoặc ảnh)`);
        const len = Array.isArray(opts) ? opts.length : 0;
        if (q.type === 'SINGLE_CHOICE') {
          const a = (q as SingleChoiceQ).answer;
          if (!Number.isInteger(a) || a < 0 || a >= len) errors.push(`${n}: chưa chọn đáp án đúng`);
        } else {
          const a = (q as MultipleChoiceQ).answers;
          if (!Array.isArray(a) || !a.length) errors.push(`${n}: chưa chọn đáp án đúng`);
          else if (a.some((x) => !Number.isInteger(x) || x < 0 || x >= len)) errors.push(`${n}: đáp án không hợp lệ`);
        }
        break;
      }
      case 'TRUE_FALSE': {
        const st = (q as TrueFalseQ).statements;
        if (!Array.isArray(st) || st.length < 1 || st.length > 8) errors.push(`${n}: cần 1–8 ý`);
        else if (st.some((s) => !s || typeof s.text !== 'string' || !s.text.trim() || typeof s.answer !== 'boolean')) errors.push(`${n}: có ý chưa có nội dung hoặc chưa chọn Đúng/Sai`);
        break;
      }
      case 'FILL_BLANK': {
        const t = (q as FillBlankQ).text;
        if (typeof t !== 'string' || !t.trim()) errors.push(`${n}: chưa có đoạn văn`);
        else {
          const { answers } = parseBlanks(t);
          if (!answers.length) errors.push(`${n}: chưa có chỗ trống — đặt đáp án trong [ngoặc vuông]`);
          else if (answers.some((a) => !a.length)) errors.push(`${n}: có chỗ trống chưa có đáp án`);
        }
        break;
      }
      case 'SHORT_ANSWER': {
        const a = (q as ShortAnswerQ).accepted;
        if (!Array.isArray(a) || !a.some((x) => typeof x === 'string' && x.trim())) errors.push(`${n}: cần ít nhất một đáp án chấp nhận`);
        break;
      }
      case 'ESSAY':
        break;
    }
  });
  return errors;
}

export function totalRawPoints(questions: AssessmentQuestion[]): number {
  return round2(questions.reduce((t, q) => t + q.points, 0));
}

/** Chấm một câu. */
export function gradeQuestion(q: AssessmentQuestion, ans: QuestionAnswer | undefined): QuestionGrade {
  const max = q.points;
  const done = (ratio: number): QuestionGrade => ({ auto: round2(max * Math.max(0, Math.min(1, ratio))), correct: ratio >= 1, max });
  switch (q.type) {
    case 'SINGLE_CHOICE':
      return done(typeof ans === 'number' && ans === q.answer ? 1 : 0);
    case 'MULTIPLE_CHOICE': {
      const picked = Array.isArray(ans) ? [...new Set(ans.filter((x): x is number => typeof x === 'number'))] : [];
      const right = new Set(q.answers);
      const hit = picked.filter((x) => right.has(x)).length;
      const wrong = picked.length - hit;
      return done(right.size ? (hit - wrong) / right.size : 0);
    }
    case 'TRUE_FALSE': {
      const arr = Array.isArray(ans) ? ans : [];
      const ok = q.statements.filter((s, i) => arr[i] === s.answer).length;
      return done(trueFalseRatio(ok, q.statements.length));
    }
    case 'FILL_BLANK': {
      const { answers } = parseBlanks(q.text);
      const arr = Array.isArray(ans) ? ans : [];
      const ok = answers.filter((acc, i) => typeof arr[i] === 'string' && acc.some((a) => normalizeText(a) === normalizeText(arr[i] as string))).length;
      return done(answers.length ? ok / answers.length : 0);
    }
    case 'SHORT_ANSWER': {
      const s = typeof ans === 'string' ? normalizeText(ans) : '';
      return done(s && q.accepted.some((a) => normalizeText(a) === s) ? 1 : 0);
    }
    case 'ESSAY':
      return { auto: null, correct: null, max };
  }
}

export function gradeSheet(questions: AssessmentQuestion[], sheet: AnswerSheet | null | undefined): SheetGrade {
  const items: Record<string, QuestionGrade> = {};
  let earned = 0;
  let pending = 0;
  for (const q of questions) {
    const g = gradeQuestion(q, sheet?.[q.id]);
    items[q.id] = g;
    if (g.auto === null) pending++;
    else earned += g.auto;
  }
  return { items, earned: round2(earned), maxRaw: totalRawPoints(questions), pendingManual: pending };
}

/** Quy đổi điểm thô về thang điểm của bài (mặc định 10). */
export function scaleScore(raw: number, maxRaw: number, scale = 10): number {
  if (maxRaw <= 0) return 0;
  return round2((raw / maxRaw) * scale);
}

/** Xáo trộn có hạt giống (ổn định cho từng học sinh / lượt làm). */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rand = () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Bỏ đáp án, (tuỳ chọn) xáo câu và phương án theo hạt giống. */
export function toPublicQuestions(questions: AssessmentQuestion[], opts: { shuffleQuestions?: boolean; shuffleOptions?: boolean; seed?: string } = {}): PublicQuestion[] {
  const seed = opts.seed ?? '';
  // Đề chia phần / có đoạn dẫn dùng chung: giữ thứ tự câu (đảo câu sẽ tách câu khỏi bài đọc của nó)
  const list = opts.shuffleQuestions && !isSectioned(questions) ? seededShuffle(questions, `${seed}:q`) : questions;
  return list.map((q): PublicQuestion => {
    const base = { id: q.id, prompt: q.prompt, points: q.points, image: q.image ?? null, section: q.section, intro: q.intro, note: q.note, ...(q.notePos ? { notePos: q.notePos } : {}), ...(q.noteSection !== undefined ? { noteSection: q.noteSection } : {}) };
    switch (q.type) {
      case 'SINGLE_CHOICE':
      case 'MULTIPLE_CHOICE': {
        const options = q.options.map((text, key) => ({ key, text, image: q.optionImages?.[key] ?? null }));
        return { ...base, type: q.type, options: opts.shuffleOptions ? seededShuffle(options, `${seed}:${q.id}`) : options };
      }
      case 'TRUE_FALSE':
        return { ...base, type: 'TRUE_FALSE', statements: q.statements.map((s) => s.text) };
      case 'FILL_BLANK': {
        const { parts, answers } = parseBlanks(q.text);
        return { ...base, type: 'FILL_BLANK', parts, blanks: answers.length };
      }
      default:
        return { ...base, type: q.type };
    }
  });
}

/** Đáp án đúng dạng chữ để hiện cho học sinh khi được xem lời giải. */
export function answerKeyText(q: AssessmentQuestion): string {
  const L = (i: number) => String.fromCharCode(65 + i);
  switch (q.type) {
    case 'SINGLE_CHOICE':
      return `${L(q.answer)}. ${q.options[q.answer] ?? ''}`;
    case 'MULTIPLE_CHOICE':
      return q.answers
        .slice()
        .sort((a, b) => a - b)
        .map((i) => L(i))
        .join(', ');
    case 'TRUE_FALSE':
      return q.statements.map((s, i) => `${String.fromCharCode(97 + i)}) ${s.answer ? 'Đúng' : 'Sai'}`).join(' · ');
    case 'FILL_BLANK':
      return parseBlanks(q.text)
        .answers.map((a, i) => `(${i + 1}) ${a.join(' / ')}`)
        .join(' · ');
    case 'SHORT_ANSWER':
      return q.accepted.join(' / ');
    case 'ESSAY':
      return '';
  }
}

/** Đổi đề trắc nghiệm nhập từ Word (dạng trò chơi) sang câu hỏi kiểm tra. */
export function questionsFromQuiz(items: { prompt: string; options: string[]; answer: number; explain?: string }[], idPrefix: string): AssessmentQuestion[] {
  return items.map((it, i) => ({
    id: `${idPrefix}${i + 1}`,
    type: 'SINGLE_CHOICE',
    prompt: it.prompt,
    options: it.options,
    answer: it.answer,
    points: 1,
    explain: it.explain || undefined,
  }));
}

// ───────── Loại đánh giá (theo Thông tư 22/2021) ─────────
export const ASSESSMENT_KINDS = ['TX', 'GK', 'CK', 'OTHER'] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];
export const ASSESSMENT_KIND_LABELS: Record<AssessmentKind, string> = {
  TX: 'Thường xuyên',
  GK: 'Giữa kỳ',
  CK: 'Cuối kỳ',
  OTHER: 'Khác / luyện tập',
};

/** Cách học sinh làm bài */
export const ASSIGNMENT_MODES = ['PAPER', 'ONLINE'] as const;
export type AssignmentMode = (typeof ASSIGNMENT_MODES)[number];
