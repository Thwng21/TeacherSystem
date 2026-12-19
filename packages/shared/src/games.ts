/**
 * Trò chơi học tập — mẫu trò chơi, cấu trúc dữ liệu và hàm chấm điểm dùng chung.
 * Web dùng để chơi thử/hiện kết quả tức thì; API dùng lại đúng hàm này để chấm khi học sinh nộp,
 * nên điểm lưu vào CSDL không phụ thuộc vào con số trình duyệt gửi lên.
 */

export const GAME_TEMPLATES = ['QUIZ', 'TRUE_FALSE', 'MATCHING', 'MEMORY', 'SCRAMBLE', 'FILL_BLANK', 'ORDERING', 'FLASHCARDS', 'BALLOONS', 'RAIN', 'WHACK', 'SPOT', 'TYPE_ANSWER'] as const;
/** Trò chơi phản xạ dùng dữ liệu trắc nghiệm (câu hỏi + phương án) giống `QUIZ`. */
export const REFLEX_QUIZ_TEMPLATES = ['BALLOONS', 'RAIN', 'WHACK'] as const;
export type ReflexQuizTemplate = (typeof REFLEX_QUIZ_TEMPLATES)[number];
/** Mẫu dùng dữ liệu trắc nghiệm (soạn, dán nhanh, nhập từ đề như Đố vui nhanh). */
export const isQuizLike = (t: string): t is 'QUIZ' | ReflexQuizTemplate => t === 'QUIZ' || (REFLEX_QUIZ_TEMPLATES as readonly string[]).includes(t);
/** Mẫu dùng dữ liệu cặp (vế trái — vế phải). */
export const isPairLike = (t: string): t is 'MATCHING' | 'MEMORY' | 'SPOT' => t === 'MATCHING' || t === 'MEMORY' || t === 'SPOT';
export type GameTemplate = (typeof GAME_TEMPLATES)[number];

export interface QuizItem {
  prompt: string;
  options: string[];
  /** Chỉ số đáp án đúng trong options */
  answer: number;
  explain?: string;
}
export interface TrueFalseItem {
  statement: string;
  answer: boolean;
  explain?: string;
}
export interface PairItem {
  left: string;
  right: string;
}
export interface ScrambleItem {
  word: string;
  hint: string;
}
export interface FillItem {
  /** Câu có chỗ trống đánh dấu bằng ngoặc vuông: "CPU là [bộ xử lý trung tâm]" */
  text: string;
}
export interface OrderingItem {
  prompt: string;
  /** Các bước theo thứ tự ĐÚNG */
  steps: string[];
}
/** Câu hỏi trả lời ngắn: học sinh tự gõ đáp án. */
export interface AnswerItem {
  prompt: string;
  /** Đáp án đúng; nhiều cách viết được chấp nhận ngăn bằng "|": "RAM|bộ nhớ trong" */
  answer: string;
  explain?: string;
}
/** Hệ số tốc độ của trò chơi phản xạ: 1 = bình thường, nhỏ hơn = chậm hơn, lớn hơn = nhanh hơn. */
export const GAME_SPEEDS = [
  { value: 0.6, label: 'Rất chậm' },
  { value: 0.8, label: 'Chậm' },
  { value: 1, label: 'Bình thường' },
  { value: 1.3, label: 'Nhanh' },
  { value: 1.7, label: 'Rất nhanh' },
] as const;
export const MIN_GAME_SPEED = 0.5;
export const MAX_GAME_SPEED = 2;

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface GameDataMap {
  QUIZ: { items: QuizItem[]; secondsPerItem?: number };
  TRUE_FALSE: { items: TrueFalseItem[]; secondsPerItem?: number };
  MATCHING: { pairs: PairItem[] };
  MEMORY: { pairs: PairItem[] };
  SCRAMBLE: { items: ScrambleItem[] };
  FILL_BLANK: { items: FillItem[] };
  ORDERING: { items: OrderingItem[] };
  FLASHCARDS: { cards: FlashcardItem[] };
  BALLOONS: { items: QuizItem[]; secondsPerItem?: number; speed?: number };
  RAIN: { items: QuizItem[]; secondsPerItem?: number; speed?: number };
  WHACK: { items: QuizItem[]; secondsPerItem?: number; speed?: number };
  SPOT: { pairs: PairItem[]; secondsPerItem?: number };
  /** ignoreAccents: chấp nhận gõ không dấu ("bo nho" = "bộ nhớ") */
  TYPE_ANSWER: { items: AnswerItem[]; secondsPerItem?: number; ignoreAccents?: boolean };
}
export type GameData = GameDataMap[GameTemplate];

/** Câu trả lời học sinh gửi lên theo từng mẫu. */
export interface GameAnswerMap {
  QUIZ: (number | null)[];
  TRUE_FALSE: (boolean | null)[];
  /** Với mỗi vế trái i: chỉ số vế phải học sinh ghép */
  MATCHING: (number | null)[];
  MEMORY: { moves: number; matched: number };
  SCRAMBLE: string[];
  FILL_BLANK: string[][];
  /** Với mỗi câu: thứ tự học sinh sắp xếp, là các chỉ số của steps gốc */
  ORDERING: number[][];
  /** Thẻ học sinh tự đánh dấu "đã thuộc" */
  FLASHCARDS: boolean[];
  /** Phương án học sinh chọn ĐẦU TIÊN cho mỗi câu (null = hết giờ) */
  BALLOONS: (number | null)[];
  RAIN: (number | null)[];
  WHACK: (number | null)[];
  /** Với mỗi cặp i: chỉ số cặp của thẻ học sinh bấm ĐẦU TIÊN (null = hết giờ) */
  SPOT: (number | null)[];
  /** Câu học sinh gõ cho mỗi câu hỏi ('' = bỏ trống / hết giờ) */
  TYPE_ANSWER: string[];
}
export type GameAnswers = GameAnswerMap[GameTemplate];

export interface GameItemResult {
  correct: boolean;
  /** Đáp án đúng để hiển thị lại cho học sinh */
  expected: string;
  given: string;
}

export interface GameResult {
  /** Thang điểm 10, làm tròn 2 chữ số */
  score: number;
  correct: number;
  total: number;
  items: GameItemResult[];
}

export interface GameTemplateInfo {
  code: GameTemplate;
  name: string;
  tagline: string;
  description: string;
  /** Gợi ý dùng trong tiết học */
  pedagogy: string;
  /** Tên icon lucide (web tự ánh xạ) */
  icon: string;
  /** Màu chủ đạo của thẻ mẫu */
  color: 'sky' | 'coral' | 'leaf' | 'sun' | 'grape' | 'teal' | 'rose' | 'amber';
  minItems: number;
}

export const GAME_TEMPLATE_INFO: Record<GameTemplate, GameTemplateInfo> = {
  QUIZ: {
    code: 'QUIZ',
    name: 'Đố vui nhanh',
    tagline: 'Trắc nghiệm có đồng hồ đếm ngược',
    description: 'Mỗi câu hỏi có 2–4 phương án, đếm ngược từng câu. Phù hợp khởi động đầu giờ hoặc ôn tập cuối bài.',
    pedagogy: 'Khởi động · Củng cố',
    icon: 'Zap',
    color: 'sky',
    minItems: 1,
  },
  TRUE_FALSE: {
    code: 'TRUE_FALSE',
    name: 'Đúng hay Sai',
    tagline: 'Phán đoán nhanh từng nhận định',
    description: 'Học sinh chọn Đúng/Sai cho mỗi nhận định, xem giải thích ngay sau khi trả lời. Rất hợp để sửa quan niệm sai.',
    pedagogy: 'Khám phá · Sửa lỗi sai',
    icon: 'CircleCheckBig',
    color: 'leaf',
    minItems: 1,
  },
  MATCHING: {
    code: 'MATCHING',
    name: 'Ghép đôi',
    tagline: 'Nối khái niệm với ý nghĩa',
    description: 'Hai cột: thuật ngữ — định nghĩa, thiết bị — chức năng, lệnh — tác dụng… Học sinh nối từng cặp cho đúng.',
    pedagogy: 'Hình thành khái niệm',
    icon: 'Shuffle',
    color: 'grape',
    minItems: 2,
  },
  MEMORY: {
    code: 'MEMORY',
    name: 'Lật thẻ trí nhớ',
    tagline: 'Tìm các cặp thẻ tương ứng',
    description: 'Các thẻ úp xuống, học sinh lật hai thẻ một lượt để tìm cặp khớp nhau. Càng ít lượt, điểm càng cao.',
    pedagogy: 'Khởi động · Ghi nhớ',
    icon: 'Brain',
    color: 'rose',
    minItems: 2,
  },
  SCRAMBLE: {
    code: 'SCRAMBLE',
    name: 'Giải mã ô chữ',
    tagline: 'Sắp xếp chữ cái thành từ khóa',
    description: 'Từ khóa bị xáo trộn chữ cái kèm gợi ý. Học sinh gõ lại từ đúng — rèn từ vựng chuyên ngành.',
    pedagogy: 'Từ vựng · Khởi động',
    icon: 'Puzzle',
    color: 'sun',
    minItems: 1,
  },
  FILL_BLANK: {
    code: 'FILL_BLANK',
    name: 'Điền vào chỗ trống',
    tagline: 'Hoàn thành câu, đoạn kiến thức',
    description: 'Đặt từ cần điền trong [ngoặc vuông]. Học sinh điền vào ô trống; không phân biệt hoa thường, dấu cách thừa.',
    pedagogy: 'Luyện tập · Tổng kết',
    icon: 'TextCursorInput',
    color: 'teal',
    minItems: 1,
  },
  ORDERING: {
    code: 'ORDERING',
    name: 'Sắp xếp thứ tự',
    tagline: 'Xếp các bước theo đúng trình tự',
    description: 'Các bước của thuật toán, quy trình thao tác, sự kiện… bị đảo lộn. Học sinh kéo lên/xuống cho đúng thứ tự.',
    pedagogy: 'Tư duy thuật toán',
    icon: 'ListOrdered',
    color: 'coral',
    minItems: 1,
  },
  FLASHCARDS: {
    code: 'FLASHCARDS',
    name: 'Thẻ ghi nhớ',
    tagline: 'Lật thẻ, tự ôn và tự đánh giá',
    description: 'Mặt trước là câu hỏi/thuật ngữ, mặt sau là đáp án. Học sinh tự đánh dấu "Đã thuộc" hay "Ôn lại".',
    pedagogy: 'Tự học · Ôn tập ở nhà',
    icon: 'Layers',
    color: 'amber',
    minItems: 1,
  },
  BALLOONS: {
    code: 'BALLOONS',
    name: 'Bắn bóng bay',
    tagline: 'Đáp án bay loạn xạ — bắn trúng quả đúng',
    description: 'Câu hỏi hiện phía trên, các phương án nằm trên những quả bóng bay trôi lung tung khắp màn hình. Học sinh phải tìm và bấm đúng quả bóng trước khi hết giờ — càng nhanh, chuỗi đúng càng dài thì càng nhiều điểm.',
    pedagogy: 'Phản xạ · Học thuộc',
    icon: 'PartyPopper',
    color: 'coral',
    minItems: 1,
  },
  RAIN: {
    code: 'RAIN',
    name: 'Mưa đáp án',
    tagline: 'Hứng đúng đáp án đang rơi',
    description: 'Các phương án rơi xuống như mưa, đáp án sai và đúng xen kẽ nhau, rơi lại liên tục. Học sinh bấm hứng đúng đáp án trước khi nó chạm đất. Bấm nhầm bị trừ điểm.',
    pedagogy: 'Phản xạ · Ôn tập nhanh',
    icon: 'CloudRain',
    color: 'sky',
    minItems: 1,
  },
  WHACK: {
    code: 'WHACK',
    name: 'Đập chuột',
    tagline: 'Đáp án thò lên khỏi hang — đập nhanh!',
    description: 'Chín cái hang, các phương án lần lượt thò lên rồi lặn xuống rất nhanh ở vị trí ngẫu nhiên. Học sinh phải canh và đập đúng con mang đáp án đúng.',
    pedagogy: 'Phản xạ · Khởi động',
    icon: 'Hammer',
    color: 'amber',
    minItems: 1,
  },
  SPOT: {
    code: 'SPOT',
    name: 'Truy tìm',
    tagline: 'Tìm thẻ đúng giữa bảng thẻ lộn xộn',
    description: 'Bảng đầy thẻ (vế phải) nằm lộn xộn, nghiêng ngả. Mỗi lượt hiện một từ / khái niệm (vế trái) — học sinh tìm thật nhanh thẻ tương ứng. Thẻ tìm đúng biến mất, bấm sai thì bảng xáo lại.',
    pedagogy: 'Từ vựng · Học thuộc',
    icon: 'ScanSearch',
    color: 'grape',
    minItems: 3,
  },
  TYPE_ANSWER: {
    code: 'TYPE_ANSWER',
    name: 'Trả lời nhanh',
    tagline: 'Tự gõ câu trả lời ngắn trước khi hết giờ',
    description: 'Không có phương án gợi ý: học sinh phải nhớ và tự gõ đáp án (một từ, một cụm, một con số). Chấp nhận nhiều cách viết, không phân biệt hoa thường, có thể cho phép gõ không dấu. Trả lời càng nhanh càng nhiều điểm.',
    pedagogy: 'Học thuộc · Tự luận ngắn',
    icon: 'Keyboard',
    color: 'teal',
    minItems: 1,
  },
};

// ───────────────────────────── Tiện ích ─────────────────────────────

/** Chuẩn hóa để so sánh đáp án gõ tay: NFC, bỏ khoảng trắng thừa, không phân biệt hoa thường. */
export function normalizeAnswer(s: string): string {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('vi');
}

/** Tách câu điền khuyết thành các đoạn văn và đáp án: "A [x] B [y]" → parts ["A ", " B ", ""], blanks ["x","y"]. */
export function parseFillText(text: string): { parts: string[]; blanks: string[] } {
  const parts: string[] = [];
  const blanks: string[] = [];
  const re = /\[([^\]]+)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    parts.push(text.slice(last, m.index));
    blanks.push(m[1]);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return { parts, blanks };
}

/** Một đáp án điền khuyết có thể có nhiều cách viết, ngăn bằng "|": [RAM|bộ nhớ trong] */
function blankAccepts(expected: string, given: string): boolean {
  const g = normalizeAnswer(given);
  return expected.split('|').some((alt) => normalizeAnswer(alt) === g && g !== '');
}

/** Bỏ dấu tiếng Việt: "Bộ nhớ" → "bo nho". */
export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
}

/** So đáp án gõ tay của "Trả lời nhanh": bỏ dấu câu ở hai đầu, tuỳ chọn bỏ dấu thanh. */
export function typedAnswerAccepts(expected: string, given: string, ignoreAccents = false): boolean {
  const norm = (s: string) => {
    let v = normalizeAnswer(s).replace(/^[\s.,;:!?"'“”‘’()]+|[\s.,;:!?"'“”‘’()]+$/g, '');
    if (ignoreAccents) v = stripAccents(v);
    return v;
  };
  const g = norm(given);
  return g !== '' && expected.split('|').some((alt) => norm(alt) === g);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Số "mục" của trò chơi — dùng hiển thị và kiểm tra dữ liệu. */
export function gameItemCount(template: GameTemplate, data: GameData): number {
  const d = data as unknown as Record<string, unknown[]>;
  if (isPairLike(template)) return asArray(d.pairs).length;
  if (template === 'FLASHCARDS') return asArray(d.cards).length;
  return asArray(d.items).length;
}

/**
 * Kiểm tra dữ liệu trò chơi giáo viên soạn. Trả về danh sách lỗi (rỗng = hợp lệ).
 * Giới hạn số mục để một trò chơi vừa một tiết học và không làm phình CSDL.
 */
export function validateGameData(template: GameTemplate, raw: unknown): string[] {
  const errors: string[] = [];
  if (!GAME_TEMPLATES.includes(template)) return ['Mẫu trò chơi không hợp lệ'];
  if (!raw || typeof raw !== 'object') return ['Thiếu nội dung trò chơi'];
  const data = raw as Record<string, unknown>;
  const info = GAME_TEMPLATE_INFO[template];
  const MAX = 60;
  const str = (v: unknown, max = 500) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

  const list = (key: string) => {
    const arr = data[key];
    if (!Array.isArray(arr)) {
      errors.push('Nội dung trò chơi không đúng cấu trúc');
      return [] as Record<string, unknown>[];
    }
    if (arr.length < info.minItems) errors.push(`Cần ít nhất ${info.minItems} mục`);
    if (arr.length > MAX) errors.push(`Tối đa ${MAX} mục cho một trò chơi`);
    return arr as Record<string, unknown>[];
  };

  switch (template) {
    case 'QUIZ':
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK':
      list('items').forEach((it, i) => {
        const opts = asArray<unknown>(it.options);
        if (!str(it.prompt, 1000)) errors.push(`Câu ${i + 1}: thiếu nội dung câu hỏi`);
        if (opts.length < 2 || opts.length > 6) errors.push(`Câu ${i + 1}: cần 2–6 phương án`);
        if (opts.some((o) => !str(o, 300))) errors.push(`Câu ${i + 1}: có phương án để trống`);
        if (typeof it.answer !== 'number' || it.answer < 0 || it.answer >= opts.length) errors.push(`Câu ${i + 1}: chưa chọn đáp án đúng`);
      });
      break;
    case 'TYPE_ANSWER':
      list('items').forEach((it, i) => {
        if (!str(it.prompt, 1000)) errors.push(`Câu ${i + 1}: thiếu nội dung câu hỏi`);
        if (!str(it.answer, 300) || !String(it.answer).split('|').some((a) => a.trim())) errors.push(`Câu ${i + 1}: chưa có đáp án`);
      });
      break;
    case 'TRUE_FALSE':
      list('items').forEach((it, i) => {
        if (!str(it.statement, 1000)) errors.push(`Nhận định ${i + 1}: còn trống`);
        if (typeof it.answer !== 'boolean') errors.push(`Nhận định ${i + 1}: chưa chọn Đúng/Sai`);
      });
      break;
    case 'MATCHING':
    case 'MEMORY': {
      const pairs = list('pairs');
      pairs.forEach((p, i) => {
        if (!str(p.left, 200) || !str(p.right, 200)) errors.push(`Cặp ${i + 1}: cần đủ hai vế`);
      });
      if (template === 'MEMORY' && pairs.length > 12) errors.push('Lật thẻ trí nhớ: tối đa 12 cặp để vừa màn hình');
      break;
    }
    case 'SPOT': {
      const pairs = list('pairs');
      pairs.forEach((p, i) => {
        if (!str(p.left, 200) || !str(p.right, 120)) errors.push(`Cặp ${i + 1}: cần đủ hai vế (vế phải tối đa 120 ký tự)`);
      });
      if (pairs.length > 40) errors.push('Truy tìm: tối đa 40 cặp để bảng vừa màn hình');
      const rights = new Set(pairs.map((p) => normalizeAnswer(String(p.right ?? ''))));
      if (rights.size < pairs.length) errors.push('Truy tìm: các thẻ vế phải không được trùng nhau');
      break;
    }
    case 'SCRAMBLE':
      list('items').forEach((it, i) => {
        if (!str(it.word, 40)) errors.push(`Từ ${i + 1}: còn trống (tối đa 40 ký tự)`);
        else if ((it.word as string).replace(/\s/g, '').length < 2) errors.push(`Từ ${i + 1}: cần ít nhất 2 chữ cái`);
        if (!str(it.hint, 300)) errors.push(`Từ ${i + 1}: cần gợi ý`);
      });
      break;
    case 'FILL_BLANK':
      list('items').forEach((it, i) => {
        if (!str(it.text, 1000)) errors.push(`Câu ${i + 1}: còn trống`);
        else if (parseFillText(it.text as string).blanks.length === 0) errors.push(`Câu ${i + 1}: chưa có [chỗ trống] nào`);
      });
      break;
    case 'ORDERING':
      list('items').forEach((it, i) => {
        const steps = asArray<unknown>(it.steps);
        if (!str(it.prompt, 500)) errors.push(`Bài ${i + 1}: thiếu yêu cầu`);
        if (steps.length < 2 || steps.length > 12) errors.push(`Bài ${i + 1}: cần 2–12 bước`);
        if (steps.some((s) => !str(s, 300))) errors.push(`Bài ${i + 1}: có bước để trống`);
      });
      break;
    case 'FLASHCARDS':
      list('cards').forEach((c, i) => {
        if (!str(c.front, 500) || !str(c.back, 500)) errors.push(`Thẻ ${i + 1}: cần đủ hai mặt`);
      });
      break;
  }
  if (data.speed !== undefined && (typeof data.speed !== 'number' || !(data.speed >= MIN_GAME_SPEED && data.speed <= MAX_GAME_SPEED)))
    errors.push(`Tốc độ phải trong khoảng ${MIN_GAME_SPEED}–${MAX_GAME_SPEED}`);
  if (data.secondsPerItem !== undefined && (typeof data.secondsPerItem !== 'number' || data.secondsPerItem < 0 || data.secondsPerItem > 600))
    errors.push('Thời gian mỗi câu phải từ 0 đến 600 giây');
  return [...new Set(errors)].slice(0, 20);
}

/** Chấm điểm. Không tin vào số liệu tự khai của trình duyệt ngoại trừ MEMORY/FLASHCARDS (bản chất là tự luyện). */
export function gradeGame(template: GameTemplate, data: GameData, answers: unknown): GameResult {
  const items: GameItemResult[] = [];
  let correct = 0;
  let total = 0;
  const push = (ok: boolean, expected: string, given: string) => {
    items.push({ correct: ok, expected, given });
    total += 1;
    if (ok) correct += 1;
  };

  switch (template) {
    case 'QUIZ':
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK': {
      const d = data as GameDataMap['QUIZ'];
      const a = asArray<number | null>(answers);
      d.items.forEach((it, i) => {
        const g = a[i];
        push(g === it.answer, it.options[it.answer] ?? '', typeof g === 'number' ? (it.options[g] ?? '') : '(bỏ trống)');
      });
      break;
    }
    case 'TYPE_ANSWER': {
      const d = data as GameDataMap['TYPE_ANSWER'];
      const a = asArray<string>(answers);
      d.items.forEach((it, i) => {
        const g = typeof a[i] === 'string' ? a[i].slice(0, 300) : '';
        push(typedAnswerAccepts(it.answer, g, !!d.ignoreAccents), it.answer.split('|')[0].trim(), g.trim() || '(bỏ trống)');
      });
      break;
    }
    case 'TRUE_FALSE': {
      const d = data as GameDataMap['TRUE_FALSE'];
      const a = asArray<boolean | null>(answers);
      const lbl = (b: boolean | null | undefined) => (b === true ? 'Đúng' : b === false ? 'Sai' : '(bỏ trống)');
      d.items.forEach((it, i) => push(a[i] === it.answer, lbl(it.answer), lbl(a[i])));
      break;
    }
    case 'MATCHING':
    case 'SPOT': {
      const d = data as GameDataMap['MATCHING'];
      const a = asArray<number | null>(answers);
      d.pairs.forEach((p, i) => {
        const g = a[i];
        push(g === i, `${p.left} — ${p.right}`, typeof g === 'number' && d.pairs[g] ? `${p.left} — ${d.pairs[g].right}` : `${p.left} — (chưa nối)`);
      });
      break;
    }
    case 'MEMORY': {
      const d = data as GameDataMap['MEMORY'];
      const a = (answers && typeof answers === 'object' ? answers : {}) as Partial<GameAnswerMap['MEMORY']>;
      const n = d.pairs.length;
      const matched = Math.max(0, Math.min(n, Number(a.matched) || 0));
      const moves = Math.max(matched, Number(a.moves) || 0);
      // Mỗi cặp cần ít nhất 1 lượt; cho phép dư n lượt mà vẫn đạt điểm tối đa, sau đó trừ dần.
      const efficiency = moves <= 0 ? 0 : moves <= 2 * n ? 1 : (2 * n) / moves;
      const completion = n ? matched / n : 0;
      const score = round2(10 * completion * (0.6 + 0.4 * efficiency));
      d.pairs.forEach((p, i) => items.push({ correct: i < matched, expected: `${p.left} — ${p.right}`, given: i < matched ? 'Đã tìm được' : 'Chưa tìm' }));
      return { score, correct: matched, total: n, items };
    }
    case 'SCRAMBLE': {
      const d = data as GameDataMap['SCRAMBLE'];
      const a = asArray<string>(answers);
      d.items.forEach((it, i) => {
        const g = typeof a[i] === 'string' ? a[i] : '';
        push(normalizeAnswer(g).replace(/\s/g, '') === normalizeAnswer(it.word).replace(/\s/g, ''), it.word, g || '(bỏ trống)');
      });
      break;
    }
    case 'FILL_BLANK': {
      const d = data as GameDataMap['FILL_BLANK'];
      const a = asArray<string[]>(answers);
      d.items.forEach((it, i) => {
        const { blanks } = parseFillText(it.text);
        const given = asArray<string>(a[i]);
        blanks.forEach((b, j) => {
          const g = typeof given[j] === 'string' ? given[j] : '';
          push(blankAccepts(b, g), b.split('|')[0], g || '(bỏ trống)');
        });
      });
      break;
    }
    case 'ORDERING': {
      const d = data as GameDataMap['ORDERING'];
      const a = asArray<number[]>(answers);
      d.items.forEach((it, i) => {
        const order = asArray<number>(a[i]);
        const ok = order.length === it.steps.length && order.every((v, j) => v === j);
        push(ok, it.steps.map((s, j) => `${j + 1}. ${s}`).join('  '), order.length ? order.map((v, j) => `${j + 1}. ${it.steps[v] ?? '?'}`).join('  ') : '(chưa sắp xếp)');
      });
      break;
    }
    case 'FLASHCARDS': {
      const d = data as GameDataMap['FLASHCARDS'];
      const a = asArray<boolean>(answers);
      d.cards.forEach((c, i) => push(a[i] === true, c.back, a[i] === true ? 'Đã thuộc' : 'Cần ôn lại'));
      break;
    }
  }
  return { score: total ? round2((10 * correct) / total) : 0, correct, total, items };
}

/** Xáo trộn (Fisher–Yates), có thể truyền hàm ngẫu nhiên để kiểm thử. */
export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Xáo chữ cái của từ, đảm bảo khác thứ tự ban đầu khi có thể. */
export function scrambleWord(word: string, rand: () => number = Math.random): string {
  const letters = [...word.replace(/\s/g, '').toLocaleUpperCase('vi')];
  if (new Set(letters).size < 2) return letters.join('');
  let out = letters;
  for (let t = 0; t < 10; t++) {
    out = shuffle(letters, rand);
    if (out.join('') !== letters.join('')) break;
  }
  return out.join('');
}

// ───────────────────────────── Thời khóa biểu ─────────────────────────────

/** Giờ chuông mặc định (có thể sửa từng tiết khi tạo). Sáng tiết 1–5, chiều tiết 6–10. */
export const DEFAULT_BELL_SCHEDULE: Record<number, { start: string; end: string }> = {
  1: { start: '07:00', end: '07:45' },
  2: { start: '07:50', end: '08:35' },
  3: { start: '08:50', end: '09:35' },
  4: { start: '09:40', end: '10:25' },
  5: { start: '10:30', end: '11:15' },
  6: { start: '13:30', end: '14:15' },
  7: { start: '14:20', end: '15:05' },
  8: { start: '15:20', end: '16:05' },
  9: { start: '16:10', end: '16:55' },
  10: { start: '17:00', end: '17:45' },
};

export const TIMETABLE_STATUS_LABELS = {
  SCHEDULED: 'Đã lên lịch',
  TAUGHT: 'Đã dạy',
  CANCELLED: 'Nghỉ',
  RESCHEDULED: 'Đã đổi tiết',
  MAKEUP: 'Dạy bù',
} as const;
export type TimetableStatusCode = keyof typeof TIMETABLE_STATUS_LABELS;
