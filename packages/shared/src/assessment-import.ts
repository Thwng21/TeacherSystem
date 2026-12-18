/**
 * Nhập câu hỏi BÀI KIỂM TRA từ đề có sẵn (Word .docx, .txt hoặc nội dung dán) — đủ 6 dạng câu:
 *
 *  Trắc nghiệm 1 đáp án   Câu 1. …  /  A. …  B. …  C. …  D. …  /  Đáp án: B
 *  Trắc nghiệm nhiều đáp án  như trên, "Đáp án: A, C"
 *  Đúng / Sai (nhiều ý)   Câu 2. …  /  a) …  b) …  c) …  d) …  /  Đáp án: a-Đ, b-S, c-Đ, d-S   (hoặc "Đ S Đ S")
 *  Trả lời ngắn           Câu 3. …  /  Đáp án: float        (nhiều cách đúng: "float | số thực")
 *  Điền khuyết            Câu 4. Điền vào chỗ trống:  /  CPU là [bộ xử lý trung tâm], RAM là [bộ nhớ trong|RAM].
 *  Tự luận                Câu 5 (2 điểm). …  /  Hướng dẫn chấm: …   (câu không có phương án, không có đáp án ngắn)
 *
 * Bổ trợ:
 *  - Điểm từng câu: "Câu 5 (1,5 điểm)." hoặc "(2đ)".
 *  - Gắn nhãn dạng câu khi muốn chắc chắn: [Tự luận] [Trả lời ngắn] [Điền khuyết] [Nhiều đáp án] [Đúng/Sai].
 *  - Tiêu đề phần "PHẦN III. TRẢ LỜI NGẮN", "II. TỰ LUẬN"… quyết định dạng các câu bên dưới.
 *  - Đáp án: dòng "Đáp án:", dấu * trước phương án, phương án in đậm/gạch chân/tô đỏ (file Word),
 *    hoặc bảng đáp án cuối đề ("1.B 2.C", "Câu 3: float").
 *  - "Giải thích:" / "Lời giải:" → lời giải cho học sinh xem sau khi nộp.
 */
import { MAX_QUESTIONS, parseBlanks, type AssessmentQuestion, type AssessmentQuestionType } from './assessment';
import { cleanParagraph, parseKey, textToParagraphs, type ExamParagraph } from './exam-import';

export interface AssessmentImportResult {
  title: string;
  /** Câu nhận được. Đoạn dẫn (bài đọc, "Questions 1–5 refer to…") nằm ở `intro` của câu đứng ngay sau nó. */
  questions: AssessmentQuestion[];
  /** Tiêu đề phần đứng trên từng câu (cùng thứ tự `questions`) — dùng để dán đúng vào các phần của đề tạo từ mẫu. */
  headings?: (string | null)[];
  /** Câu nào có ghi đáp án / hướng dẫn chấm (cùng thứ tự `questions`) */
  answered?: boolean[];
  stats: { total: number; byType: Partial<Record<AssessmentQuestionType, number>>; noAnswer: number };
  warnings: string[];
}

type Kind = 'CHOICE' | 'TRUE_FALSE' | 'SHORT_ANSWER' | 'FILL_BLANK' | 'ESSAY' | 'MULTIPLE_CHOICE';
interface Opt {
  label: string;
  text: string;
  star: boolean;
  marked: boolean;
}
interface Block {
  no: number | null;
  head: string;
  more: string[];
  opts: Opt[];
  stmts: Opt[];
  answer: string | null;
  answerMore: string[];
  explain: string;
  guide: string;
  tag: Kind | null;
  section: Kind | null;
  points: number | null;
  intro: string;
  /** Khung chú thích in phía trên câu ("[Chú thích]" đứng trước câu) */
  note: string;
  heading: string | null;
}

const MAX = MAX_QUESTIONS;
const fold = (s: string) =>
  s
    .normalize('NFC')
    .toLocaleLowerCase('vi')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();

// "Câu 1.", "Question 1.", "第1题" (đề tiếng Trung)
const Q_START = /^(?:(?:câu|cau|bài|bai|question)\s*(\d{1,3})|第\s*(\d{1,3})\s*[题題])\s*([:.)\-–：、]?)\s*/i;
const Q_NUM = /^(\d{1,3})\s*(?:[.)]\s+|[、．]\s*)(?=\S)/;
// Phương án "A." "A)" hoặc "(A)" (đề TOEIC, IELTS)
const OPT_UP = /^\*?\s*\(?([A-H])\s*[.)]\s*/;
const OPT_LOW = /^\*?\s*([a-h])\s*[.)]\s*/;
const INLINE_OPT = /(?:^|\s)(\*?)\s*\(?([A-H])\s*[.)]\s+/g;
/** Dòng đánh dấu rõ: "[Đoạn dẫn]" mở đoạn dẫn / bài đọc; "[Phần] Tên phần" mở một phần của đề. */
const INTRO_TAG = /^\[\s*(?:đoạn dẫn|doan dan|bài đọc|bai doc|đoạn văn|doan van|ngữ liệu|ngu lieu|passage|intro|阅读材料|材料)\s*\]\s*(.*)$/i;
const HEADING_TAG = /^\[\s*(?:phần|phan|part|section|部分)\s*\]\s*(.*)$/i;
/** "[Chú thích]" mở khung chú thích (kiến thức, công thức, ví dụ…) in trong khung viền phía trên câu kế tiếp. */
const NOTE_TAG = /^\[\s*(?:khung chú thích|khung chu thich|chú thích|chu thich|ghi chú|ghi chu|lưu ý|luu y|note|notes|tip|注释|注意|提示|说明)\s*\]\s*(.*)$/i;
/** "[Hết chú thích]" (không bắt buộc) đóng khung chú thích khi câu sau không mở bằng "Câu N." */
const NOTE_END = /^\[\s*(?:\/\s*(?:chú thích|chu thich|ghi chú|ghi chu|note)|hết chú thích|het chu thich|end note)\s*\]$/i;
/** Dòng mở đầu một đoạn dẫn dùng chung cho các câu sau (đặt giữa hai câu hỏi). */
const INTRO_START = [
  /^questions?\s+\d{1,3}\s*(?:[-–—~]|to|and)\s*\d{1,3}\b/i,
  /^(?:read|look at|listen|you will hear|you should spend|directions?\b|for questions|use the information|refer to the following)/i,
  /^(?:đọc|doc)\s+(?:đoạn|doan|văn bản|van ban|bài|bai|thông tin|thong tin|ngữ liệu|ngu lieu|bảng|bang)/i,
  /^(?:dựa vào|dua vao|sử dụng|su dung|cho)\s+(?:các\s+)?(?:đoạn|doan|thông tin|thong tin|bảng|bang|văn bản|van ban|hình|hinh|biểu đồ|bieu do|ngữ liệu|ngu lieu)\b.*(?:câu|cau)\s*\d/i,
  /^第\s*\d{1,3}\s*(?:[-–—~到至]\s*\d{1,3})\s*[题題]/,
  /^第[一二三四五六七八九十]+部分/,
];
const GUIDE_LINE = /^(?:hướng dẫn chấm|huong dan cham|hdc|gợi ý chấm|goi y cham|biểu điểm|bieu diem|đáp án gợi ý|dap an goi y|gợi ý đáp án|goi y dap an|đáp án tham khảo|dap an tham khao)\s*[:.\-–]\s*(.*)$/i;
const ANSWER_LINE = /^(?:đáp án|dap an|đáp số|dap so|đa|chọn|chon|answer|key|答案)(?:\s+đúng)?\s*[:：\-–]\s*(.*)$/i;
const ANSWER_BARE = /^(?:đáp án|dap an|chọn|chon)\s+([A-Ha-h](?:\s*[,;&+]\s*[A-Ha-h])*)\s*\.?$/i;
const EXPLAIN_LINE = /^(?:giải thích|giai thich|lời giải|loi giai)\s*[:.\-–]\s*(.*)$/i;
const KEY_HEADING = /^(?:(?:bảng\s+)?(?:đáp án|dap an|hướng dẫn chấm|huong dan cham|answer key|answers)\b[^a-z0-9:]*|答案)$/i; // "Đáp án:" (có dấu :) là đáp án của một câu
const SECTION = /^(?:(?:phần|phan|part)\s+[ivx\d]+\b|[IVX]{1,4}\s*[.)\-–]\s+\S)/i;
const POINTS = /\(\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:điểm|diem|đ|d)\s*\)/i;
const TAG = /[[(]\s*(tự luận|tu luan|trả lời ngắn|tra loi ngan|điền khuyết|dien khuyet|điền vào chỗ trống|nhiều đáp án|nhieu dap an|chọn nhiều|đúng\s*\/\s*sai|đúng\s*[-–]\s*sai|dung\s*\/\s*sai)\s*[\])]/i;

function kindOfLabel(s: string): Kind | null {
  const f = fold(s);
  if (/dung\s*[-–/]?\s*sai/.test(f)) return 'TRUE_FALSE';
  if (/tra loi ngan/.test(f)) return 'SHORT_ANSWER';
  if (/dien (khuyet|vao)/.test(f)) return 'FILL_BLANK';
  if (/tu luan/.test(f)) return 'ESSAY';
  if (/nhieu dap an|chon nhieu/.test(f)) return 'MULTIPLE_CHOICE';
  if (/trac nghiem|nhieu lua chon/.test(f)) return 'CHOICE';
  return null;
}

/** Tách các phương án trên cùng một dòng: "A. x  B. y  C. z" (nhãn phải liên tiếp từ A). */
function splitInline(text: string, mask: boolean[]): Opt[] | null {
  const hits: { idx: number; start: number; label: string; star: boolean }[] = [];
  INLINE_OPT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_OPT.exec(text))) hits.push({ idx: m.index + (m[0].startsWith(' ') ? 1 : 0), start: m.index + m[0].length, label: m[2], star: m[1] === '*' });
  if (hits.length < 2 || hits[0].idx !== 0 || !hits.every((h, i) => h.label.charCodeAt(0) === 65 + i)) return null;
  return hits.map((h, i) => {
    const end = i + 1 < hits.length ? hits[i + 1].idx : text.length;
    return { label: h.label, text: text.slice(h.start, end).trim(), star: h.star, marked: marked(mask, h.start, end, text) };
  });
}

function marked(mask: boolean[], from: number, to: number, text: string) {
  let letters = 0;
  let on = 0;
  for (let i = from; i < to; i++)
    if (/\S/.test(text[i])) {
      letters++;
      if (mask[i]) on++;
    }
  return letters > 0 && on / letters >= 0.6;
}

/** "A", "(B)", "A, C", "A và C", "B. Bàn phím" → chỉ số phương án. */
function letters(s: string): number[] {
  const m = /^\(?\s*([A-Ha-h](?:\s*(?:,|;|&|\+|và|va|and)\s*[A-Ha-h])*)\s*\)?(?=$|[\s.:)])/.exec(s.trim());
  if (!m) return [];
  const out = m[1]
    .split(/\s*(?:,|;|&|\+|và|va|and)\s*/)
    .filter((t) => /^[A-Ha-h]$/.test(t))
    .map((t) => t.toUpperCase().charCodeAt(0) - 65);
  return [...new Set(out)];
}

/** "a-Đ, b-S", "Đ S Đ S", "ĐSĐS", "Đúng, Sai…" → [true,false,…] */
function tfSeq(s: string): boolean[] {
  const f = fold(s).replace(/(^|[\s,;])[a-h]\s*[).:\-–]\s*/g, '$1 ');
  const compact = f.replace(/[^a-z]/g, '');
  if (/^[ds]+$/.test(compact) && compact.length >= 2 && !/dung|sai/.test(f)) return [...compact].map((c) => c === 'd');
  const out: boolean[] = [];
  const re = /(?:^|[^a-z])(dung|sai|d|s|true|false)(?=$|[^a-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f))) out.push(m[1] === 'dung' || m[1] === 'd' || m[1] === 'true');
  return out;
}

const isTrueWord = (s: string) => ['dung', 'd', 'true'].includes(fold(s).replace(/[.\s]/g, ''));

let seq = 0;
const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function parseAssessment(paragraphs: ExamParagraph[]): AssessmentImportResult {
  const lines = paragraphs.map(cleanParagraph).filter((l) => l.text.length > 0);
  const warnings: string[] = [];

  // Bảng đáp án / hướng dẫn chấm cuối đề
  let keyStart = -1;
  for (let i = lines.length - 1; i >= 0; i--)
    if (KEY_HEADING.test(lines[i].text)) {
      keyStart = i;
      break;
    }
  const body = keyStart >= 0 ? lines.slice(0, keyStart) : lines;
  const keyLines = keyStart >= 0 ? lines.slice(keyStart + 1).map((l) => l.text) : [];
  const keyCompact = parseKey(keyLines);
  const keyRaw = new Map<number, string>();
  for (const l of keyLines) {
    const m = /^(?:câu|cau|question)\s*(\d{1,3})\s*[.:)\-–]\s*(.+)$/i.exec(l);
    if (m && !keyRaw.has(Number(m[1]))) keyRaw.set(Number(m[1]), m[2]);
  }

  let title = '';
  const blocks: Block[] = [];
  let cur: Block | null = null;
  let section: Kind | null = null;
  let heading: string | null = null;
  /** Đoạn dẫn đang gom (bài đọc, hướng dẫn nhóm câu) — gắn vào câu kế tiếp */
  let intro: string[] | null = null;
  /** Khung chú thích đang gom — gắn vào câu kế tiếp; noteOpen = các dòng sau vẫn thuộc khung */
  let note: string[] | null = null;
  let noteOpen = false;
  /** Vừa qua tiêu đề phần: chỉ dòng có dạng đoạn dẫn mới được gom (bỏ lời dặn kiểu "Thí sinh trả lời…") */
  let afterHeading = false;
  let mode: 'prompt' | 'opts' | 'stmts' | 'answer' | 'explain' | 'guide' = 'prompt';
  const start = (no: number | null, head: string) => {
    cur = { no, head, more: [], opts: [], stmts: [], answer: null, answerMore: [], explain: '', guide: '', tag: null, section, points: null, intro: intro ? tidy(intro.join('\n')) : '', note: note ? tidy(note.join('\n')) : '', heading };
    blocks.push(cur);
    intro = null;
    note = null;
    noteOpen = false;
    afterHeading = false;
    mode = 'prompt';
  };
  /** Câu đang soạn đã đủ phần chính (có phương án / ý / đáp án) — dòng thường tiếp theo không còn thuộc câu này */
  const complete = (b: Block | null) => !b || b.opts.length >= 2 || b.stmts.length >= 2 || b.answer !== null || mode === 'answer' || mode === 'guide' || mode === 'explain';

  for (const l of body) {
    const t = l.text;
    const ht = HEADING_TAG.exec(t);
    if (ht) {
      heading = ht[1].trim() || null;
      section = heading ? kindOfLabel(heading) : null;
      cur = null;
      intro = null;
      note = null;
      noteOpen = false;
      afterHeading = true;
      continue;
    }
    const nt = NOTE_TAG.exec(t);
    if (nt) {
      // Khung thứ hai trước cùng một câu (vd khung của phần rồi khung của câu) → khung riêng, ngăn bằng "---"
      if (note?.length) note.push('---');
      else note = [];
      if (nt[1].trim()) note.push(nt[1].trim());
      noteOpen = true;
      cur = null;
      continue;
    }
    if (NOTE_END.test(t)) {
      noteOpen = false;
      continue;
    }
    const it = INTRO_TAG.exec(t);
    if (it) {
      intro = it[1].trim() ? [it[1].trim()] : [];
      noteOpen = false;
      cur = null;
      continue;
    }
    // Trong khung chú thích: mọi dòng (kể cả "1. 我是学生。", "A + 是 + B") thuộc khung, đến khi gặp "Câu N." / "第N题"
    if (noteOpen && note && !Q_START.test(t)) {
      note.push(t);
      continue;
    }
    // Tiêu đề phần: quyết định dạng câu bên dưới
    if (SECTION.test(t) && t.length < 140 && !Q_START.test(t)) {
      section = kindOfLabel(t);
      heading = t;
      cur = null;
      intro = null;
      afterHeading = true;
      continue;
    }
    const qm = Q_START.exec(t);
    if (qm) {
      start(Number(qm[1] ?? qm[2]), t.slice(qm[0].length));
      const b = cur as unknown as Block;
      // Câu hỏi và phương án chung một dòng
      const inl = /\s\(?A\s*[.)]\s/.exec(b.head);
      if (inl) {
        const off = qm[0].length + inl.index + 1;
        const opts = splitInline(t.slice(off), l.mask.slice(off));
        if (opts) {
          b.head = t.slice(qm[0].length, off);
          b.opts.push(...opts);
          mode = 'opts';
        }
      }
      continue;
    }
    const block = cur as Block | null;
    // "34. …" mở câu mới khi câu trước đã đủ phương án; sau dòng "Đáp án:" của câu trắc nghiệm cũng vậy
    // (với câu tự luận, dòng đánh số sau đáp án / hướng dẫn chấm vẫn là ý của hướng dẫn chấm)
    const choiceDone = !!block && (block.opts.length >= 2 || block.stmts.length >= 2);
    const numStarts =
      Q_NUM.test(t) &&
      !OPT_UP.test(t) &&
      (!block || (mode !== 'answer' && mode !== 'guide' && mode !== 'explain' && (choiceDone || block.answer !== null)) || (mode === 'answer' && choiceDone && !block.answerMore.length));
    if (numStarts) {
      const m = Q_NUM.exec(t)!;
      start(Number(m[1]), t.slice(m[0].length));
      continue;
    }
    // Đoạn dẫn giữa các câu: "Questions 32–34 refer to…", "Read the passage…", "Đọc đoạn văn sau…"
    if (complete(block) && INTRO_START.some((re) => re.test(t)) && !(block && mode === 'guide')) {
      intro = [...(intro ?? []), t];
      cur = null;
      continue;
    }
    if (intro) {
      intro.push(t);
      continue;
    }
    if (!block) {
      if (!title && !afterHeading && t.length < 200) title = t;
      continue;
    }

    const g = GUIDE_LINE.exec(t);
    if (g) {
      block.guide = g[1];
      mode = 'guide';
      continue;
    }
    const a = ANSWER_LINE.exec(t) ?? ANSWER_BARE.exec(t);
    if (a) {
      block.answer = a[1].trim();
      mode = 'answer';
      continue;
    }
    const ex = EXPLAIN_LINE.exec(t);
    if (ex) {
      block.explain = ex[1];
      mode = 'explain';
      continue;
    }
    if (mode === 'answer' || mode === 'guide' || mode === 'explain') {
      if (mode === 'answer') block.answerMore.push(t);
      else if (mode === 'guide') block.guide += `\n${t}`;
      else block.explain += ` ${t}`;
      continue;
    }

    const inline = splitInline(t, l.mask);
    if (inline && !block.stmts.length) {
      block.opts.push(...inline);
      mode = 'opts';
      continue;
    }
    const up = OPT_UP.exec(t);
    if (up && !block.stmts.length && up[1] === String.fromCharCode(65 + block.opts.length)) {
      block.opts.push({ label: up[1], text: t.slice(up[0].length), star: t.trimStart().startsWith('*'), marked: marked(l.mask, up[0].length, t.length, t) });
      mode = 'opts';
      continue;
    }
    const low = OPT_LOW.exec(t);
    if (low && !block.opts.length && low[1] === String.fromCharCode(97 + block.stmts.length)) {
      block.stmts.push({ label: low[1], text: t.slice(low[0].length), star: t.trimStart().startsWith('*'), marked: marked(l.mask, low[0].length, t.length, t) });
      mode = 'stmts';
      continue;
    }
    // Phương án là danh sách tự động của Word (không gõ chữ A. B.)
    if (l.level !== null && l.level > 0 && !block.stmts.length && (mode === 'prompt' || mode === 'opts') && block.section !== 'ESSAY') {
      block.opts.push({ label: String.fromCharCode(65 + block.opts.length), text: t, star: false, marked: marked(l.mask, 0, t.length, t) });
      mode = 'opts';
      continue;
    }
    if (mode === 'opts') block.opts[block.opts.length - 1].text += ` ${t}`;
    else if (mode === 'stmts') block.stmts[block.stmts.length - 1].text += ` ${t}`;
    else block.more.push(t);
  }

  // Chuyển từng khối thành câu hỏi
  const questions: AssessmentQuestion[] = [];
  const headings: (string | null)[] = [];
  const answered: boolean[] = [];
  const byType: Partial<Record<AssessmentQuestionType, number>> = {};
  const noAnswer: string[] = [];
  blocks.forEach((b, i) => {
    const label = `Câu ${b.no ?? i + 1}`;
    const missingBefore = noAnswer.length;
    let head = b.head;
    const pm = POINTS.exec(head);
    if (pm) {
      b.points = Number(pm[1].replace(',', '.'));
      head = head.replace(pm[0], ' ');
    }
    const tg = TAG.exec(head);
    if (tg) {
      b.tag = kindOfLabel(tg[1]);
      head = head.replace(tg[0], ' ');
    }
    head = head.replace(/^\s*[:.)\-–]\s*/, '');
    const keyText = b.answer ?? (b.no !== null ? (keyRaw.get(b.no) ?? keyCompact.get(b.no)) : undefined) ?? null;
    const answerFull = tidy([keyText ?? '', ...b.answerMore].join('\n'));
    const prompt = tidy([head, ...b.more].join('\n'));
    const explain = tidy(b.explain) || undefined;
    const want = b.tag ?? b.section;
    const base = { id: newId(), prompt, explain };
    let q: AssessmentQuestion | null = null;

    if (b.stmts.length >= 1 && b.opts.length < 2 && (b.stmts.length >= 2 || want === 'TRUE_FALSE')) {
      const sq = keyText ? tfSeq(keyText) : [];
      const marks = b.stmts.map((s) => s.marked || s.star);
      let missing = false;
      const statements = b.stmts.slice(0, 8).map((s, k) => {
        const tail = /\(\s*(đ|s|đúng|sai)\s*\)\s*$/i.exec(s.text);
        let ans: boolean | null = sq.length === b.stmts.length ? sq[k] : null;
        if (ans === null && tail) ans = isTrueWord(tail[1]);
        if (ans === null && marks.some(Boolean) && !marks.every(Boolean)) ans = marks[k];
        if (ans === null) missing = true;
        return { text: tidy(s.text.replace(/\(\s*(đ|s|đúng|sai)\s*\)\s*$/i, '').replace(/^\*\s*/, '')), answer: ans ?? true };
      });
      if (missing) noAnswer.push(label);
      q = { ...base, type: 'TRUE_FALSE', statements, points: b.points ?? 1 };
    } else if (b.opts.length >= 2) {
      const opts = b.opts.slice(0, 8).map((o) => tidy(o.text.replace(/^\*\s*/, '')));
      if (b.opts.length > 8) warnings.push(`${label}: hơn 8 phương án — chỉ giữ 8 phương án đầu.`);
      let ans: number[] = [];
      if (keyText) {
        ans = letters(keyText);
        if (!ans.length && opts.length === 2) ans = tfSeq(keyText).slice(0, 1).map((v) => (v ? 0 : 1));
      }
      if (!ans.length) ans = b.opts.map((o, k) => (o.star ? k : -1)).filter((k) => k >= 0);
      if (!ans.length) {
        const mk = b.opts.map((o, k) => (o.marked ? k : -1)).filter((k) => k >= 0);
        if (mk.length && mk.length < b.opts.length) ans = mk;
      }
      ans = ans.filter((k) => k < opts.length);
      if (!ans.length) noAnswer.push(label);
      if (ans.length > 1 || want === 'MULTIPLE_CHOICE') q = { ...base, type: 'MULTIPLE_CHOICE', options: opts, answers: ans.length ? ans : [0], points: b.points ?? 1 };
      else q = { ...base, type: 'SINGLE_CHOICE', options: opts, answer: ans[0] ?? 0, points: b.points ?? 1 };
    } else {
      const bracketMore = b.more.filter((m) => /\[[^\]]+\]/.test(m));
      const looksFill = want === 'FILL_BLANK' || (/dien/.test(fold(prompt)) && /\[[^\]]+\]/.test(prompt));
      if (looksFill && /\[[^\]]+\]/.test(prompt)) {
        // Đoạn có chỗ trống: các dòng chứa [..]; nếu chỉ có một dòng thì cả câu là đoạn văn
        const text = bracketMore.length ? tidy(bracketMore.join('\n')) : tidy(head);
        const lead = bracketMore.length ? tidy([head, ...b.more.filter((m) => !bracketMore.includes(m))].join('\n')) : '';
        if (parseBlanks(text).answers.some((a) => !a.length)) warnings.push(`${label}: có chỗ trống chưa ghi đáp án trong [ ].`);
        q = { ...base, type: 'FILL_BLANK', prompt: lead || 'Điền vào chỗ trống:', text, points: b.points ?? 1 };
      } else {
        const short = want === 'SHORT_ANSWER' || (want !== 'ESSAY' && !!keyText && !b.answerMore.length && !b.guide && keyText.length <= 80);
        if (short) {
          const accepted = (keyText ?? '')
            .split(/\s*(?:\||;|\bhoặc\b|\bhoac\b)\s*/i)
            .map((x) => x.trim().replace(/^["'“”]+|["'“”.]+$/g, ''))
            .filter(Boolean)
            .slice(0, 20);
          if (!accepted.length) noAnswer.push(label);
          q = { ...base, type: 'SHORT_ANSWER', accepted: accepted.length ? accepted : [''], points: b.points ?? 1 };
        } else {
          const guide = tidy([b.guide, answerFull].filter(Boolean).join('\n'));
          q = { ...base, type: 'ESSAY', guide: guide || undefined, points: b.points ?? 2 };
        }
      }
    }
    // Câu chỉ có đáp án (đề nghe / tranh: nội dung ở băng, phiếu chỉ cần đáp án) vẫn giữ — người gọi tự điền nội dung
    if (!q.prompt && q.type !== 'FILL_BLANK' && !keyText && !b.opts.length) {
      warnings.push(`${label}: chưa có nội dung câu hỏi — đã bỏ qua.`);
      return;
    }
    if (questions.length >= MAX) return;
    if (b.intro) q = { ...q, intro: b.intro.slice(0, 12000) };
    if (b.note) q = { ...q, note: b.note.slice(0, 4000) };
    questions.push(q);
    headings.push(b.heading);
    answered.push(noAnswer.length === missingBefore && (q.type !== 'ESSAY' || !!q.guide));
    byType[q.type] = (byType[q.type] ?? 0) + 1;
  });

  if (blocks.length > MAX) warnings.push(`Đề có ${blocks.length} câu — chỉ lấy ${MAX} câu đầu.`);
  if (noAnswer.length)
    warnings.unshift(`Chưa nhận ra đáp án cho: ${noAnswer.slice(0, 12).join(', ')}${noAnswer.length > 12 ? '…' : ''} — đã tạm chọn, thầy cô kiểm tra lại trước khi lưu.`);
  if (!questions.length) warnings.unshift('Không nhận ra câu hỏi nào. Mỗi câu cần bắt đầu bằng "Câu 1." (hoặc "1.").');
  return { title, questions, headings, answered, stats: { total: questions.length, byType, noAnswer: noAnswer.length }, warnings };
}

/** Mẫu nhập cho từng dạng câu — hiện trong nút "Xem ví dụ" và dùng làm dữ liệu kiểm thử. */
export const ASSESSMENT_IMPORT_EXAMPLES: { type: AssessmentQuestionType; title: string; note: string; text: string }[] = [
  {
    type: 'SINGLE_CHOICE',
    title: 'Trắc nghiệm một đáp án',
    note: 'Phương án A. B. C. D. mỗi dòng một phương án (hoặc chung một dòng). Đáp án ghi ở dòng “Đáp án:”.',
    text: 'Câu 1. Thiết bị nào sau đây là thiết bị vào?\nA. Màn hình\nB. Bàn phím\nC. Máy in\nD. Loa\nĐáp án: B\nGiải thích: Bàn phím dùng để nhập dữ liệu vào máy tính.',
  },
  {
    type: 'MULTIPLE_CHOICE',
    title: 'Trắc nghiệm nhiều đáp án',
    note: 'Giống câu một đáp án, nhưng ghi nhiều chữ cái: “Đáp án: A, C”.',
    text: 'Câu 2. Những thiết bị nào sau đây là thiết bị ra?\nA. Màn hình\nB. Chuột\nC. Máy in\nD. Bàn phím\nĐáp án: A, C',
  },
  {
    type: 'TRUE_FALSE',
    title: 'Đúng / Sai (nhiều ý)',
    note: 'Các ý ghi a) b) c) d). Đáp án ghi theo từng ý: “a-Đ, b-S, c-Đ, d-S” (hoặc gọn “Đ S Đ S”).',
    text: 'Câu 3 (1 điểm). Xét chương trình Python: s = 0; for i in range(1, 5): s = s + i\na) Vòng lặp chạy 4 lần.\nb) Biến s được khởi tạo bằng 1.\nc) Sau khi chạy, s bằng 10.\nd) range(1, 5) có chứa số 5.\nĐáp án: a-Đ, b-S, c-Đ, d-S',
  },
  {
    type: 'SHORT_ANSWER',
    title: 'Trả lời ngắn',
    note: 'Không có phương án. “Đáp án:” là câu trả lời; nhiều cách viết đều đúng thì ngăn bằng dấu |.',
    text: 'Câu 4. Trong Python, giá trị 3.14 thuộc kiểu dữ liệu nào?\nĐáp án: float | số thực',
  },
  {
    type: 'FILL_BLANK',
    title: 'Điền vào chỗ trống',
    note: 'Viết đáp án ngay trong ngoặc vuông [ ]; nhiều đáp án chấp nhận ngăn bằng |.',
    text: 'Câu 5. Điền vào chỗ trống:\nCPU là [bộ xử lý trung tâm], RAM là [bộ nhớ trong|bộ nhớ RAM].',
  },
  {
    type: 'ESSAY',
    title: 'Tự luận',
    note: 'Gắn nhãn [Tự luận] (hoặc đặt dưới tiêu đề “PHẦN … TỰ LUẬN”). “Hướng dẫn chấm:” chỉ thầy cô thấy, có thể nhiều dòng.',
    text: 'Câu 6 (2 điểm) [Tự luận]. Viết chương trình Python nhập một dãy số nguyên và in ra dãy đã sắp xếp tăng dần bằng thuật toán sắp xếp nổi bọt.\nHướng dẫn chấm:\n- Nhập dãy số đúng: 0,5 điểm\n- Hai vòng lặp và đổi chỗ đúng: 1 điểm\n- In kết quả: 0,5 điểm',
  },
];

/** Văn bản thuần / nội dung dán. Dấu ` (code) được bỏ; **chữ** = in đậm (đánh dấu đáp án). */
export function parseAssessmentText(text: string): AssessmentImportResult {
  return parseAssessment(textToParagraphs(text.replace(/`/g, '')));
}
