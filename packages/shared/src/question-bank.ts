/**
 * Ngân hàng câu hỏi: mức độ nhận thức, phát hiện câu trùng, rút câu theo ma trận đề.
 * Dùng chung: API rút câu và tạo đề, web hiện trước số câu còn thiếu.
 */
import { normalizeText, seededShuffle, type AssessmentQuestion, type AssessmentQuestionType, QUESTION_TYPES } from './assessment';

export const BANK_LEVELS = ['NB', 'TH', 'VD', 'VDC'] as const;
export type BankLevel = (typeof BANK_LEVELS)[number];
export const BANK_LEVEL_INFO: Record<BankLevel, { name: string; hint: string }> = {
  NB: { name: 'Nhận biết', hint: 'Nhớ, nhận ra, nêu lại kiến thức' },
  TH: { name: 'Thông hiểu', hint: 'Giải thích, so sánh, cho ví dụ' },
  VD: { name: 'Vận dụng', hint: 'Dùng kiến thức giải quyết tình huống quen thuộc' },
  VDC: { name: 'Vận dụng cao', hint: 'Tình huống mới, tổng hợp nhiều kiến thức' },
};

export const BANK_MAX_IMPORT = 500;
export const BANK_NO_TOPIC = 'Chưa phân chủ đề';

/** Nội dung để so trùng: chữ của đề bài và các phương án (không phân biệt thứ tự phương án, điểm, dấu câu cuối). */
export function bankFingerprint(q: AssessmentQuestion): string {
  const parts: string[] = [q.type, q.prompt, q.image?.id ?? ''];
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      parts.push(...q.options.map((o, i) => `${normalizeText(o)}#${q.optionImages?.[i] ?? ''}`).sort());
      break;
    case 'TRUE_FALSE':
      parts.push(...q.statements.map((s) => normalizeText(s.text)).sort());
      break;
    case 'FILL_BLANK':
      parts.push(q.text);
      break;
    case 'SHORT_ANSWER':
    case 'ESSAY':
      break;
  }
  // Đoạn dẫn khác nhau = câu khác nhau (vd "Theo đoạn văn trên…")
  if (q.intro) parts.push(q.intro);
  return parts.map(normalizeText).join('|');
}

/** Bỏ các thuộc tính chỉ có nghĩa trong một đề cụ thể (phần, vị trí khung của phần, câu khung). */
export function toBankContent(q: AssessmentQuestion): AssessmentQuestion {
  const { section: _s, noteSection: _n, draft: _d, bankId: _b, ...rest } = q;
  return rest as AssessmentQuestion;
}

/** Một ô của ma trận đề: rút `count` câu thỏa điều kiện, mỗi câu `points` điểm. */
export interface MatrixCell {
  /** null = mọi chủ đề */
  topic: string | null;
  type: AssessmentQuestionType;
  /** null = mọi mức độ */
  level: BankLevel | null;
  count: number;
  points: number;
}

export interface BankPoolItem {
  id: string;
  type: AssessmentQuestionType;
  topic: string | null;
  level: BankLevel;
  usedCount: number;
}

export interface MatrixPick {
  /** Mã câu rút được cho từng ô, cùng thứ tự với ma trận */
  picked: string[][];
  shortages: { cell: number; need: number; have: number }[];
}

const fits = (c: MatrixCell, q: BankPoolItem) => q.type === c.type && (c.topic === null || (q.topic ?? BANK_NO_TOPIC) === c.topic) && (c.level === null || q.level === c.level);

/**
 * Rút câu theo ma trận, không câu nào xuất hiện hai lần. Các ô có thể chồng nhau ("mọi chủ đề" và một chủ đề cụ thể),
 * nên dùng ghép cặp tăng dần: nếu còn cách chia để đủ câu thì chắc chắn tìm ra, không báo thiếu oan.
 * Câu ít dùng được ưu tiên; cùng số lần dùng thì ngẫu nhiên theo `seed`.
 */
export function pickByMatrix(pool: BankPoolItem[], cells: MatrixCell[], seed: string): MatrixPick {
  const order = seededShuffle(pool, seed)
    .map((q, i) => ({ q, i }))
    .sort((a, b) => a.q.usedCount - b.q.usedCount || a.i - b.i)
    .map((x) => x.q);
  const owner = new Map<string, number>();
  const slots = cells.map(() => new Set<string>());
  const candidates = cells.map((c) => order.filter((q) => fits(c, q)));

  /** Tìm cho ô `cell` thêm một câu; nếu câu phù hợp đang thuộc ô khác thì thử nhường câu đó và tìm câu thay thế. */
  const grow = (cell: number, seen: Set<string>, visited: Set<number>): boolean => {
    for (const q of candidates[cell]) {
      if (owner.has(q.id) || seen.has(q.id)) continue;
      owner.set(q.id, cell);
      slots[cell].add(q.id);
      return true;
    }
    for (const q of candidates[cell]) {
      const other = owner.get(q.id);
      if (other === undefined || other === cell || visited.has(other) || seen.has(q.id)) continue;
      seen.add(q.id);
      if (grow(other, seen, new Set([...visited, other]))) {
        slots[other].delete(q.id);
        owner.set(q.id, cell);
        slots[cell].add(q.id);
        return true;
      }
    }
    return false;
  };

  const shortages: MatrixPick['shortages'] = [];
  cells.forEach((c, i) => {
    let have = 0;
    while (have < c.count && grow(i, new Set(), new Set([i]))) have++;
    if (have < c.count) shortages.push({ cell: i, need: c.count, have });
  });
  return { picked: slots.map((s) => [...s]), shortages };
}

/** Thứ tự phần trong đề: trắc nghiệm → đúng/sai → điền → trả lời ngắn → tự luận; trong phần: dễ trước khó sau. */
export function matrixOrder(cells: MatrixCell[]): number[] {
  const lv = (l: BankLevel | null) => (l ? BANK_LEVELS.indexOf(l) : 1);
  return cells.map((_, i) => i).sort((a, b) => QUESTION_TYPES.indexOf(cells[a].type) - QUESTION_TYPES.indexOf(cells[b].type) || lv(cells[a].level) - lv(cells[b].level) || a - b);
}

export function validateMatrix(cells: unknown): string[] {
  if (!Array.isArray(cells) || !cells.length) return ['Ma trận chưa có dòng nào'];
  if (cells.length > 100) return ['Ma trận tối đa 100 dòng'];
  const errors: string[] = [];
  let total = 0;
  cells.forEach((raw, i) => {
    const c = raw as Partial<MatrixCell>;
    const n = `Dòng ${i + 1}`;
    if (!c || typeof c !== 'object') return errors.push(`${n}: không hợp lệ`);
    if (!QUESTION_TYPES.includes(c.type as AssessmentQuestionType)) errors.push(`${n}: chưa chọn dạng câu`);
    if (c.level !== null && !BANK_LEVELS.includes(c.level as BankLevel)) errors.push(`${n}: mức độ không hợp lệ`);
    if (c.topic !== null && (typeof c.topic !== 'string' || !c.topic || c.topic.length > 120)) errors.push(`${n}: chủ đề không hợp lệ`);
    if (!Number.isInteger(c.count) || c.count! < 1 || c.count! > 200) errors.push(`${n}: số câu từ 1 đến 200`);
    else total += c.count!;
    if (typeof c.points !== 'number' || !(c.points > 0) || c.points > 100) errors.push(`${n}: điểm mỗi câu phải lớn hơn 0`);
  });
  if (total > 300) errors.push('Tối đa 300 câu một đề');
  return errors;
}

/** Tổng số câu, tổng điểm và tỉ lệ mức độ của ma trận (câu "mọi mức độ" tính riêng). */
export function matrixSummary(cells: MatrixCell[]) {
  const byLevel: Record<BankLevel | 'ANY', number> = { NB: 0, TH: 0, VD: 0, VDC: 0, ANY: 0 };
  let count = 0;
  let points = 0;
  for (const c of cells) {
    count += c.count;
    points += c.count * c.points;
    byLevel[c.level ?? 'ANY'] += c.count * c.points;
  }
  return { count, points: Math.round(points * 100) / 100, byLevel };
}

/** Mẫu ma trận có sẵn; chủ đề để trống (mọi chủ đề) cho thầy cô chọn lại. Tổng điểm mỗi mẫu = 10. */
export const MATRIX_PRESETS: { key: string; name: string; desc: string; cells: MatrixCell[] }[] = [
  {
    key: 'tx15',
    name: 'Kiểm tra 15 phút',
    desc: '10 câu trắc nghiệm một đáp án: 5 nhận biết, 3 thông hiểu, 2 vận dụng.',
    cells: [
      { topic: null, type: 'SINGLE_CHOICE', level: 'NB', count: 5, points: 1 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'TH', count: 3, points: 1 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'VD', count: 2, points: 1 },
    ],
  },
  {
    key: 'dk45',
    name: 'Định kỳ 45 phút',
    desc: 'Trắc nghiệm 3 điểm, đúng/sai 2 điểm, trả lời ngắn 2 điểm, tự luận 3 điểm.',
    cells: [
      { topic: null, type: 'SINGLE_CHOICE', level: 'NB', count: 8, points: 0.25 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'TH', count: 4, points: 0.25 },
      { topic: null, type: 'TRUE_FALSE', level: 'TH', count: 2, points: 1 },
      { topic: null, type: 'SHORT_ANSWER', level: 'TH', count: 4, points: 0.5 },
      { topic: null, type: 'ESSAY', level: 'VD', count: 2, points: 1 },
      { topic: null, type: 'ESSAY', level: 'VDC', count: 1, points: 1 },
    ],
  },
  {
    key: 'tn40',
    name: 'Trắc nghiệm 40 câu',
    desc: '16 nhận biết, 12 thông hiểu, 8 vận dụng, 4 vận dụng cao; 0,25 điểm mỗi câu.',
    cells: [
      { topic: null, type: 'SINGLE_CHOICE', level: 'NB', count: 16, points: 0.25 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'TH', count: 12, points: 0.25 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'VD', count: 8, points: 0.25 },
      { topic: null, type: 'SINGLE_CHOICE', level: 'VDC', count: 4, points: 0.25 },
    ],
  },
];

/** Nhận xét độ khó thực tế từ tỉ lệ điểm đạt trung bình (0–100). Dưới 10 lượt làm thì chưa kết luận. */
export function difficultyNote(rate: number | null, seen: number): { label: string; tone: 'neutral' | 'positive' | 'warning' | 'critical' } {
  if (rate === null || seen < 10) return { label: seen ? `Mới ${seen} lượt làm` : 'Chưa có số liệu', tone: 'neutral' };
  if (rate >= 85) return { label: 'Dễ', tone: 'positive' };
  if (rate >= 50) return { label: 'Vừa sức', tone: 'positive' };
  if (rate >= 25) return { label: 'Khó', tone: 'warning' };
  return { label: 'Rất khó, nên xem lại', tone: 'critical' };
}
