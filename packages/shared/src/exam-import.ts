/**
 * Nhập đề từ file: chuyển các đoạn văn (đọc từ Word/văn bản) thành trò chơi Đố vui / Đúng-Sai.
 * Dùng chung: API đọc .docx rồi gọi parseExam(); web dùng trực tiếp cho nội dung dán vào.
 *
 * Nhận diện:
 *  - Câu hỏi: "Câu 1:", "Câu 1.", "Bài 2)", "1." , "1)" — hoặc dòng thường đứng trước các phương án.
 *  - Phương án: "A." "A)" "a." (một hoặc nhiều phương án trên cùng dòng). Dấu * trước phương án = đáp án đúng.
 *  - Đáp án: dòng "Đáp án: B" / "ĐA: B" / "Chọn B"; bảng đáp án cuối đề ("1.B 2.C", "1-B; 2-C", "Câu 1: B");
 *    phương án được in đậm / gạch chân / tô màu đỏ / highlight (chỉ khi đúng MỘT phương án được nhấn mạnh).
 *  - Đúng/Sai: phương án chỉ gồm "Đúng"/"Sai"; hoặc câu có các ý a) b) c) d) với đáp án dạng "a-Đ, b-S…".
 *  - "Giải thích:" / "Hướng dẫn:" / "Lời giải:" → lời giải thích.
 */
import type { GameDataMap, QuizItem, TrueFalseItem } from './games';

export interface ExamParagraph {
  text: string;
  /** Ký tự nào được nhấn mạnh (đậm/gạch chân/đỏ/highlight). Cùng độ dài với text. */
  mask?: boolean[];
  /** Cấp danh sách tự động của Word (numbering), nếu có */
  level?: number | null;
}

export interface ExamImportResult {
  title: string;
  template: 'QUIZ' | 'TRUE_FALSE';
  data: GameDataMap['QUIZ'] | GameDataMap['TRUE_FALSE'];
  stats: { questions: number; withAnswer: number; trueFalse: number };
  warnings: string[];
}

interface Opt {
  label: string;
  text: string;
  star: boolean;
  marked: boolean;
}
interface Q {
  no: number | null;
  prompt: string;
  promptMarked: boolean;
  opts: Opt[];
  answerLine: string | null;
  explain: string;
}

const MAX_ITEMS = 60;

const norm = (s: string) => s.normalize('NFC').replace(/[ \t]/g, ' ').replace(/\s+/g, ' ').trim();
const fold = (s: string) =>
  norm(s)
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

/** Chuẩn hóa đoạn văn, giữ mặt nạ nhấn mạnh khớp vị trí ký tự. */
export function cleanParagraph(p: ExamParagraph): { text: string; mask: boolean[]; level: number | null } {
  const raw = p.text.normalize('NFC');
  const out: string[] = [];
  const mask: boolean[] = [];
  let lastSpace = true;
  for (let i = 0; i < raw.length; i++) {
    const ch = /[\s ]/.test(raw[i]) ? ' ' : raw[i];
    if (ch === ' ' && lastSpace) continue;
    out.push(ch);
    mask.push(!!p.mask?.[i]);
    lastSpace = ch === ' ';
  }
  while (out.length && out[out.length - 1] === ' ') {
    out.pop();
    mask.pop();
  }
  return { text: out.join(''), mask, level: p.level ?? null };
}

const anyMarked = (mask: boolean[], from: number, to: number, text: string) => {
  let letters = 0;
  let marked = 0;
  for (let i = from; i < to; i++) {
    if (/\S/.test(text[i])) {
      letters++;
      if (mask[i]) marked++;
    }
  }
  return letters > 0 && marked / letters >= 0.6;
};

const Q_START = /^(?:câu|cau|bài|bai|question)\s*(\d{1,3})\s*[:.)\-–]?\s*/i;
const Q_NUM = /^(\d{1,3})\s*[.)]\s+(?=\S)/;
const OPT_UP = /^\*?\s*([A-F])\s*[.)]\s*/;
const OPT_LOW = /^\*?\s*([a-f])\s*[.)]\s*/;
const INLINE_OPT = /(?:^|\s)(\*?)\s*([A-F])\s*[.)]\s+/g;
const ANSWER_LINE = /^(?:đáp án|dap an|đa|da|chọn|chon|answer|key)\s*(?:đúng)?\s*[:.\-–]?\s*(.+)$/i;
const EXPLAIN_LINE = /^(?:giải thích|giai thich|hướng dẫn|huong dan|lời giải|loi giai|gợi ý)\s*[:.\-–]\s*(.*)$/i;
const KEY_HEADING = /^(?:bảng\s+)?(?:đáp án|dap an|hướng dẫn chấm|huong dan cham)\b[^a-z0-9]*$/i;
const SECTION = /^(?:phần|phan|part)\s+([ivx\d]+)\b/i;

/** Tách các phương án trên cùng một dòng: "A. x  B. y  C. z" */
function splitInline(text: string, mask: boolean[]): Opt[] | null {
  const hits: { idx: number; start: number; label: string; star: boolean }[] = [];
  INLINE_OPT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_OPT.exec(text))) {
    const idx = m.index + (m[0].startsWith(' ') ? 1 : 0);
    hits.push({ idx, start: m.index + m[0].length, label: m[2], star: m[1] === '*' });
  }
  if (hits.length < 2 || hits[0].idx !== 0) return null;
  // Nhãn phải liên tiếp A, B, C…
  if (!hits.every((h, i) => h.label.charCodeAt(0) === 65 + i)) return null;
  return hits.map((h, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].idx : text.length;
    return { label: h.label, text: norm(text.slice(h.start, end)), star: h.star, marked: anyMarked(mask, h.start, end, text) };
  });
}

/** Đọc đáp án dạng chữ cái: "B", "b", "(B)", "Phương án B". */
function letterOf(s: string): number | null {
  const m = /(?:^|[^a-z])([a-f])(?:$|[^a-z])/i.exec(fold(s).replace(/phuong an/g, ''));
  return m ? m[1].toLowerCase().charCodeAt(0) - 97 : null;
}

/** "Đ S Đ S" / "a-Đ, b-S" / "Đúng, Sai" → [true,false,...] */
function tfSeq(s: string): boolean[] {
  const f = fold(s);
  const out: boolean[] = [];
  const re = /(?:^|[^a-z])(dung|sai|d|s|true|false|t|f)(?=$|[^a-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f))) out.push(['dung', 'd', 'true', 't'].includes(m[1]));
  return out;
}

const isTrueWord = (s: string) => ['dung', 'd', 'true', 'đ'].includes(fold(s).replace(/[.\s]/g, ''));
const isFalseWord = (s: string) => ['sai', 's', 'false'].includes(fold(s).replace(/[.\s]/g, ''));

/** Bảng đáp án cuối đề → { số câu: chuỗi đáp án } */
export function parseKey(lines: string[]): Map<number, string> {
  const map = new Map<number, string>();
  const text = lines.join(' \n ');
  // "Câu 1: B", "1.B", "1-B", "1B", "1) B"
  const re = /(?:câu|cau|question)?\s*(\d{1,3})\s*[.:)\-–]?\s*\(?([A-F])(?![a-zà-ỹ])/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) if (!map.has(Number(m[1]))) map.set(Number(m[1]), m[2].toUpperCase());
  // Đúng/Sai theo câu: "Câu 13: a-Đ b-S c-Đ d-S" (mỗi câu một dòng)
  for (const line of lines) {
    const head = /^(?:câu|cau)?\s*(\d{1,3})\s*[.:)\-–]\s*(.+)$/i.exec(line);
    if (head && /[a-d]\s*[).:\-–]?\s*(đ|s|đúng|sai)\b/i.test(head[2])) map.set(Number(head[1]), head[2]);
  }
  // Bảng 2 dòng: "Câu | 1 | 2 | 3" và "Đáp án | B | C | A"
  for (let i = 0; i + 1 < lines.length; i++) {
    const nums = lines[i].match(/\d{1,3}/g);
    const ans = lines[i + 1].replace(/^(đáp án|dap an|đa)\s*/i, '').match(/\b[A-F]\b/g);
    if (nums && ans && nums.length >= 3 && nums.length === ans.length) nums.forEach((n, k) => map.set(Number(n), ans[k]));
  }
  return map;
}

export function parseExam(paragraphs: ExamParagraph[]): ExamImportResult {
  const warnings: string[] = [];
  const lines = paragraphs.map(cleanParagraph).filter((l) => l.text.length > 0);

  // 1) Tách phần bảng đáp án ở cuối đề (nếu có)
  let keyStart = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (KEY_HEADING.test(lines[i].text)) {
      keyStart = i;
      break;
    }
  }
  const body = keyStart >= 0 ? lines.slice(0, keyStart) : lines;
  const key = keyStart >= 0 ? parseKey(lines.slice(keyStart + 1).map((l) => l.text)) : new Map<number, string>();

  // 2) Tiêu đề: dòng đầu trước câu hỏi đầu tiên
  let title = '';
  for (const l of body) {
    if (Q_START.test(l.text) || Q_NUM.test(l.text) || OPT_UP.test(l.text)) break;
    if (!title || /kiểm tra|kiem tra|đề|ôn tập|on tap|bài tập/i.test(l.text)) {
      if (!title || /kiểm tra|kiem tra|ôn tập|on tap/i.test(l.text)) title = l.text.slice(0, 200);
    }
  }

  // 3) Duyệt thân đề
  const qs: Q[] = [];
  let cur: Q | null = null;
  let mode: 'prompt' | 'opts' | 'explain' = 'prompt';
  const start = (no: number | null, prompt: string, promptMarked: boolean) => {
    cur = { no, prompt, promptMarked, opts: [], answerLine: null, explain: '' };
    qs.push(cur);
    mode = 'prompt';
  };

  for (const l of body) {
    const t = l.text;
    if (SECTION.test(t) && t.length < 120) {
      cur = null;
      continue;
    }
    let m = Q_START.exec(t);
    if (m) {
      const rest = t.slice(m[0].length);
      start(Number(m[1]), rest, anyMarked(l.mask, m[0].length, t.length, t));
      // Câu hỏi và phương án chung một dòng: "Câu 1: ... A. x B. y"
      const inl = /\sA\s*[.)]\s/.exec(rest);
      if (inl) {
        const off = m[0].length + inl.index + 1;
        const opts = splitInline(t.slice(off), l.mask.slice(off));
        if (opts) {
          cur!.prompt = norm(t.slice(m[0].length, off));
          cur!.opts.push(...opts);
          mode = 'opts';
        }
      }
      continue;
    }
    if (!cur && Q_NUM.test(t) && !OPT_UP.test(t)) {
      m = Q_NUM.exec(t)!;
      start(Number(m[1]), t.slice(m[0].length), false);
      continue;
    }

    const ans = ANSWER_LINE.exec(t);
    if (ans && cur && t.length < 160) {
      (cur as Q).answerLine = ans[1];
      continue;
    }
    const ex = EXPLAIN_LINE.exec(t);
    if (ex && cur) {
      (cur as Q).explain = ex[1];
      mode = 'explain';
      continue;
    }

    const inline = splitInline(t, l.mask);
    if (inline) {
      if (!cur) start(null, '', false);
      (cur as unknown as Q).opts.push(...inline);
      mode = 'opts';
      continue;
    }
    const up = OPT_UP.exec(t);
    const low = up ? null : OPT_LOW.exec(t);
    const om = up ?? low;
    if (om && cur) {
      const q = cur as Q;
      const expected = String.fromCharCode((up ? 65 : 97) + q.opts.length);
      if (om[1] === expected) {
        const from = om[0].length;
        q.opts.push({ label: om[1], text: t.slice(from), star: t.trimStart().startsWith('*'), marked: anyMarked(l.mask, from, t.length, t) });
        mode = 'opts';
        continue;
      }
    }
    // Phương án là danh sách tự động của Word (không có chữ A. B. trong văn bản)
    if (cur && l.level !== null && l.level > 0 && mode !== 'explain') {
      const q = cur as Q;
      q.opts.push({ label: String.fromCharCode(65 + q.opts.length), text: t, star: false, marked: anyMarked(l.mask, 0, t.length, t) });
      mode = 'opts';
      continue;
    }

    // Dòng thường
    if (!cur || mode === 'opts') {
      // đã có phương án → dòng mới là câu hỏi mới (đề không đánh số)
      if (cur && (cur as Q).opts.length >= 2 && mode === 'opts') start(null, t, false);
      else if (!cur) {
        if (title && t === title) continue;
        start(null, t, false);
      } else (cur as Q).opts[(cur as Q).opts.length - 1].text += ` ${t}`;
      continue;
    }
    if (mode === 'explain') (cur as Q).explain += ` ${t}`;
    else (cur as Q).prompt = norm(`${(cur as Q).prompt} ${t}`);
  }

  // 4) Xác định đáp án & chuyển đổi
  const quiz: QuizItem[] = [];
  const tf: TrueFalseItem[] = [];
  const missing: string[] = [];
  let withAnswer = 0;
  let tfCount = 0;
  let idx = 0;

  for (const q of qs) {
    idx++;
    const label = `Câu ${q.no ?? idx}`;
    const opts = q.opts.filter((o) => o.text.trim());
    if (!q.prompt.trim() && !opts.length) continue;
    if (opts.length < 2) {
      warnings.push(`${label}: không tìm thấy phương án trả lời — đã bỏ qua (câu tự luận/trả lời ngắn).`);
      continue;
    }
    const keyText = q.answerLine ?? (q.no !== null ? key.get(q.no) : undefined) ?? null;
    const lowerLabels = opts.every((o) => /[a-f]/.test(o.label));
    const explain = norm(q.explain) || undefined;

    // a) Câu Đúng/Sai nhiều ý (a, b, c, d)
    if (lowerLabels) {
      const seq = keyText ? tfSeq(keyText) : [];
      const marks = opts.map((o) => o.marked);
      opts.forEach((o, k) => {
        let ans: boolean | null = seq.length === opts.length ? seq[k] : null;
        // Ý ghi sẵn "(Đ)"/"(S)" ở cuối
        const tail = /\((đ|s|đúng|sai)\)\s*$/i.exec(o.text);
        if (ans === null && tail) ans = isTrueWord(tail[1]);
        if (ans === null && marks.some(Boolean) && !marks.every(Boolean)) ans = marks[k];
        if (ans === null) missing.push(`${label}${o.label}`);
        else withAnswer++;
        tf.push({ statement: norm(`${q.prompt ? `${q.prompt} — ` : ''}${o.label}) ${o.text.replace(/\((đ|s|đúng|sai)\)\s*$/i, '')}`).slice(0, 1000), answer: ans ?? true, explain });
        tfCount++;
      });
      continue;
    }

    // b) Trắc nghiệm nhiều lựa chọn
    let answer: number | null = null;
    if (keyText) {
      const tfa = opts.length === 2 && isTrueWord(opts[0].text) && isFalseWord(opts[1].text) ? tfSeq(keyText) : [];
      answer = tfa.length ? (tfa[0] ? 0 : 1) : letterOf(keyText);
    }
    if (answer === null) {
      const stars = opts.map((o, k) => (o.star ? k : -1)).filter((k) => k >= 0);
      if (stars.length === 1) answer = stars[0];
    }
    if (answer === null) {
      const marked = opts.map((o, k) => (o.marked ? k : -1)).filter((k) => k >= 0);
      if (marked.length === 1) answer = marked[0];
    }
    if (answer !== null && (answer < 0 || answer >= opts.length)) answer = null;
    if (answer === null) missing.push(label);
    else withAnswer++;

    const texts = opts.map((o) => norm(o.text.replace(/^\*\s*/, ''))).slice(0, 6);
    if (opts.length > 6) warnings.push(`${label}: có hơn 6 phương án, chỉ giữ 6 phương án đầu.`);
    const isTF = texts.length === 2 && isTrueWord(texts[0]) && isFalseWord(texts[1]);
    if (isTF) {
      tf.push({ statement: norm(q.prompt).slice(0, 1000), answer: (answer ?? 0) === 0, explain });
      tfCount++;
    }
    quiz.push({ prompt: norm(q.prompt).slice(0, 1000) || '(Chưa có nội dung câu hỏi)', options: texts.map((x) => x.slice(0, 300)), answer: Math.min(answer ?? 0, texts.length - 1), explain });
  }

  if (missing.length) {
    warnings.unshift(
      `Chưa xác định được đáp án đúng cho: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? `… (${missing.length} mục)` : ''}. Đã tạm chọn phương án đầu — thầy cô kiểm tra lại trước khi lưu.`,
    );
  }

  // 5) Chọn mẫu: toàn bộ là Đúng/Sai → mẫu Đúng/Sai; còn lại → Đố vui (ý Đúng/Sai thành câu 2 phương án)
  const allTF = tf.length > 0 && quiz.length === tf.filter((x) => quiz.some((q) => q.prompt === x.statement)).length;
  let result: ExamImportResult;
  if (tf.length && (quiz.length === 0 || allTF)) {
    let items = tf;
    if (items.length > MAX_ITEMS) {
      warnings.push(`Đề có ${items.length} nhận định, chỉ lấy ${MAX_ITEMS} nhận định đầu (giới hạn một trò chơi).`);
      items = items.slice(0, MAX_ITEMS);
    }
    result = { title, template: 'TRUE_FALSE', data: { secondsPerItem: 20, items }, stats: { questions: items.length, withAnswer, trueFalse: tfCount }, warnings };
  } else {
    // Gộp ý Đúng/Sai (a,b,c,d) vào đố vui dưới dạng câu 2 phương án
    const merged: QuizItem[] = [...quiz];
    for (const t of tf) if (!quiz.some((q) => q.prompt === t.statement)) merged.push({ prompt: t.statement, options: ['Đúng', 'Sai'], answer: t.answer ? 0 : 1, explain: t.explain });
    let items = merged;
    if (items.length > MAX_ITEMS) {
      warnings.push(`Đề có ${items.length} câu, chỉ lấy ${MAX_ITEMS} câu đầu (giới hạn một trò chơi). Có thể tách đề thành 2 file.`);
      items = items.slice(0, MAX_ITEMS);
    }
    result = { title, template: 'QUIZ', data: { secondsPerItem: 30, items }, stats: { questions: items.length, withAnswer, trueFalse: tfCount }, warnings };
  }
  if (result.stats.questions === 0) {
    result.warnings.unshift('Không nhận ra câu hỏi trắc nghiệm nào. Đề cần dạng "Câu 1: …" và các phương án "A. … B. …".');
  }
  return result;
}

/** Tiện ích cho văn bản thuần (.txt hoặc nội dung dán): mỗi dòng một đoạn, *chữ* hoặc **chữ** = nhấn mạnh. */
export function parseExamText(text: string): ExamImportResult {
  return parseExam(textToParagraphs(text));
}

/** Văn bản thuần → đoạn văn; **chữ** = nhấn mạnh (dùng như chữ in đậm trong Word). */
export function textToParagraphs(text: string): ExamParagraph[] {
  return text.split(/\r?\n/).map((line) => {
    let out = '';
    const mask: boolean[] = [];
    const re = /\*\*([^*]+)\*\*/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      for (const ch of line.slice(last, m.index)) {
        out += ch;
        mask.push(false);
      }
      for (const ch of m[1]) {
        out += ch;
        mask.push(true);
      }
      last = m.index + m[0].length;
    }
    for (const ch of line.slice(last)) {
      out += ch;
      mask.push(false);
    }
    return { text: out, mask };
  });
}
