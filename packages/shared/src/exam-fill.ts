/**
 * Đề tạo từ mẫu: điền câu hỏi thầy cô dán / tải lên vào các câu khung (✎), và sinh "khung soạn đề"
 * (văn bản đúng định dạng nhập đề) cho từng phần hoặc cả đề — để soạn trong Word rồi tải lên lại.
 *
 * Định dạng khung (bộ đọc đề nhận được):
 *   [Phần] PART 5 – INCOMPLETE SENTENCES      ← mở một phần (khớp tên phần của đề)
 *   [Đoạn dẫn]                                ← các dòng sau là bài đọc / hướng dẫn dùng chung
 *   Questions 32–34 refer to the following conversation.
 *   Question 32. What is the man doing?
 *   (A) …  (B) …  (C) …  (D) …
 *   Answer: B
 */
import type { AssessmentQuestion } from './assessment';
import { lettersOnly } from './exam-layout';

export type SampleLang = 'vi' | 'en' | 'zh';

const sec = (q: AssessmentQuestion | undefined) => q?.section ?? '';
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, ' ')
    .trim();

/** Các phần liền nhau (cùng tên phần) của đề: [chỉ số đầu, chỉ số cuối]. */
export function sectionRuns(qs: AssessmentQuestion[]): [number, number][] {
  const out: [number, number][] = [];
  qs.forEach((q, i) => {
    if (i > 0 && sec(qs[i - 1]) === sec(q)) out[out.length - 1][1] = i;
    else out.push([i, i]);
  });
  return out;
}

const PLACEHOLDER_OPTION = /^\[(?:phương án|phuong an)\b/i;
/** Phương án cố định của mẫu (TRUE/FALSE/NOT GIVEN, √/×, A/B/C chỉ chữ cái…) — thầy cô chỉ cần ghi đáp án. */
export function hasFixedOptions(q: AssessmentQuestion): boolean {
  return (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && q.options.length > 0 && !q.options.some((o) => PLACEHOLDER_OPTION.test(o.trim()));
}

const SHORTHAND: Record<string, string[]> = {
  t: ['true', 'dung', 'đúng'],
  f: ['false', 'sai'],
  ng: ['not given'],
  y: ['yes'],
  n: ['no'],
  d: ['dung', 'đúng'],
  s: ['sai'],
  v: ['√', '✓'],
  x: ['×', '✗'],
};

/** Chỉ số phương án ứng với đáp án viết tắt / viết đủ ("NG", "not given", "C", "√"). */
function optionIndex(options: string[], value: string): number {
  const v = value.trim();
  if (!v) return -1;
  const f = fold(v);
  let i = options.findIndex((o) => fold(o) === f || o.trim() === v);
  if (i >= 0) return i;
  const alt = SHORTHAND[f] ?? (v === '✓' ? SHORTHAND.v : v === '✗' ? SHORTHAND.x : undefined);
  if (alt) {
    i = options.findIndex((o) => alt.includes(o.trim().toLowerCase()) || alt.includes(fold(o)));
    if (i >= 0) return i;
  }
  const m = /^\(?([A-Ha-h])\)?\.?$/.exec(v);
  if (m) {
    const k = m[1].toUpperCase().charCodeAt(0) - 65;
    if (k < options.length) return k;
  }
  return -1;
}

const isPlaceholderText = (s: string) => /\[[^\]]+\]/.test(s);

/** Phần thân câu (phương án, ý, đoạn điền) giống hệt câu khung — tức là chưa soạn. */
function sameBody(a: AssessmentQuestion, b: AssessmentQuestion): boolean {
  if (a.type !== b.type) return false;
  const norm = (xs: string[]) => xs.map((x) => x.trim()).join('\u0001');
  switch (a.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE':
      return norm(a.options) === norm((b as typeof a).options);
    case 'TRUE_FALSE':
      return norm(a.statements.map((s) => s.text)) === norm((b as typeof a).statements.map((s) => s.text));
    case 'FILL_BLANK':
      return a.text.trim() === (b as typeof a).text.trim();
    case 'SHORT_ANSWER':
      return norm(a.accepted) === norm((b as typeof a).accepted);
    case 'ESSAY':
      return true;
  }
}

/**
 * Ghép câu mới vào chỗ câu khung: giữ điểm và tên phần; đoạn dẫn lấy của câu mới nếu có.
 * Câu khung có phương án cố định mà câu dán chỉ ghi đáp án ("Answer: NOT GIVEN") → giữ phương án, chọn đúng đáp án.
 * Trả null nếu câu dán vẫn là khung chưa soạn (giữ nguyên câu khung).
 */
export function mergeIntoDraft(old: AssessmentQuestion, nu: AssessmentQuestion, answered = true): AssessmentQuestion | null {
  const samePrompt = nu.prompt.trim() === old.prompt.trim() || !nu.prompt.trim();
  if (samePrompt && isPlaceholderText(old.prompt) && !answered) return null;
  // Câu nghe / tranh: giữ nguyên lời câu khung, chưa ghi đáp án → vẫn là khung
  if (samePrompt && !answered && (nu.type === 'ESSAY' || nu.type === 'SHORT_ANSWER') && old.type !== nu.type) return null;
  if (samePrompt && sameBody(old, nu) && (!answered || nu.type === 'ESSAY' || nu.type === 'FILL_BLANK')) return null;
  const prompt = nu.prompt.trim() ? nu.prompt : old.prompt;
  const keep = { points: old.points, ...(old.section ? { section: old.section } : {}) };
  const intro = nu.intro ?? old.intro;
  let q: AssessmentQuestion;
  if (old.type === 'SINGLE_CHOICE' && hasFixedOptions(old) && (nu.type === 'SHORT_ANSWER' || nu.type === 'ESSAY' || (nu.type === 'SINGLE_CHOICE' && !nu.options.length))) {
    const value = nu.type === 'SHORT_ANSWER' ? (nu.accepted[0] ?? '') : '';
    const k = optionIndex(old.options, value);
    q = { ...nu, type: 'SINGLE_CHOICE', prompt, options: [...old.options], answer: k >= 0 ? k : old.answer, ...keep } as AssessmentQuestion;
    delete (q as Partial<{ accepted: unknown; guide: unknown }>).accepted;
    delete (q as Partial<{ accepted: unknown; guide: unknown }>).guide;
  } else q = { ...nu, prompt, ...keep } as AssessmentQuestion;
  delete q.draft;
  if (intro) q.intro = intro;
  else delete q.intro;
  const note = nu.note ?? old.note;
  if (note !== undefined) q.note = note;
  if (nu.note === undefined && old.notePos) q.notePos = old.notePos;
  if (nu.note === undefined && old.noteSection !== undefined) q.noteSection = old.noteSection;
  return q;
}

/** Tên phần trong file có khớp tên phần của đề không ("Part 5", "PHẦN II", tên đầy đủ). */
function headingMatches(heading: string, title: string): number {
  const h = fold(heading);
  const t = fold(title);
  if (!h || !t) return 0;
  if (h === t) return 3;
  if (t.includes(h) || h.includes(t)) return 2;
  const key = (s: string) => /^(?:phan|part|section|task|bai)\s+([ivx]+|\d+)\b/.exec(s)?.[1] ?? /^([ivx]+|[a-e]|\d+)\b/.exec(s)?.[1];
  const a = key(h);
  return a && a === key(t) ? 1 : 0;
}

export interface FillResult {
  questions: AssessmentQuestion[];
  /** Số câu khung đã được thay */
  replaced: number;
  /** Số câu thêm mới (dư so với số câu khung) */
  added: number;
  /** Số câu trong file vẫn là khung chưa soạn — bỏ qua */
  skipped: number;
}

/**
 * Điền câu nhận được vào câu khung.
 *  - `onlyRun`: chỉ số một câu thuộc phần cần dán → mọi câu vào phần đó.
 *  - Không có `onlyRun`: câu có tiêu đề phần khớp tên phần của đề → vào phần đó; còn lại điền lần lượt các câu khung còn trống.
 * Câu dư được thêm vào cuối phần (hoặc cuối đề).
 */
export function fillDrafts(qs: AssessmentQuestion[], incoming: AssessmentQuestion[], opts: { headings?: (string | null)[]; answered?: boolean[]; onlyRun?: number } = {}): FillResult {
  const out = qs.slice();
  const runs = sectionRuns(qs);
  const runOf = (i: number) => runs.findIndex(([s, e]) => i >= s && i <= e);
  // Nhóm câu nhận được theo phần đích (-1 = chưa xác định)
  const target: number[] = incoming.map((_, k) => {
    if (opts.onlyRun !== undefined) return runOf(opts.onlyRun);
    const h = opts.headings?.[k];
    if (!h) return -1;
    let best = -1;
    let score = 0;
    runs.forEach(([s], r) => {
      const sc = headingMatches(h, sec(qs[s]));
      if (sc > score) {
        score = sc;
        best = r;
      }
    });
    return best;
  });
  const extras = new Map<number, AssessmentQuestion[]>();
  const used = new Set<number>();
  let replaced = 0;
  let skipped = 0;
  const place = (k: number, slot: number | undefined, r: number) => {
    const nu = incoming[k];
    if (slot !== undefined) {
      used.add(slot);
      const m = mergeIntoDraft(qs[slot], nu, opts.answered?.[k] ?? true);
      if (m) {
        out[slot] = m;
        replaced++;
      } else skipped++;
      return;
    }
    const title = r >= 0 ? sec(qs[runs[r][0]]) : sec(qs[qs.length - 1]);
    const list = extras.get(r) ?? [];
    list.push(title ? ({ ...nu, section: title } as AssessmentQuestion) : nu);
    extras.set(r, list);
  };
  const freeIn = (r: number) => {
    const [s, e] = runs[r];
    for (let i = s; i <= e; i++) if (qs[i].draft && !used.has(i)) return i;
    return undefined;
  };
  // Lượt 1: câu đã biết phần
  incoming.forEach((_, k) => target[k] >= 0 && place(k, freeIn(target[k]), target[k]));
  // Lượt 2: câu chưa biết phần → câu khung trống kế tiếp trong cả đề
  incoming.forEach((_, k) => {
    if (target[k] >= 0) return;
    const slot = qs.findIndex((q, i) => q.draft && !used.has(i));
    place(k, slot >= 0 ? slot : undefined, slot >= 0 ? runOf(slot) : -1);
  });
  // Chèn câu dư vào cuối từng phần (từ phần cuối lên để chỉ số không lệch)
  let added = 0;
  const result = out.slice();
  [...extras.entries()]
    .sort((a, b) => b[0] - a[0])
    .forEach(([r, list]) => {
      added += list.length;
      const at = r >= 0 ? runs[r][1] + 1 : result.length;
      result.splice(at, 0, ...list);
    });
  return { questions: result, replaced, added, skipped };
}

// ───────────── Khung soạn đề / mẫu cách soạn ─────────────

const VI_MARK = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

/** Ngôn ngữ của phần (để mẫu ghi "Câu / Question / 第…题" cho tự nhiên). */
export function sampleLang(run: AssessmentQuestion[]): SampleLang {
  const text = run
    .slice(0, 6)
    .map((q) => `${q.intro ?? ''} ${q.prompt}`)
    .join(' ')
    .replace(/\[[^\]]*\]/g, ' ');
  if (/[一-鿿]/.test(text + sec(run[0]))) return 'zh';
  const latin = text + ' ' + (sec(run[0]) || '');
  if (VI_MARK.test(latin)) return 'vi';
  return /[a-z]{3}/i.test(latin) ? 'en' : 'vi';
}

const WORDS: Record<SampleLang, { q: (n: number) => string; ans: string }> = {
  vi: { q: (n) => `Câu ${n}`, ans: 'Đáp án:' },
  en: { q: (n) => `Question ${n}`, ans: 'Answer:' },
  zh: { q: (n) => `第${n}题`, ans: '答案：' },
};

const TAGS: Partial<Record<AssessmentQuestion['type'], string>> = {
  MULTIPLE_CHOICE: '[Nhiều đáp án]',
  TRUE_FALSE: '[Đúng/Sai]',
  SHORT_ANSWER: '[Trả lời ngắn]',
  FILL_BLANK: '[Điền khuyết]',
  ESSAY: '[Tự luận]',
};

/** Một câu viết theo định dạng nhập đề. `example`: nội dung ví dụ thật thay cho chỗ trống […]. */
function questionText(q: AssessmentQuestion, n: number, lang: SampleLang, example: boolean): string[] {
  const w = WORDS[lang];
  const tag = TAGS[q.type];
  const ex = example ? EXAMPLES[lang] : null;
  // Ví dụ: câu khung chỉ có chỗ trống "[…]" → thay bằng câu ví dụ thật cùng dạng
  const isGenericPrompt = !!ex && /^\[[^\]]*\]$/.test(q.prompt.trim());
  const letterOnly = hasFixedOptions(q) && lettersOnly((q as { options: string[] }).options);
  let prompt = q.prompt;
  if (ex && letterOnly) prompt = ''; // câu nghe / tranh: chỉ cần ghi đáp án
  else if (ex && isGenericPrompt) prompt = hasFixedOptions(q) ? ex.statements[0] : ex.prompt[q.type];
  else if (ex) prompt = q.prompt.replace(/\[([^\]]*)\]/g, '$1'); // ví dụ: bỏ ngoặc chỗ cần soạn
  const head = `${w.q(n)}${tag ? ` ${tag}` : ''}${lang === 'zh' ? ' ' : '.'}${prompt ? `${lang === 'zh' ? '' : ' '}${prompt}` : ''}`;
  const lines = [head];
  switch (q.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      const fixed = hasFixedOptions(q);
      if (fixed) {
        // Phương án cố định: chỉ ghi đáp án là đủ
        const pick = example ? q.options[Math.min(q.options.length - 1, 1)] : '';
        lines.push(`${w.ans} ${lettersOnly(q.options) ? (example ? 'B' : '') : pick}`.trimEnd());
        break;
      }
      const opts = ex ? q.options.map((o, k) => (PLACEHOLDER_OPTION.test(o.trim()) ? (ex.options[k] ?? o) : o)) : q.options;
      const paren = lang === 'en';
      opts.forEach((o, k) => lines.push(`${paren ? `(${String.fromCharCode(65 + k)})` : `${String.fromCharCode(65 + k)}.`} ${o}`));
      lines.push(`${w.ans} ${example ? (q.type === 'MULTIPLE_CHOICE' ? 'A, C' : 'B') : ''}`.trimEnd());
      break;
    }
    case 'TRUE_FALSE':
      q.statements.forEach((s, k) => lines.push(`${String.fromCharCode(97 + k)}) ${ex && isGenericPrompt ? (ex.statements[k] ?? s.text) : s.text}`));
      lines.push(`${w.ans} ${example ? q.statements.map((_, k) => `${String.fromCharCode(97 + k)}-${k % 3 === 1 ? 'S' : 'Đ'}`).join(', ') : ''}`.trimEnd());
      break;
    case 'SHORT_ANSWER':
      lines.push(`${w.ans} ${ex ? (isGenericPrompt ? ex.short : (ex.shortWord ?? '')) : ''}`.trimEnd());
      break;
    case 'FILL_BLANK':
      lines.push(example && ex ? ex.fill : q.text);
      break;
    case 'ESSAY':
      lines.push('Hướng dẫn chấm:', ...(q.guide?.trim() ? q.guide.split('\n') : example ? ['- Ý 1: … điểm', '- Ý 2: … điểm'] : ['- …']));
      break;
  }
  return lines;
}

const EXAMPLES: Record<
  SampleLang,
  { prompt: Record<AssessmentQuestion['type'], string>; options: string[]; statements: string[]; short: string; shortWord?: string; fill: string }
> = {
  vi: {
    prompt: {
      SINGLE_CHOICE: 'Nghiệm của phương trình 2x − 6 = 0 là',
      MULTIPLE_CHOICE: 'Những số nào sau đây là số nguyên tố?',
      TRUE_FALSE: 'Cho hàm số y = x² − 4x + 3.',
      SHORT_ANSWER: 'Tính giá trị của biểu thức 2³ + 5.',
      FILL_BLANK: 'Điền vào chỗ trống:',
      ESSAY: 'Giải phương trình x² − 5x + 6 = 0.',
    },
    options: ['x = 2', 'x = 3', 'x = −3', 'x = 6'],
    statements: ['Đồ thị hàm số cắt trục tung tại điểm (0; 3).', 'Hàm số đồng biến trên khoảng (−∞; 2).', 'Hàm số đạt giá trị nhỏ nhất bằng −1.', 'Đồ thị nhận đường thẳng x = 2 làm trục đối xứng.'],
    short: '13',
    shortWord: '13',
    fill: 'Nước sôi ở [100] °C ở áp suất tiêu chuẩn.',
  },
  en: {
    prompt: {
      SINGLE_CHOICE: 'She ______ to school by bus every day.',
      MULTIPLE_CHOICE: 'Which TWO activities does the speaker recommend?',
      TRUE_FALSE: 'Read the statements about the passage.',
      SHORT_ANSWER: 'The meeting will be held in the ______.',
      FILL_BLANK: 'Complete the notes:',
      ESSAY: 'Some people think that children should start school at a very early age. Discuss both views and give your own opinion.',
    },
    options: ['go', 'goes', 'going', 'gone'],
    statements: ['The museum opened in 1990.', 'Entry is free on Sundays.', 'Visitors may take photos.', 'The café closes at 5 p.m.'],
    short: 'library | the library',
    shortWord: 'library',
    fill: 'The tour starts at [9.30|9:30] and costs [£12].',
  },
  zh: {
    prompt: {
      SINGLE_CHOICE: '他是哪国人？',
      MULTIPLE_CHOICE: '下面哪些是水果？',
      TRUE_FALSE: '判断下列句子是否正确。',
      SHORT_ANSWER: '“我”的拼音是什么？',
      FILL_BLANK: '选词填空：',
      ESSAY: '请用“周末、朋友、电影、高兴、一起”写一篇80字的短文。',
    },
    options: ['中国人', '美国人', '日本人'],
    statements: ['他今天很忙。', '他明天去北京。', '他喜欢喝茶。', '他有一个妹妹。'],
    short: 'wǒ',
    shortWord: 'wǒ',
    fill: '我[每天]早上七点起床。',
  },
};

/**
 * Khung soạn đề cho một dãy câu (một phần hoặc cả đề): mỗi phần mở bằng "[Phần] tên phần",
 * đoạn dẫn mở bằng "[Đoạn dẫn]". Câu được đánh số liên tục theo vị trí trong đề (`startNo`).
 */
export function skeletonText(qs: AssessmentQuestion[], opts: { startNo?: number; headings?: boolean; lang?: SampleLang } = {}): string {
  const lines: string[] = [];
  const start = opts.startNo ?? 1;
  qs.forEach((q, i) => {
    const newRun = i === 0 || sec(qs[i - 1]) !== sec(q);
    if (newRun && opts.headings !== false && sec(q)) lines.push('', `[Phần] ${sec(q)}`);
    const lang = opts.lang ?? sampleLang(qs.slice(sectionStart(qs, i), sectionStart(qs, i) + 6));
    if (q.intro?.trim()) lines.push('', '[Đoạn dẫn]', ...q.intro.trim().split('\n'));
    lines.push('', ...questionText(q, start + i, lang, false));
  });
  return lines.join('\n').trim();
}

function sectionStart(qs: AssessmentQuestion[], i: number) {
  let s = i;
  while (s > 0 && sec(qs[s - 1]) === sec(qs[i])) s--;
  return s;
}

/**
 * Mẫu cách soạn một phần: 2 câu đầu của phần (kèm đoạn dẫn), viết bằng nội dung ví dụ,
 * thêm câu đầu của nhóm có đoạn dẫn kế tiếp (bài đọc / hội thoại thứ hai) nếu có.
 */
export function sectionExample(run: AssessmentQuestion[], startNo = 1, forceLang?: SampleLang): string {
  if (!run.length) return '';
  const lang = forceLang ?? sampleLang(run);
  const pick: number[] = [0];
  if (run.length > 1 && !run[1].intro) pick.push(1);
  const nextGroup = run.findIndex((q, i) => i > 1 && !!q.intro);
  if (nextGroup > 0) pick.push(nextGroup);
  const lines: string[] = [];
  pick.forEach((i) => {
    const q = run[i];
    if (q.intro?.trim()) lines.push('', '[Đoạn dẫn]', ...q.intro.trim().split('\n'));
    lines.push('', ...questionText(q, startNo + i, lang, true));
  });
  return lines.join('\n').trim();
}
