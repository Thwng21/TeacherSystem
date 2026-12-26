/**
 * Prompt cho AI (ChatGPT, Claude, Gemini…): mô tả đúng cấu trúc đề (phần, số câu, dạng câu, điểm, lời dẫn)
 * và định dạng nhập đề của TeacherOS — AI trả về văn bản dán thẳng vào "Nhập từ Word / dán đề".
 */
import { isSectioned, QUESTION_TYPE_INFO, type AssessmentQuestion, type AssessmentQuestionType } from './assessment';
import { hasFixedOptions, sampleLang, sectionExample, sectionRuns, type SampleLang } from './exam-fill';
import { examGroups, lettersOnly, partOf, questionNumbers, type EditStyle } from './exam-layout';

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
  /** Yêu cầu AI chèn khung chú thích: đầu mỗi phần và / hoặc trước mỗi câu (bật riêng từng loại) */
  notes?: PromptNotes | NoteOptions;
  /** Ngôn ngữ viết câu hỏi (bỏ trống: đoán theo nội dung câu khung) */
  lang?: SampleLang;
  /** Tên phần chỉ là "Dạng 1", "Dạng 2"…: AI tự đặt tên dạng bài theo chủ đề (giữ tiền tố "Dạng k:") */
  nameSections?: boolean;
}

/** Cách viết gọn (cũ): không / mỗi phần / mỗi câu / cả hai. */
export type PromptNotes = 'none' | 'section' | 'question' | 'both';
/** Khung chú thích AI cần chèn: hai loại bật độc lập, kèm nội dung mong muốn của từng loại. */
export interface NoteOptions {
  /** Khung đầu mỗi phần / dạng bài (vd cấu trúc ngữ pháp) */
  section?: boolean;
  /** Khung riêng phía trên từng câu (vd từ vựng của câu) */
  question?: boolean;
  /** Nội dung khung của phần, vd "cấu trúc ngữ pháp + ví dụ" */
  sectionWhat?: string;
  /** Nội dung khung của câu, vd "từ vựng mới trong câu" */
  questionWhat?: string;
}

export function noteOptions(n?: PromptNotes | NoteOptions): NoteOptions {
  if (!n) return {};
  if (typeof n === 'string') return { section: n === 'section' || n === 'both', question: n === 'question' || n === 'both' };
  return n;
}

/** Dòng "---" trong khung chú thích tách thành nhiều khung riêng (vd khung của phần + khung của câu). */
export const NOTE_BOX_SPLIT = /\n[ \t]*-{3,}[ \t]*(?=\n|$)/;
export function noteBoxes(note?: string): string[] {
  return (note ?? '')
    .split(NOTE_BOX_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Câu mở đầu mỗi phần (đề chia phần: theo tên phần; đề thường: câu đầu của mỗi dạng câu).
 * Khung đầu trong khung chú thích của câu này có thể là khung chú thích của cả phần.
 */
export function noteStarts(qs: { id: string; type: AssessmentQuestionType; section?: string; intro?: string }[]): Set<string> {
  const out = new Set<string>();
  if (isSectioned(qs)) {
    qs.forEach((q, i) => {
      if (i === 0 || (qs[i - 1].section?.trim() ?? '') !== (q.section?.trim() ?? '')) out.add(q.id);
    });
  } else {
    const seen = new Set<string>();
    qs.forEach((q) => {
      const k = partOf(q.type);
      if (!seen.has(k)) {
        seen.add(k);
        out.add(q.id);
      }
    });
  }
  return out;
}

/**
 * Tách khung chú thích của câu: khung của phần (luôn in phía trên câu) và khung riêng của câu (in trên / dưới theo notePos).
 * `noteSection` = số khung đầu thuộc về phần; không ghi thì: câu mở đầu phần có từ 2 khung trở lên → khung đầu là của phần.
 */
export function noteParts(q: { note?: string; noteSection?: number }, start: boolean): { section: string[]; question: string[] } {
  const boxes = noteBoxes(q.note);
  const n = Math.min(boxes.length, Math.max(0, q.noteSection ?? (start && boxes.length >= 2 ? 1 : 0)));
  return { section: boxes.slice(0, n), question: boxes.slice(n) };
}

/** Một loại khung chú thích của câu: khung của phần / dạng (`snote`) hoặc khung riêng của câu (`note`). */
export interface NoteFrame {
  /** Khoá định dạng trong layout.styles */
  key: string;
  ofSection: boolean;
  /** Mã phần (dạng) chứa câu */
  group: string;
}

/** Mọi khung chú thích có trong đề, để định dạng hàng loạt theo dạng hoặc theo câu. */
export function noteFrames(qs: AssessmentQuestion[]): NoteFrame[] {
  const starts = noteStarts(qs);
  return examGroups(qs).flatMap((g) =>
    g.questions.flatMap((q) => {
      const p = noteParts(q, starts.has(q.id));
      return [
        ...(p.section.length ? [{ key: `Q:${q.id}:snote`, ofSection: true, group: g.id }] : []),
        ...(p.question.length ? [{ key: `Q:${q.id}:note`, ofSection: false, group: g.id }] : []),
      ];
    }),
  );
}

const noteKeyOf = (key: string) => key.replace(/:snote$/, ':note');

/** Định dạng của một chỗ; khung của phần chưa có định dạng riêng thì theo khung của câu (đề lưu trước khi tách hai loại). */
export function styleAt(styles: Record<string, EditStyle>, key: string): EditStyle | undefined {
  return styles[key] ?? (key.endsWith(':snote') ? styles[noteKeyOf(key)] : undefined);
}

/**
 * Ghi định dạng cho nhiều chỗ (`next` trả null = bỏ định dạng). Câu có cả khung của phần lẫn khung của câu:
 * hai khung được tách riêng, sửa khung này không kéo theo khung kia.
 */
export function putStyles(styles: Record<string, EditStyle>, keys: string[], qs: AssessmentQuestion[], next: (cur: EditStyle | undefined) => EditStyle | null): Record<string, EditStyle> {
  const out = { ...styles };
  const sections = new Set(noteFrames(qs).filter((f) => f.ofSection).map((f) => f.key));
  for (const key of keys) {
    // Khung của phần đang "đi theo" khung của câu → chốt lại định dạng hiện tại trước khi khung của câu đổi
    const sectionKey = key.replace(/:note$/, ':snote');
    if (sectionKey !== key && sections.has(sectionKey) && !out[sectionKey]) out[sectionKey] = styles[key] ?? { border: 'thin' };
  }
  for (const key of keys) {
    const v = next(styleAt(styles, key));
    if (v && Object.keys(v).length) out[key] = v;
    else delete out[key];
  }
  // Bỏ định dạng khung của phần mà khung của câu vẫn có định dạng: ghi rõ kiểu mặc định để không "đi theo" trở lại
  for (const key of keys) if (key.endsWith(':snote') && !out[key] && out[noteKeyOf(key)]) out[key] = { border: 'thin' };
  return out;
}

const what = (s?: string) => s?.trim().replace(/\s+/g, ' ').slice(0, 160) || '';

/** Nội dung mẫu của khung chú thích theo ngôn ngữ đề ([…] = chỗ AI viết nội dung thật). */
function noteSample(lang: string, perQuestion: boolean, hint?: string): string[] {
  const h = what(hint);
  if (h) return perQuestion ? ['[Chú thích]', `[${h} — riêng cho câu này]`] : ['[Chú thích]', `[${h} — trọng tâm của phần]`, '[ví dụ mẫu / ghi chú thêm]'];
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
 * khung của phần — trước câu đầu tiên của từng phần (sau "[Phần]", trước "[Đoạn dẫn]");
 * khung của câu — ngay trên từng câu (câu đầu phần có cả hai: khung phần rồi khung câu).
 */
export function addNoteSamples(example: string, mode: PromptNotes | NoteOptions | undefined, lang: string): string {
  const o = noteOptions(mode);
  if (!o.section && !o.question) return example;
  const lines = example.split('\n');
  const out: string[] = [];
  let placed = false;
  for (const l of lines) {
    const t = l.trim();
    if (/^\[Phần\]/i.test(t)) placed = false;
    if (o.section && !placed && (QUESTION_LINE.test(t) || /^\[Đoạn dẫn\]/i.test(t))) {
      out.push(...noteSample(lang, false, o.sectionWhat));
      placed = true;
    }
    if (o.question && QUESTION_LINE.test(t)) out.push(...noteSample(lang, true, o.questionWhat));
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
  const notes = noteOptions(info.notes);
  const qMark = [langs.has('vi') && '"Câu N."', langs.has('en') && '"Question N."', langs.has('zh') && '"第N题"'].filter(Boolean).join(' / ');
  const secWhat = what(notes.sectionWhat);
  const qWhat = what(notes.questionWhat);
  if (notes.section)
    rules.push(
      `KHUNG CHÚ THÍCH CỦA PHẦN — BẮT BUỘC ở MỖI phần: ngay trước câu đầu tiên của phần (sau dòng "[Phần] …", trước "[Đoạn dẫn]" nếu có) viết một dòng "[Chú thích]", các dòng tiếp theo là nội dung khung (3–8 dòng): ${secWhat ? `${secWhat} — dùng chung cho cả phần, kèm 1–2 ví dụ mẫu` : 'kiến thức / công thức / cấu trúc trọng tâm của phần và 1–2 ví dụ mẫu'}. Khung kết thúc khi gặp dòng ${qMark}${notes.question ? ', dòng "[Chú thích]" kế tiếp' : ''} hoặc "[Đoạn dẫn]". Trong khung KHÔNG ghi đáp án của các câu; dòng ví dụ được phép đánh số "1. …".`,
    );
  if (notes.question)
    rules.push(
      `KHUNG CHÚ THÍCH CỦA CÂU — BẮT BUỘC trước MỖI câu: ngay trên dòng ${qMark} viết một dòng "[Chú thích]", tiếp theo 1–4 dòng ${qWhat ? `${qWhat} — RIÊNG cho câu đó` : 'gợi ý / lưu ý / kiến thức cần nhớ RIÊNG cho câu đó'} (không lặp lại nguyên văn câu, KHÔNG để lộ đáp án). Khung kết thúc khi gặp dòng ${qMark}.`,
    );
  if (notes.section && notes.question)
    rules.push('Câu đầu tiên của mỗi phần có HAI khung liền nhau: khung của phần viết trước, khung của câu viết sau — mỗi khung mở bằng một dòng "[Chú thích]" riêng (hai khung được in tách riêng).');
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
  out.push('', 'VÍ DỤ ĐÚNG ĐỊNH DẠNG (chỉ minh hoạ cách viết, không chép nội dung):', '=== BẮT ĐẦU VÍ DỤ ===', examples.join('\n\n'), '=== HẾT VÍ DỤ ===');
  const noteAsk = [notes.section && 'mỗi phần có khung [Chú thích] của phần', notes.question && 'câu nào cũng có khung [Chú thích] riêng phía trên'].filter(Boolean).join(', ');
  out.push('', `Hãy trả về TOÀN BỘ đề (đủ ${questions.length} câu${noteAsk ? `, ${noteAsk}` : ''}) theo đúng cấu trúc và định dạng trên${named ? ', bắt đầu bằng dòng "[Phần] …" đầu tiên' : ''}. Nếu đề quá dài, viết lần lượt từng phần và dừng lại hỏi "Tiếp tục?" giữa các phần.`);
  return out.join('\n');
}
