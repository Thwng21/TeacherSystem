/**
 * Prompt cho AI (ChatGPT, Claude, Gemini…): mô tả đúng cấu trúc đề (phần, số câu, dạng câu, điểm, lời dẫn)
 * và định dạng nhập đề của TeacherOS — AI trả về văn bản dán thẳng vào "Nhập từ Word / dán đề".
 */
import { QUESTION_TYPE_INFO, type AssessmentQuestion } from './assessment';
import { hasFixedOptions, sampleLang, sectionExample, sectionRuns, type SampleLang } from './exam-fill';
import { lettersOnly, questionNumbers } from './exam-layout';

export interface ExamPromptInfo {
  /** Tên mẫu đề, ví dụ "Toán – tốt nghiệp THPT" */
  templateName?: string;
  /** Căn cứ cấu trúc (công văn, định dạng kỳ thi) */
  basis?: string;
  /** Tên đề in trên giấy */
  examName?: string;
  subject?: string;
  gradeLabel?: string;
  minutes?: number;
  totalPoints?: number;
  /** Chủ đề / phạm vi kiến thức thầy cô muốn kiểm tra */
  topic?: string;
  /** Đánh số lại từ 1 ở mỗi phần (đề THPT) */
  restart?: boolean;
  /** Số câu đầu tiên (TOEIC Reading: 101) */
  start?: number;
  /** Yêu cầu AI chèn khung chú thích: không / đầu mỗi phần / trước mỗi câu */
  notes?: PromptNotes;
  /** Ngôn ngữ viết câu hỏi (bỏ trống: đoán theo nội dung câu khung) */
  lang?: SampleLang;
  /** Tên phần chỉ là "Dạng 1", "Dạng 2"…: AI tự đặt tên dạng bài theo chủ đề (giữ tiền tố "Dạng k:") */
  nameSections?: boolean;
}

export const PROMPT_NOTES = ['none', 'section', 'question'] as const;
export type PromptNotes = (typeof PROMPT_NOTES)[number];
export const PROMPT_NOTES_LABELS: Record<PromptNotes, string> = { none: 'Không chèn', section: 'Mỗi phần', question: 'Mỗi câu' };

/** Nội dung mẫu của khung chú thích theo ngôn ngữ đề ([…] = chỗ AI viết nội dung thật). */
function noteSample(lang: string, perQuestion: boolean): string[] {
  if (lang === 'zh')
    return perQuestion
      ? ['[Chú thích]', '[语法点 / từ khoá của câu này]', '例句：[một câu ví dụ ngắn] — [nghĩa tiếng Việt]']
      : ['[Chú thích]', '[Tên điểm ngữ pháp] – [tên tiếng Trung]', 'Công thức: [cấu trúc]', '[Cách dùng ngắn gọn]', 'Ví dụ:', '1. [câu ví dụ chữ Hán]', '[pinyin]', '[nghĩa tiếng Việt]'];
  if (lang === 'en')
    return perQuestion
      ? ['[Chú thích]', 'Tip: [quy tắc / từ khoá giúp làm câu này]']
      : ['[Chú thích]', '[Grammar / skill focus]', 'Form: [structure]', 'Use: [when to use it]', 'Example: [one short example]'];
  return perQuestion
    ? ['[Chú thích]', 'Gợi ý: [kiến thức / công thức cần nhớ để làm câu này]']
    : ['[Chú thích]', '[Kiến thức trọng tâm của phần]', 'Công thức / quy tắc: [ghi ngắn gọn]', 'Ví dụ: [một ví dụ ngắn]'];
}

const QUESTION_LINE = /^(?:(?:Câu|Question)\s+\d+|第\s*\d+\s*题)/;

/**
 * Chèn khung chú thích mẫu vào văn bản định dạng nhập đề (ví dụ hoặc khung cả đề):
 * mỗi phần — trước câu đầu tiên của từng phần (sau "[Phần]", trước "[Đoạn dẫn]"); mỗi câu — trên từng câu.
 */
export function addNoteSamples(example: string, mode: PromptNotes, lang: string): string {
  if (mode === 'none') return example;
  const lines = example.split('\n');
  const out: string[] = [];
  let placed = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\[Phần\]/i.test(l.trim())) placed = false;
    if (mode === 'question' && QUESTION_LINE.test(l.trim())) out.push(...noteSample(lang, true));
    // Mỗi phần: khung đặt trước câu đầu tiên của phần (sau dòng "[Phần]" và trước "[Đoạn dẫn]" nếu có)
    if (mode === 'section' && !placed && (QUESTION_LINE.test(l.trim()) || /^\[Đoạn dẫn\]/i.test(l.trim()))) {
      out.push(...noteSample(lang, false));
      placed = true;
    }
    out.push(l);
  }
  return out.join('\n');
}

const pts = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** Mô tả ngắn dạng câu + phương án của một câu khung. */
function kindOf(q: AssessmentQuestion): string {
  const name = QUESTION_TYPE_INFO[q.type].name.toLowerCase();
  if (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') {
    if (lettersOnly(q.options)) return `${name}, phương án chỉ ghi chữ cái ${q.options.join(' ')} (nội dung phương án ở đoạn dẫn, tranh hoặc băng nghe)`;
    if (hasFixedOptions(q)) return `${name}, phương án cố định: ${q.options.join(' / ')}`;
    return `${name}, ${q.options.length} phương án ${q.options.map((_, i) => String.fromCharCode(65 + i)).join(' ')}`;
  }
  if (q.type === 'TRUE_FALSE') return `${name}, mỗi câu ${q.statements.length} ý ${q.statements.map((_, i) => String.fromCharCode(97 + i)).join(') ')})`;
  return name;
}

/** Gộp các câu liền nhau cùng dạng, cùng điểm thành một dòng: "Câu 1–12: 12 câu trắc nghiệm…, 0,25 điểm/câu". */
function describeRun(run: AssessmentQuestion[], nums: Map<string, number>): string[] {
  const lines: string[] = [];
  let i = 0;
  while (i < run.length) {
    const k = kindOf(run[i]);
    let j = i;
    while (j + 1 < run.length && kindOf(run[j + 1]) === k && run[j + 1].points === run[i].points && !run[j + 1].intro?.trim()) j++;
    const a = nums.get(run[i].id);
    const b = nums.get(run[j].id);
    const intro = run[i].intro?.trim();
    if (intro) lines.push(`  • Đoạn dẫn trước câu ${a}: «${clip(intro.replace(/\s*\n+\s*/g, ' / '), 260)}»`);
    const prompt = run[i].prompt.trim();
    const hint = prompt && !/^\[(soạn nội dung câu hỏi|soạn đề bài tự luận)\]$/i.test(prompt) ? ` — gợi ý lời câu: «${clip(prompt.replace(/\s*\n+\s*/g, ' / '), 140)}»` : '';
    lines.push(`  • Câu ${a === b ? a : `${a}–${b}`}: ${j - i + 1} câu ${k}, ${pts(run[i].points)} điểm/câu${hint}`);
    i = j + 1;
  }
  return lines;
}

/** Prompt soạn cả đề (hoặc một phần: truyền đúng các câu của phần đó). */
export function examAiPrompt(questions: AssessmentQuestion[], info: ExamPromptInfo = {}): string {
  const nums = questionNumbers(questions, info.restart ?? false, info.start ?? 1);
  const runs = sectionRuns(questions);
  const langs = new Set(info.lang ? [info.lang] : runs.map(([s, e]) => sampleLang(questions.slice(s, e + 1))));
  const types = new Set(questions.map((q) => q.type));
  const fixed = questions.some((q) => hasFixedOptions(q));
  const listening = questions.some((q) => (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && lettersOnly(q.options));
  const hasIntro = questions.some((q) => q.intro?.trim());
  const named = runs.some(([s]) => questions[s].section);
  const total = Math.round(questions.reduce((t, q) => t + q.points, 0) * 100) / 100;

  const out: string[] = [];
  out.push(`Bạn là giáo viên ra đề giàu kinh nghiệm. Hãy soạn ${info.examName ? `đề "${info.examName}"` : 'một đề kiểm tra'}${info.templateName ? ` theo mẫu "${info.templateName}"` : ''}.`);
  if (info.basis) out.push(`Căn cứ cấu trúc: ${info.basis}.`);
  const meta = [info.subject && `Môn: ${info.subject}`, info.gradeLabel && `Lớp / trình độ: ${info.gradeLabel}`, info.minutes && `Thời gian: ${info.minutes} phút`, info.totalPoints && `Thang điểm: ${pts(info.totalPoints)}`].filter(Boolean);
  if (meta.length) out.push(meta.join(' · '));
  out.push(`Chủ đề / phạm vi kiến thức: ${info.topic?.trim() || '[Thầy cô ghi chủ đề, chương, bài hoặc kỹ năng cần kiểm tra]'}`);
  out.push(
    langs.has('en') || langs.has('zh')
      ? 'Nội dung câu hỏi viết bằng ngôn ngữ của đề thi (tiếng Anh / tiếng Trung như mẫu), độ khó đúng trình độ của kỳ thi.'
      : 'Câu hỏi chính xác về kiến thức, rõ ràng, phân bố mức độ Nhận biết – Thông hiểu – Vận dụng hợp lý; phương án nhiễu hợp lý, chỉ một phương án đúng.',
  );

  out.push('', `CẤU TRÚC ĐỀ — giữ đúng số phần, thứ tự, số câu, dạng câu (${questions.length} câu, tổng ${pts(total)} điểm thô):`);
  for (const [s, e] of runs) {
    const run = questions.slice(s, e + 1);
    if (run[0].section) out.push(`[Phần] ${run[0].section}`);
    out.push(...describeRun(run, nums));
  }

  out.push('', 'ĐỊNH DẠNG BẮT BUỘC (để nhập thẳng vào phần mềm chấm thi — viết văn bản thuần, mỗi mục một dòng):');
  const rules: string[] = [];
  if (named)
    rules.push(
      info.nameSections
        ? 'Mỗi dạng bài mở bằng một dòng "[Phần] …": dạng đã có tên trong cấu trúc thì chép NGUYÊN VĂN; dạng chỉ ghi "Dạng k" thì bạn tự đặt tên ngắn gọn theo chủ đề, viết "[Phần] Dạng k: <tên dạng bài>" (vd "Dạng 2: Câu hỏi với 几"). Các dạng phải KHÁC NHAU về kiến thức / kỹ năng, giữ đúng số câu và thứ tự từng dạng.'
        : 'Mỗi phần mở bằng một dòng "[Phần] <tên phần>" — chép NGUYÊN VĂN tên phần như trong cấu trúc trên.',
    );
  if (hasIntro || langs.has('en'))
    rules.push('Bài đọc, đoạn hội thoại, lời hướng dẫn dùng chung cho nhiều câu: viết một dòng "[Đoạn dẫn]", các dòng tiếp theo là nội dung, đặt ngay trước câu đầu tiên dùng nó. Chỗ trong ngoặc vuông […] ở đoạn dẫn mẫu là chỗ bạn phải viết nội dung thật.');
  rules.push(`Mỗi câu bắt đầu bằng ${[langs.has('vi') && '"Câu N."', langs.has('en') && '"Question N."', langs.has('zh') && '"第N题"'].filter(Boolean).join(' hoặc ')} với N đúng số câu trong cấu trúc.`);
  if (types.has('SINGLE_CHOICE') || types.has('MULTIPLE_CHOICE')) rules.push('Trắc nghiệm: mỗi phương án một dòng "A. …", "B. …" (đề tiếng Anh có thể viết "(A) …"); sau các phương án ghi dòng "Đáp án: B" (nhiều đáp án: "Đáp án: A, C"; đề tiếng Anh có thể ghi "Answer: B").');
  if (fixed) rules.push('Câu có phương án cố định (TRUE / FALSE / NOT GIVEN, YES / NO, √ / ×, chỉ chữ cái A B C): KHÔNG viết lại phương án, chỉ ghi lời câu và dòng "Đáp án: …" (ví dụ "Answer: NOT GIVEN").');
  if (listening)
    rules.push('Câu có phương án chỉ ghi chữ cái: nội dung các phương án (danh sách A–F, mô tả tranh, lời thoại / transcript bài nghe để giáo viên đọc hoặc thu âm) viết trong "[Đoạn dẫn]"; câu chỉ ghi lời câu ngắn và dòng đáp án.');
  if (types.has('TRUE_FALSE')) rules.push('Đúng / Sai: ghi nhãn [Đúng/Sai] ngay sau số câu ("Câu 1 [Đúng/Sai]. …"); các ý ghi "a) …", "b) …", "c) …", "d) …"; đáp án "Đáp án: a-Đ, b-S, c-Đ, d-S".');
  if (types.has('SHORT_ANSWER')) rules.push('Trả lời ngắn: ghi nhãn [Trả lời ngắn] sau số câu; đáp án "Đáp án: …" (nhiều cách viết đúng thì ngăn bằng dấu |, ví dụ "Đáp án: 2,5 | 2.5").');
  if (types.has('FILL_BLANK')) rules.push('Điền khuyết: ghi nhãn [Điền khuyết] sau số câu; viết đáp án trong ngoặc vuông ngay tại chỗ trống, ví dụ "Nước sôi ở [100] °C".');
  if (types.has('ESSAY')) rules.push('Tự luận: ghi nhãn [Tự luận] sau số câu; sau đề bài ghi dòng "Hướng dẫn chấm:" rồi các ý chấm, mỗi ý một dòng kèm số điểm, tổng đúng bằng điểm của câu.');
  const notes = info.notes ?? 'none';
  const qMark = [langs.has('vi') && '"Câu N."', langs.has('en') && '"Question N."', langs.has('zh') && '"第N题"'].filter(Boolean).join(' / ');
  if (notes === 'section')
    rules.push(
      `KHUNG CHÚ THÍCH — BẮT BUỘC ở MỖI phần: ngay trước câu đầu tiên của phần (sau dòng "[Phần] …", trước "[Đoạn dẫn]" nếu có) viết một dòng "[Chú thích]", các dòng tiếp theo là nội dung khung (3–8 dòng): kiến thức / công thức / cấu trúc trọng tâm của phần và 1–2 ví dụ mẫu. Khung kết thúc khi gặp dòng ${qMark} (hoặc "[Đoạn dẫn]"). Trong khung KHÔNG ghi đáp án của các câu; dòng ví dụ được phép đánh số "1. …".`,
    );
  if (notes === 'question')
    rules.push(
      `KHUNG CHÚ THÍCH — BẮT BUỘC trước MỖI câu: ngay trên dòng ${qMark} viết một dòng "[Chú thích]", dòng tiếp theo là 1–3 dòng gợi ý / lưu ý / kiến thức cần nhớ RIÊNG cho câu đó (không lặp lại nguyên văn câu, KHÔNG để lộ đáp án). Khung kết thúc khi gặp dòng ${qMark}.`,
    );
  rules.push('Có thể thêm dòng "Giải thích: …" sau dòng đáp án của câu trắc nghiệm.');
  rules.push('KHÔNG dùng bảng, KHÔNG dùng định dạng markdown (**, ##, ```), không đánh số kiểu khác, không viết lời mở đầu / kết luận ngoài đề.');
  rules.forEach((r, i) => out.push(`${i + 1}. ${r}`));

  // Ví dụ: lấy mẫu của các phần sao cho đủ các dạng câu (tối đa 3 phần)
  const shown = new Set<string>();
  const examples: string[] = [];
  for (const [s, e] of runs) {
    const run = questions.slice(s, e + 1);
    const kinds = [...new Set(run.map((q) => q.type + (hasFixedOptions(q) ? 'F' : '')))];
    if (kinds.every((k) => shown.has(k)) || examples.length >= 3) continue;
    kinds.forEach((k) => shown.add(k));
    examples.push([run[0].section ? `[Phần] ${run[0].section}` : '', addNoteSamples(sectionExample(run, nums.get(run[0].id) ?? s + 1, info.lang), notes, info.lang ?? sampleLang(run))].filter(Boolean).join('\n'));
  }
  out.push('', 'VÍ DỤ ĐÚNG ĐỊNH DẠNG (chỉ minh hoạ cách viết, không chép nội dung):', '---', examples.join('\n\n'), '---');
  out.push('', `Hãy trả về TOÀN BỘ đề (đủ ${questions.length} câu${notes === 'section' ? ', mỗi phần có khung [Chú thích]' : notes === 'question' ? ', câu nào cũng có khung [Chú thích] phía trên' : ''}) theo đúng cấu trúc và định dạng trên${named ? ', bắt đầu bằng dòng "[Phần] …" đầu tiên' : ''}. Nếu đề quá dài, viết lần lượt từng phần và dừng lại hỏi "Tiếp tục?" giữa các phần.`);
  return out.join('\n');
}
