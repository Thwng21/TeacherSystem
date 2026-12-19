/**
 * Mã đề lưu lại: tạo nhiều mã từ đề gốc (trộn câu trong từng phần, trộn phương án), xem và sửa riêng
 * từng mã (đổi vị trí câu, trộn lại phương án, thay câu), chọn mã để in.
 */
import { isSectioned, seededShuffle, type AssessmentQuestion } from './assessment';
import { sectionRuns } from './exam-fill';
import { examGroups, examVersion, lettersOnly, MAX_CODES, optionOrder, permuteOptions, type ExamCode, type PaperLayout } from './exam-layout';

export interface MakeCodeOptions {
  /** Hạt trộn (cùng hạt → cùng kết quả) */
  seed: string;
  /** Trộn thứ tự câu trong từng phần (đề chia phần có bài đọc dùng chung luôn giữ thứ tự) */
  shuffleQuestions?: boolean;
  /** Trộn thứ tự phương án trắc nghiệm */
  shuffleOptions?: boolean;
}

/**
 * Phần của đề theo mẫu có trộn câu được không: được, trừ khi trong phần có đoạn dẫn giữa chừng
 * (bài đọc / hội thoại dùng chung cho một nhóm câu) hoặc là câu nghe chỉ có chữ cái A B C (theo thứ tự băng).
 */
export function runShufflable(run: AssessmentQuestion[]): boolean {
  if (run.length < 2) return false;
  if (run.some((q, k) => k > 0 && q.intro?.trim())) return false;
  return !run.some((q) => (q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') && lettersOnly(q.options));
}

/** Đề có phần nào trộn thứ tự câu được không. */
export function canShuffleQuestions(questions: AssessmentQuestion[]): boolean {
  if (!isSectioned(questions)) return questions.length > 1;
  return sectionRuns(questions).some(([s, e]) => runShufflable(questions.slice(s, e + 1)));
}

/** Thứ tự câu trộn trong từng phần (không đổi phần nào trước phần nào). */
function shuffledOrder(questions: AssessmentQuestion[], seed: string): string[] {
  if (!isSectioned(questions)) return examGroups(questions).flatMap((g) => seededShuffle(g.questions, `${seed}:${g.id}`).map((q) => q.id));
  return sectionRuns(questions).flatMap(([s, e], r) => {
    const run = questions.slice(s, e + 1);
    return (runShufflable(run) ? seededShuffle(run, `${seed}:r${r}`) : run).map((q) => q.id);
  });
}

/**
 * Lời dẫn đầu phần ("Thí sinh trả lời từ câu 1 đến câu 12…") luôn in trước câu đứng đầu phần,
 * kể cả khi câu gốc mang lời dẫn bị trộn xuống dưới.
 */
function keepSectionIntro(master: AssessmentQuestion[], out: AssessmentQuestion[]): AssessmentQuestion[] {
  const res = out.slice();
  for (const [s, e] of sectionRuns(master)) {
    const head = master[s];
    if (!head.intro || master.slice(s + 1, e + 1).some((q) => q.intro)) continue;
    const ids = new Set(master.slice(s, e + 1).map((q) => q.id));
    const firstAt = res.findIndex((q) => ids.has(q.id));
    const headAt = res.findIndex((q) => q.id === head.id);
    if (firstAt < 0 || headAt < 0 || firstAt === headAt) continue;
    const intro = res[headAt].intro;
    const moved = { ...res[headAt] };
    delete moved.intro;
    res[headAt] = moved;
    res[firstAt] = { ...res[firstAt], intro };
  }
  return res;
}

/** Tạo một mã đề mới từ đề gốc. */
export function makeCode(questions: AssessmentQuestion[], code: number, o: MakeCodeOptions): ExamCode {
  const order = o.shuffleQuestions === false ? questions.map((q) => q.id) : shuffledOrder(questions, o.seed);
  const c: ExamCode = { code, order };
  if (o.shuffleOptions !== false) {
    const options: Record<string, number[]> = {};
    for (const q of questions) {
      const p = optionOrder(q, o.seed);
      if (p && p.some((v, i) => v !== i)) options[q.id] = p;
    }
    if (Object.keys(options).length) c.options = options;
  }
  return c;
}

/** Mã đề giống hệt cách in tự động trước đây (mã thứ i của `versions`) — để lưu lại mà không đổi đề đã in. */
export function legacyCodes(questions: AssessmentQuestion[], layout: Pick<PaperLayout, 'versions' | 'firstCode'>, seed: string): ExamCode[] {
  return Array.from({ length: layout.versions }, (_, i) => {
    const s = `${seed}:${i}`;
    const order = examVersion(questions, i, seed).map((q) => q.id);
    const c: ExamCode = { code: layout.firstCode + i, order };
    if (i > 0) {
      const options: Record<string, number[]> = {};
      for (const q of questions) {
        const p = optionOrder(q, s);
        if (p && p.some((v, k) => v !== k)) options[q.id] = p;
      }
      if (Object.keys(options).length) c.options = options;
    }
    return c;
  });
}

/**
 * Đề của một mã: câu theo thứ tự đã lưu, áp thứ tự phương án, câu thay riêng.
 * Câu mới thêm vào đề gốc sau khi tạo mã được chèn sau câu đứng trước nó ở đề gốc; câu đã xoá bị bỏ qua.
 */
export function materializeCode(questions: AssessmentQuestion[], c: ExamCode): AssessmentQuestion[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ids = c.order.filter((id) => byId.has(id));
  const placed = new Set(ids);
  questions.forEach((q, i) => {
    if (placed.has(q.id)) return;
    const prev = questions
      .slice(0, i)
      .reverse()
      .find((p) => placed.has(p.id));
    ids.splice(prev ? ids.indexOf(prev.id) + 1 : 0, 0, q.id);
    placed.add(q.id);
  });
  return keepSectionIntro(
    questions,
    ids.map((id) => applyCode(byId.get(id)!, c)),
  );
}

/** Một câu gốc trong mã đề: câu thay riêng (giữ điểm, phần, đoạn dẫn của câu gốc) hoặc câu gốc đã trộn phương án. */
export function applyCode(q: AssessmentQuestion, c: ExamCode): AssessmentQuestion {
  const r = c.replace?.[q.id];
  if (r) {
    const out = { ...r, id: q.id, points: q.points } as AssessmentQuestion;
    if (q.section) out.section = q.section;
    else delete out.section;
    if (r.intro === undefined && q.intro !== undefined) out.intro = q.intro;
    if (r.note === undefined && q.note !== undefined) out.note = q.note;
    if (r.notePos === undefined && q.notePos !== undefined) out.notePos = q.notePos;
    if (r.noteSection === undefined && q.noteSection !== undefined) out.noteSection = q.noteSection;
    return out;
  }
  const p = c.options?.[q.id];
  return p ? permuteOptions(q, p) : q;
}

/** Số mã đề kế tiếp chưa dùng. */
export function nextCodeNumber(codes: ExamCode[], first = 101): number {
  let n = codes.length ? Math.max(...codes.map((c) => c.code)) + 1 : first;
  while (codes.some((c) => c.code === n)) n++;
  return Math.min(9999, n);
}

/** Tạo nhiều mã đề cùng lúc. `keepFirst`: mã đầu giữ nguyên thứ tự đề gốc. */
export function makeCodes(questions: AssessmentQuestion[], count: number, first: number, o: Omit<MakeCodeOptions, 'seed'> & { keepFirst?: boolean; seed: string }): ExamCode[] {
  const n = Math.min(MAX_CODES, Math.max(1, Math.round(count)));
  return Array.from({ length: n }, (_, i) =>
    i === 0 && o.keepFirst ? { code: first + i, order: questions.map((q) => q.id) } : makeCode(questions, first + i, { ...o, seed: `${o.seed}:${first + i}` }),
  );
}

/** Các mã đề sẽ in: mã đã lưu (theo lựa chọn in), hoặc trộn tự động theo số mã như trước. */
export function printVersions(questions: AssessmentQuestion[], layout: PaperLayout, seed: string): { code: number | null; questions: AssessmentQuestion[] }[] {
  if (layout.codes.length) {
    const sel = layout.printCodes.length ? layout.codes.filter((c) => layout.printCodes.includes(c.code)) : layout.codes;
    return (sel.length ? sel : layout.codes).map((c) => ({ code: c.code, questions: materializeCode(questions, c) }));
  }
  const withCode = layout.versions > 1 || layout.showCode;
  return Array.from({ length: layout.versions }, (_, i) => ({ code: withCode ? layout.firstCode + i : null, questions: examVersion(questions, i, seed) }));
}
