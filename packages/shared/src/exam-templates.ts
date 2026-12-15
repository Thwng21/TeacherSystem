/**
 * "Tạo đề" theo mẫu: cấu trúc chuẩn của các kỳ thi/kiểm tra phổ biến hiện nay.
 * Mỗi mẫu là danh sách khối câu (phần, dạng câu, số câu, điểm, đoạn dẫn); buildExamQuestions sinh
 * "đề khung" — các câu đánh dấu draft để thầy cô soạn/dán nội dung, giữ nguyên phần, điểm và hướng dẫn.
 *
 * Số câu, thời gian, điểm theo cấu trúc công bố (đề minh hoạ tốt nghiệp THPT từ 2025 của Bộ GD&ĐT,
 * CV 7991/BGDĐT-GDTrH cho kiểm tra định kỳ, định dạng IELTS / TOEIC / HSK 2.0 / VSTEP / Cambridge / TOPIK).
 * Đây là cấu trúc tham khảo — thầy cô đổi số câu, điểm, thêm bớt phần ở bước tạo đề.
 */
import type { AssessmentKind, AssessmentQuestion, AssessmentQuestionType } from './assessment';
import { splitPoints, type PaperLayout } from './exam-layout';

export type ExamCategory = 'THPT' | 'DINHKY' | 'EN' | 'ZH' | 'OTHER';

export const EXAM_CATEGORIES: { key: ExamCategory; label: string; desc: string }[] = [
  { key: 'THPT', label: 'Thi tốt nghiệp THPT', desc: 'Cấu trúc đề từ năm 2025: trắc nghiệm nhiều lựa chọn, Đúng – Sai, trả lời ngắn; Ngữ văn tự luận.' },
  { key: 'DINHKY', label: 'Kiểm tra định kỳ · thường xuyên', desc: 'Giữa kỳ, cuối kỳ THCS – THPT theo định hướng CV 7991; đề 15 phút; Ngữ văn, Tiếng Anh THCS.' },
  { key: 'EN', label: 'Tiếng Anh – chứng chỉ', desc: 'IELTS, TOEIC, VSTEP, Cambridge A2 Key – B1 Preliminary.' },
  { key: 'ZH', label: 'Tiếng Trung – HSK', desc: 'HSK 1 đến HSK 6: nghe, đọc, viết đúng số phần, số câu của đề thật.' },
  { key: 'OTHER', label: 'Ngôn ngữ khác · tự thiết kế', desc: 'TOPIK I tiếng Hàn và mẫu trống để thầy cô tự dựng cấu trúc đề riêng.' },
];

/** Một khối câu cùng dạng trong một phần của đề. */
export interface ExamBlock {
  /** Tên phần in trên đề (các khối liền nhau cùng tên thuộc cùng một phần) */
  section: string;
  /**
   * Đoạn dẫn của khối, in trước câu đầu khối. Ký hiệu được thay khi tạo đề:
   * {from}/{to} = số câu đầu/cuối của khối; {sfrom}/{sto} = của cả phần.
   */
  intro?: string;
  type: AssessmentQuestionType;
  count: number;
  /** Điểm mỗi câu, hoặc điểm từng câu theo thứ tự */
  points: number | number[];
  /** Số phương án của câu trắc nghiệm (mặc định 4) */
  options?: number;
  /** Phương án cố định cho mọi câu (vd TRUE / FALSE / NOT GIVEN, √ / ×) */
  fixedOptions?: string[];
  /** Phương án chỉ là chữ cái A, B, C… (nội dung nằm ở băng nghe / tranh / bảng chọn chung) */
  letters?: boolean;
  /** Số ý của câu Đúng – Sai (mặc định 4) */
  statements?: number;
  /** Các câu dùng chung một bài đọc / đoạn hội thoại: số câu của từng nhóm */
  groups?: number[];
  /** Đoạn dẫn đầu mỗi nhóm; {from}/{to} = câu đầu/cuối của nhóm, {n} = thứ tự nhóm */
  groupIntro?: string;
  /** Gợi ý nội dung câu khung */
  prompt?: string;
  /** Hướng dẫn chấm khung (tự luận) */
  guide?: string;
}

export interface ExamTemplate {
  key: string;
  category: ExamCategory;
  name: string;
  /** Nhãn ngắn trên thẻ, vd "THPT 2025", "IELTS" */
  badge: string;
  desc: string;
  /** Căn cứ / nguồn cấu trúc */
  basis: string;
  /** Môn mặc định in trên đề */
  subject: string;
  /** Môn có cùng cấu trúc — thầy cô chọn một */
  subjects?: string[];
  gradeLabel?: string;
  examName: string;
  minutes: number;
  /** Thang điểm của bài (điểm câu được quy đổi về thang này) */
  totalPoints: number;
  kind: AssessmentKind;
  blocks: ExamBlock[];
  /** Tổng điểm của cả phần (chia đều cho các câu trong phần), theo tên phần */
  sectionTotals?: Record<string, number>;
  /** Tuỳ chọn in riêng của mẫu */
  layout?: Partial<PaperLayout>;
  /** Cách tính điểm / quy đổi (hiện ở bước tạo đề) */
  scoreNote?: string;
  /** Màu thẻ (token globals.css) */
  tint: 'sun' | 'sky' | 'coral' | 'leaf' | 'grape' | 'teal' | 'rose' | 'amber';
  /** Nội dung mẫu (định dạng nhập đề) — thầy cô chọn "điền sẵn" khi tạo để có ngay một đề hoàn chỉnh */
  sample?: { name: string; text: string };
}

// ───────────────────────── Tuỳ chọn in dùng lại ─────────────────────────

const THPT_LAYOUT: Partial<PaperLayout> = {
  restartNumbering: true,
  showPoints: false,
  showCode: true,
  infoName: true,
  infoClass: false,
  infoSbd: true,
  scoreStyle: 'none',
  answerSheet: 'separate',
  bubbleStyle: 'bubbles',
  sheetAllParts: true,
  answerLinesShort: false,
  note: '(Đề thi có … trang)',
};

const INTL_LAYOUT: Partial<PaperLayout> = {
  numberLabel: '',
  showPoints: false,
  showCode: false,
  infoName: true,
  infoClass: true,
  infoSbd: false,
  scoreStyle: 'score',
  answerSheet: 'separate',
  bubbleStyle: 'bubbles',
  sheetAllParts: true,
  answerLinesShort: true,
  note: '',
  endText: '— END OF TEST —',
};

// ───────────────────────── Thi tốt nghiệp THPT (từ 2025) ─────────────────────────

const THPT_P1 = (count: number): ExamBlock => ({
  section: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
  intro: 'Thí sinh trả lời từ câu {from} đến câu {to}. Mỗi câu hỏi thí sinh chỉ chọn một phương án.',
  type: 'SINGLE_CHOICE',
  count,
  points: 0.25,
});
const THPT_P2: ExamBlock = {
  section: 'PHẦN II. Câu trắc nghiệm đúng sai.',
  intro: 'Thí sinh trả lời từ câu {from} đến câu {to}. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
  type: 'TRUE_FALSE',
  count: 4,
  points: 1,
};
const THPT_P3 = (count: number, points: number): ExamBlock => ({
  section: 'PHẦN III. Câu trắc nghiệm trả lời ngắn.',
  intro: 'Thí sinh trả lời từ câu {from} đến câu {to}.',
  type: 'SHORT_ANSWER',
  count,
  points,
});

const THPT: ExamTemplate[] = [
  {
    key: 'thpt-toan',
    category: 'THPT',
    name: 'Toán – tốt nghiệp THPT',
    badge: 'THPT 2025',
    desc: '22 câu: 12 trắc nghiệm (3 điểm), 4 câu Đúng – Sai (4 điểm), 6 câu trả lời ngắn (3 điểm). 90 phút.',
    basis: 'Đề minh hoạ kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ GD&ĐT)',
    subject: 'Toán',
    gradeLabel: 'Lớp 12',
    examName: 'ĐỀ THI THỬ TỐT NGHIỆP THPT',
    minutes: 90,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [THPT_P1(12), THPT_P2, THPT_P3(6, 0.5)],
    layout: THPT_LAYOUT,
    scoreNote: 'Phần I: 0,25 điểm/câu. Phần II: đúng 1 ý 0,1 – 2 ý 0,25 – 3 ý 0,5 – 4 ý 1 điểm. Phần III: 0,5 điểm/câu.',
    tint: 'sky',
  },
  {
    key: 'thpt-khtn',
    category: 'THPT',
    name: 'Vật lí · Hoá học · Sinh học · Địa lí',
    badge: 'THPT 2025',
    desc: '28 câu: 18 trắc nghiệm (4,5 điểm), 4 câu Đúng – Sai (4 điểm), 6 câu trả lời ngắn (1,5 điểm). 50 phút.',
    basis: 'Đề minh hoạ kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ GD&ĐT)',
    subject: 'Vật lí',
    subjects: ['Vật lí', 'Hoá học', 'Sinh học', 'Địa lí'],
    gradeLabel: 'Lớp 12',
    examName: 'ĐỀ THI THỬ TỐT NGHIỆP THPT',
    minutes: 50,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [THPT_P1(18), THPT_P2, THPT_P3(6, 0.25)],
    layout: THPT_LAYOUT,
    scoreNote: 'Phần I: 0,25 điểm/câu. Phần II: đúng 1 ý 0,1 – 2 ý 0,25 – 3 ý 0,5 – 4 ý 1 điểm. Phần III: 0,25 điểm/câu.',
    tint: 'leaf',
  },
  {
    key: 'thpt-xh',
    category: 'THPT',
    name: 'Lịch sử · GDKT&PL · Tin học · Công nghệ',
    badge: 'THPT 2025',
    desc: '28 câu: 24 trắc nghiệm (6 điểm), 4 câu Đúng – Sai (4 điểm). 50 phút.',
    basis: 'Đề minh hoạ kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ GD&ĐT)',
    subject: 'Lịch sử',
    subjects: ['Lịch sử', 'Giáo dục kinh tế và pháp luật', 'Tin học', 'Công nghệ'],
    gradeLabel: 'Lớp 12',
    examName: 'ĐỀ THI THỬ TỐT NGHIỆP THPT',
    minutes: 50,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [THPT_P1(24), THPT_P2],
    layout: THPT_LAYOUT,
    scoreNote: 'Phần I: 0,25 điểm/câu. Phần II: đúng 1 ý 0,1 – 2 ý 0,25 – 3 ý 0,5 – 4 ý 1 điểm.',
    tint: 'amber',
  },
  {
    key: 'thpt-anh',
    category: 'THPT',
    name: 'Tiếng Anh – tốt nghiệp THPT',
    badge: 'THPT 2025',
    desc: '40 câu trắc nghiệm: 2 bài đọc thông báo/quảng cáo, sắp xếp câu, điền câu vào đoạn, 2 bài đọc hiểu. 50 phút.',
    basis: 'Đề minh hoạ môn Tiếng Anh kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ GD&ĐT)',
    subject: 'Tiếng Anh',
    gradeLabel: 'Lớp 12',
    examName: 'ĐỀ THI THỬ TỐT NGHIỆP THPT',
    minutes: 50,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [
      {
        section: '',
        intro:
          'Read the following advertisement and mark the letter A, B, C or D on your answer sheet to indicate the option that best fits each of the numbered blanks from {from} to {to}.\n\n[Dán bài quảng cáo / thông báo có chỗ trống ({from})–({to})]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 0.25,
        prompt: '[Phương án cho chỗ trống]',
      },
      {
        section: '',
        intro:
          'Read the following leaflet and mark the letter A, B, C or D on your answer sheet to indicate the option that best fits each of the numbered blanks from {from} to {to}.\n\n[Dán tờ rơi có chỗ trống ({from})–({to})]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 0.25,
        prompt: '[Phương án cho chỗ trống]',
      },
      {
        section: '',
        intro:
          'Mark the letter A, B, C or D on your answer sheet to indicate the best arrangement of utterances or sentences to make a meaningful exchange or text in each of the following questions from {from} to {to}.',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 0.25,
        prompt: '[Các câu a–e cần sắp xếp]',
      },
      {
        section: '',
        intro:
          'Read the following passage and mark the letter A, B, C or D on your answer sheet to indicate the option that best fits each of the numbered blanks from {from} to {to}.\n\n[Dán đoạn văn có chỗ trống ({from})–({to})]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 0.25,
        prompt: '[Câu / mệnh đề điền vào chỗ trống]',
      },
      {
        section: '',
        intro:
          'Read the following passage and mark the letter A, B, C or D on your answer sheet to indicate the correct answer to each of the following questions from {from} to {to}.\n\n[Dán bài đọc 1]',
        type: 'SINGLE_CHOICE',
        count: 8,
        points: 0.25,
      },
      {
        section: '',
        intro:
          'Read the following passage and mark the letter A, B, C or D on your answer sheet to indicate the correct answer to each of the following questions from {from} to {to}.\n\n[Dán bài đọc 2]',
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 0.25,
      },
    ],
    layout: { ...THPT_LAYOUT, numberLabel: 'Question', restartNumbering: false },
    scoreNote: '0,25 điểm/câu.',
    tint: 'rose',
  },
  {
    key: 'thpt-van',
    category: 'THPT',
    name: 'Ngữ văn – tốt nghiệp THPT',
    badge: 'THPT 2025',
    desc: 'Tự luận: Đọc hiểu 5 câu (4 điểm); Viết đoạn nghị luận ~200 chữ (2 điểm) và bài văn nghị luận ~600 chữ (4 điểm). 120 phút.',
    basis: 'Đề minh hoạ môn Ngữ văn kỳ thi tốt nghiệp THPT từ năm 2025 (Bộ GD&ĐT)',
    subject: 'Ngữ văn',
    gradeLabel: 'Lớp 12',
    examName: 'ĐỀ THI THỬ TỐT NGHIỆP THPT',
    minutes: 120,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [
      {
        section: 'I. ĐỌC HIỂU (4,0 điểm)',
        intro: 'Đọc văn bản sau:\n\n[Dán văn bản đọc hiểu — ghi rõ nguồn trích]\n\nThực hiện các yêu cầu từ câu {from} đến câu {to}:',
        type: 'ESSAY',
        count: 5,
        points: [0.5, 0.5, 1, 1, 1],
        prompt: '[Yêu cầu đọc hiểu]',
      },
      {
        section: 'II. VIẾT (6,0 điểm)',
        type: 'ESSAY',
        count: 1,
        points: 2,
        prompt: 'Viết đoạn văn nghị luận (khoảng 200 chữ) [nêu vấn đề nghị luận].',
        guide: '[Hướng dẫn chấm đoạn văn nghị luận]',
      },
      {
        section: 'II. VIẾT (6,0 điểm)',
        type: 'ESSAY',
        count: 1,
        points: 4,
        prompt: 'Viết bài văn nghị luận (khoảng 600 chữ) [nêu vấn đề nghị luận].',
        guide: '[Hướng dẫn chấm bài văn nghị luận]',
      },
    ],
    layout: { ...THPT_LAYOUT, restartNumbering: false, answerSheet: 'none', essayStyle: 'none', note: '(Thí sinh làm bài trên giấy thi)' },
    tint: 'coral',
  },
];

// ───────────────────────── Kiểm tra định kỳ · thường xuyên ─────────────────────────

const SUBJECTS_THCS = [
  'Toán',
  'Khoa học tự nhiên',
  'Lịch sử và Địa lí',
  'Tin học',
  'Công nghệ',
  'Giáo dục công dân',
  'Vật lí',
  'Hoá học',
  'Sinh học',
  'Lịch sử',
  'Địa lí',
  'GDKT&PL',
];

const DINHKY: ExamTemplate[] = [
  {
    key: 'dk-7991',
    category: 'DINHKY',
    name: 'Giữa kỳ / cuối kỳ – cấu trúc mới',
    badge: 'CV 7991',
    desc: '4 phần: 12 trắc nghiệm (3đ), 2 câu Đúng – Sai (2đ), 4 câu trả lời ngắn (2đ), tự luận (3đ).',
    basis: 'Định hướng CV 7991/BGDĐT-GDTrH (12/2024) về kiểm tra định kỳ THCS, THPT',
    subject: 'Toán',
    subjects: SUBJECTS_THCS,
    examName: 'ĐỀ KIỂM TRA GIỮA HỌC KỲ I',
    minutes: 60,
    totalPoints: 10,
    kind: 'GK',
    blocks: [
      {
        section: 'PHẦN I. TRẮC NGHIỆM NHIỀU LỰA CHỌN',
        intro: 'Học sinh trả lời từ câu {from} đến câu {to}. Mỗi câu hỏi chỉ chọn một phương án.',
        type: 'SINGLE_CHOICE',
        count: 12,
        points: 0.25,
      },
      {
        section: 'PHẦN II. TRẮC NGHIỆM ĐÚNG – SAI',
        intro: 'Học sinh trả lời từ câu {from} đến câu {to}. Trong mỗi ý a), b), c), d) ở mỗi câu, chọn Đúng hoặc Sai.',
        type: 'TRUE_FALSE',
        count: 2,
        points: 1,
      },
      { section: 'PHẦN III. TRẮC NGHIỆM TRẢ LỜI NGẮN', intro: 'Học sinh trả lời từ câu {from} đến câu {to}.', type: 'SHORT_ANSWER', count: 4, points: 0.5 },
      { section: 'PHẦN IV. TỰ LUẬN', type: 'ESSAY', count: 3, points: 1 },
    ],
    layout: { restartNumbering: false, showPoints: true },
    scoreNote: 'Tỉ lệ tham khảo 3 – 2 – 2 – 3; môn không có câu trả lời ngắn thì chuyển số điểm sang phần khác.',
    tint: 'sky',
  },
  {
    key: 'dk-73',
    category: 'DINHKY',
    name: 'Đề trắc nghiệm – tự luận 7 : 3',
    badge: 'Định kỳ',
    desc: '28 câu trắc nghiệm (7 điểm) + 3 câu tự luận (3 điểm). Dùng cho đề giữa kỳ, cuối kỳ 45 phút.',
    basis: 'Cấu trúc đề kiểm tra phổ biến ở THCS, THPT',
    subject: 'Tin học',
    subjects: SUBJECTS_THCS,
    examName: 'ĐỀ KIỂM TRA CUỐI HỌC KỲ I',
    minutes: 45,
    totalPoints: 10,
    kind: 'CK',
    blocks: [
      { section: 'PHẦN I. TRẮC NGHIỆM (7,0 điểm)', type: 'SINGLE_CHOICE', count: 28, points: 0.25 },
      { section: 'PHẦN II. TỰ LUẬN (3,0 điểm)', type: 'ESSAY', count: 3, points: 1 },
    ],
    layout: { showPoints: false },
    tint: 'teal',
  },
  {
    key: 'dk-15p',
    category: 'DINHKY',
    name: 'Kiểm tra 15 phút',
    badge: 'Thường xuyên',
    desc: '10 câu trắc nghiệm, mỗi câu 1 điểm — làm trên giấy hoặc trực tuyến.',
    basis: 'Đánh giá thường xuyên (TT 22/2021)',
    subject: 'Tin học',
    subjects: SUBJECTS_THCS,
    examName: 'KIỂM TRA THƯỜNG XUYÊN',
    minutes: 15,
    totalPoints: 10,
    kind: 'TX',
    blocks: [{ section: '', type: 'SINGLE_CHOICE', count: 10, points: 1 }],
    layout: { showCode: false, scoreStyle: 'scoreComment', answerSheet: 'top', bubbleStyle: 'boxes' },
    tint: 'sun',
  },
  {
    key: 'dk-van-thcs',
    category: 'DINHKY',
    name: 'Ngữ văn THCS – Đọc hiểu + Viết',
    badge: 'Định kỳ',
    desc: 'Đọc hiểu (6đ): 8 câu trắc nghiệm + 2 câu tự luận; Viết (4đ): 1 bài văn. 90 phút.',
    basis: 'Cấu trúc đề kiểm tra định kỳ Ngữ văn THCS theo CT GDPT 2018',
    subject: 'Ngữ văn',
    examName: 'ĐỀ KIỂM TRA CUỐI HỌC KỲ I',
    minutes: 90,
    totalPoints: 10,
    kind: 'CK',
    blocks: [
      {
        section: 'I. ĐỌC HIỂU (6,0 điểm)',
        intro: 'Đọc văn bản sau và trả lời các câu hỏi từ câu {sfrom} đến câu {sto}:\n\n[Dán văn bản đọc hiểu — ghi rõ nguồn trích]',
        type: 'SINGLE_CHOICE',
        count: 8,
        points: 0.5,
      },
      { section: 'I. ĐỌC HIỂU (6,0 điểm)', intro: 'Trả lời các câu hỏi sau:', type: 'ESSAY', count: 2, points: 1 },
      { section: 'II. VIẾT (4,0 điểm)', type: 'ESSAY', count: 1, points: 4, prompt: 'Viết bài văn [kiểu bài] về [đề tài].', guide: '[Hướng dẫn chấm bài viết]' },
    ],
    layout: { showPoints: false, essayStyle: 'none', note: '(Học sinh làm bài ra giấy kiểm tra)' },
    tint: 'coral',
  },
  {
    key: 'dk-anh-thcs',
    category: 'DINHKY',
    name: 'Tiếng Anh THCS – định kỳ',
    badge: 'Định kỳ',
    desc: 'Phonetics, Vocabulary & Grammar, Reading (cloze + comprehension), Writing (rewrite + paragraph). 60 phút.',
    basis: 'Cấu trúc đề kiểm tra Tiếng Anh THCS phổ biến (Global Success)',
    subject: 'Tiếng Anh',
    examName: 'ĐỀ KIỂM TRA CUỐI HỌC KỲ I',
    minutes: 60,
    totalPoints: 10,
    kind: 'CK',
    blocks: [
      {
        section: 'A. PHONETICS (1.0 point)',
        intro: 'Choose the word whose underlined part is pronounced differently from the others or the word that differs from the others in the position of primary stress.',
        type: 'SINGLE_CHOICE',
        count: 4,
        points: 0.25,
      },
      {
        section: 'B. VOCABULARY AND GRAMMAR (3.0 points)',
        intro: 'Choose the best option (A, B, C or D) to complete each sentence.',
        type: 'SINGLE_CHOICE',
        count: 12,
        points: 0.25,
      },
      {
        section: 'C. READING (2.5 points)',
        intro: 'Read the passage and choose the correct word for each numbered blank.\n\n[Dán đoạn văn có chỗ trống ({from})–({to})]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 0.25,
      },
      { section: 'C. READING (2.5 points)', intro: 'Read the passage and answer the questions.\n\n[Dán bài đọc]', type: 'SINGLE_CHOICE', count: 4, points: 0.25 },
      {
        section: 'D. WRITING (3.5 points)',
        intro: 'Rewrite the sentences without changing their meaning.',
        type: 'SHORT_ANSWER',
        count: 4,
        points: 0.5,
        prompt: '[Câu gốc] → [Phần đầu câu viết lại] ……',
      },
      { section: 'D. WRITING (3.5 points)', type: 'ESSAY', count: 1, points: 1.5, prompt: 'Write a paragraph (80–100 words) about [topic].' },
    ],
    layout: { numberLabel: 'Question', showPoints: false },
    tint: 'rose',
  },
];

// ───────────────────────── IELTS ─────────────────────────

const TFNG = ['TRUE', 'FALSE', 'NOT GIVEN'];
const YNNG = ['YES', 'NO', 'NOT GIVEN'];
const ROMAN_HEADINGS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii'];
const IELTS_BAND_LISTENING =
  'Band Listening (tham khảo, số câu đúng/40): 39–40 → 9 · 37–38 → 8.5 · 35–36 → 8 · 32–34 → 7.5 · 30–31 → 7 · 26–29 → 6.5 · 23–25 → 6 · 18–22 → 5.5 · 16–17 → 5 · 13–15 → 4.5 · 10–12 → 4.';
const IELTS_BAND_READING =
  'Band Academic Reading (tham khảo, số câu đúng/40): 39–40 → 9 · 37–38 → 8.5 · 35–36 → 8 · 33–34 → 7.5 · 30–32 → 7 · 27–29 → 6.5 · 23–26 → 6 · 19–22 → 5.5 · 15–18 → 5 · 13–14 → 4.5 · 10–12 → 4.';

const passage = (n: number, minutes: number) =>
  `You should spend about ${minutes} minutes on Questions {sfrom}–{sto}, which are based on Reading Passage ${n} below.\n\n[Dán bài đọc Reading Passage ${n} — tiêu đề và các đoạn A, B, C…]\n\n`;

const EN: ExamTemplate[] = [
  {
    key: 'ielts-listening',
    category: 'EN',
    name: 'IELTS Listening',
    badge: 'IELTS',
    desc: '4 parts × 10 câu = 40 câu: điền form/ghi chú, trắc nghiệm, ghép bản đồ, ghép thông tin. 30 phút + 10 phút chép đáp án.',
    basis: 'Định dạng bài thi IELTS Listening (British Council / IDP)',
    subject: 'IELTS Listening',
    examName: 'IELTS PRACTICE TEST – LISTENING',
    minutes: 40,
    totalPoints: 40,
    kind: 'OTHER',
    blocks: [
      {
        section: 'PART 1',
        intro: 'Questions {from}–{to}\nComplete the form below.\nWrite ONE WORD AND/OR A NUMBER for each answer.',
        type: 'SHORT_ANSWER',
        count: 10,
        points: 1,
        prompt: '[Dòng trên form, vd: Name of hotel: ……]',
      },
      { section: 'PART 2', intro: 'Questions {from}–{to}\nChoose the correct letter, A, B or C.', type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      {
        section: 'PART 2',
        intro: 'Questions {from}–{to}\nLabel the map below.\nWrite the correct letter, A–H, next to Questions {from}–{to}.\n\n[Chèn sơ đồ / bản đồ A–H]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 8,
        letters: true,
        prompt: '[Địa điểm cần xác định]',
      },
      { section: 'PART 3', intro: 'Questions {from}–{to}\nChoose the correct letter, A, B or C.', type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      {
        section: 'PART 3',
        intro: 'Questions {from}–{to}\nChoose FIVE answers from the box and write the correct letter, A–G, next to Questions {from}–{to}.\n\n[Dán khung lựa chọn A–G]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 7,
        letters: true,
      },
      {
        section: 'PART 4',
        intro: 'Questions {from}–{to}\nComplete the notes below.\nWrite ONE WORD ONLY for each answer.\n\n[Tiêu đề bài ghi chú]',
        type: 'SHORT_ANSWER',
        count: 10,
        points: 1,
        prompt: '[Dòng ghi chú có chỗ trống ……]',
      },
    ],
    layout: { ...INTL_LAYOUT },
    scoreNote: `Mỗi câu đúng 1 điểm (thang 40). ${IELTS_BAND_LISTENING}`,
    tint: 'sky',
  },
  {
    key: 'ielts-reading-ac',
    category: 'EN',
    name: 'IELTS Reading (Academic)',
    badge: 'IELTS',
    desc: '3 bài đọc, 40 câu: TRUE/FALSE/NOT GIVEN, ghép tiêu đề, trắc nghiệm, YES/NO/NOT GIVEN, hoàn thành câu/tóm tắt. 60 phút.',
    basis: 'Định dạng bài thi IELTS Academic Reading',
    subject: 'IELTS Reading',
    examName: 'IELTS PRACTICE TEST – ACADEMIC READING',
    minutes: 60,
    totalPoints: 40,
    kind: 'OTHER',
    blocks: [
      {
        section: 'READING PASSAGE 1',
        intro: `${passage(1, 20)}Questions {from}–{to}\nDo the following statements agree with the information given in Reading Passage 1?\nTRUE — if the statement agrees with the information\nFALSE — if the statement contradicts the information\nNOT GIVEN — if there is no information on this`,
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
        fixedOptions: TFNG,
        prompt: '[Câu nhận định]',
      },
      {
        section: 'READING PASSAGE 1',
        intro: 'Questions {from}–{to}\nComplete the notes below.\nChoose ONE WORD ONLY from the passage for each answer.',
        type: 'SHORT_ANSWER',
        count: 7,
        points: 1,
        prompt: '[Dòng ghi chú có chỗ trống ……]',
      },
      {
        section: 'READING PASSAGE 2',
        intro: `${passage(2, 20)}Questions {from}–{to}\nReading Passage 2 has six paragraphs, A–F.\nChoose the correct heading for each paragraph from the list of headings below.\n\nList of Headings\n[i–viii: dán danh sách tiêu đề]`,
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
        fixedOptions: ROMAN_HEADINGS,
        prompt: 'Paragraph [A]',
      },
      { section: 'READING PASSAGE 2', intro: 'Questions {from}–{to}\nChoose the correct letter, A, B, C or D.', type: 'SINGLE_CHOICE', count: 4, points: 1 },
      {
        section: 'READING PASSAGE 2',
        intro: 'Questions {from}–{to}\nComplete the summary below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.\n\n[Dán đoạn tóm tắt có chỗ trống]',
        type: 'SHORT_ANSWER',
        count: 3,
        points: 1,
      },
      { section: 'READING PASSAGE 3', intro: `${passage(3, 20)}Questions {from}–{to}\nChoose the correct letter, A, B, C or D.`, type: 'SINGLE_CHOICE', count: 5, points: 1 },
      {
        section: 'READING PASSAGE 3',
        intro:
          'Questions {from}–{to}\nDo the following statements agree with the claims of the writer in Reading Passage 3?\nYES — if the statement agrees with the claims of the writer\nNO — if the statement contradicts the claims of the writer\nNOT GIVEN — if it is impossible to say what the writer thinks about this',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        fixedOptions: YNNG,
        prompt: '[Câu nhận định]',
      },
      {
        section: 'READING PASSAGE 3',
        intro: 'Questions {from}–{to}\nComplete each sentence with the correct ending, A–F, below.\n\n[Dán các vế câu A–F]',
        type: 'SINGLE_CHOICE',
        count: 4,
        points: 1,
        options: 6,
        letters: true,
        prompt: '[Vế đầu câu]',
      },
    ],
    layout: { ...INTL_LAYOUT },
    scoreNote: `Mỗi câu đúng 1 điểm (thang 40). ${IELTS_BAND_READING}`,
    tint: 'sky',
  },
  {
    key: 'ielts-reading-gt',
    category: 'EN',
    name: 'IELTS Reading (General Training)',
    badge: 'IELTS',
    desc: '3 sections, 40 câu: văn bản đời sống, công việc và một bài đọc dài. 60 phút.',
    basis: 'Định dạng bài thi IELTS General Training Reading',
    subject: 'IELTS Reading',
    examName: 'IELTS PRACTICE TEST – GENERAL TRAINING READING',
    minutes: 60,
    totalPoints: 40,
    kind: 'OTHER',
    blocks: [
      {
        section: 'SECTION 1',
        intro:
          '[Dán văn bản ngắn 1–2 (quảng cáo, thông báo…)]\n\nQuestions {from}–{to}\nDo the following statements agree with the information given in the text?\nTRUE / FALSE / NOT GIVEN',
        type: 'SINGLE_CHOICE',
        count: 7,
        points: 1,
        fixedOptions: TFNG,
        prompt: '[Câu nhận định]',
      },
      {
        section: 'SECTION 1',
        intro: '[Dán các đoạn A–E]\n\nQuestions {from}–{to}\nWhich section, A–E, contains the following information?',
        type: 'SINGLE_CHOICE',
        count: 7,
        points: 1,
        options: 5,
        letters: true,
        prompt: '[Thông tin cần tìm]',
      },
      {
        section: 'SECTION 2',
        intro: '[Dán văn bản về công việc 1]\n\nQuestions {from}–{to}\nComplete the sentences below.\nWrite NO MORE THAN TWO WORDS from the text for each answer.',
        type: 'SHORT_ANSWER',
        count: 6,
        points: 1,
      },
      {
        section: 'SECTION 2',
        intro: '[Dán văn bản về công việc 2]\n\nQuestions {from}–{to}\nChoose the correct letter, A, B, C or D.',
        type: 'SINGLE_CHOICE',
        count: 7,
        points: 1,
      },
      {
        section: 'SECTION 3',
        intro:
          '[Dán bài đọc dài, các đoạn A–G]\n\nQuestions {from}–{to}\nChoose the correct heading for each paragraph from the list of headings below.\n[i–viii: dán danh sách tiêu đề]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
        fixedOptions: ROMAN_HEADINGS,
        prompt: 'Paragraph [A]',
      },
      { section: 'SECTION 3', intro: 'Questions {from}–{to}\nChoose the correct letter, A, B, C or D.', type: 'SINGLE_CHOICE', count: 3, points: 1 },
      {
        section: 'SECTION 3',
        intro: 'Questions {from}–{to}\nComplete the summary below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
        type: 'SHORT_ANSWER',
        count: 4,
        points: 1,
      },
    ],
    layout: { ...INTL_LAYOUT },
    scoreNote: 'Mỗi câu đúng 1 điểm (thang 40). Bảng quy đổi band General Training cao hơn Academic: khoảng 30/40 → 6, 34/40 → 7, 38/40 → 8.',
    tint: 'sky',
  },
  {
    key: 'ielts-writing-ac',
    category: 'EN',
    name: 'IELTS Writing (Academic)',
    badge: 'IELTS',
    desc: 'Task 1: mô tả biểu đồ/bảng/quy trình ≥150 từ (20 phút). Task 2: bài luận ≥250 từ (40 phút).',
    basis: 'Định dạng bài thi IELTS Academic Writing',
    subject: 'IELTS Writing',
    examName: 'IELTS PRACTICE TEST – ACADEMIC WRITING',
    minutes: 60,
    totalPoints: 9,
    kind: 'OTHER',
    blocks: [
      {
        section: 'WRITING TASK 1',
        intro: 'You should spend about 20 minutes on this task.',
        type: 'ESSAY',
        count: 1,
        points: 3,
        prompt:
          '[Mô tả biểu đồ / bảng / quy trình — chèn hình]\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.\n\nWrite at least 150 words.',
        guide: 'Chấm band 0–9 theo 4 tiêu chí: Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy. Điểm nhập = band ÷ 3.',
      },
      {
        section: 'WRITING TASK 2',
        intro: 'You should spend about 40 minutes on this task.',
        type: 'ESSAY',
        count: 1,
        points: 6,
        prompt:
          'Write about the following topic:\n\n[Đề bài]\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words.',
        guide: 'Chấm band 0–9 theo 4 tiêu chí: Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy. Điểm nhập = band × 2 ÷ 3.',
      },
    ],
    layout: { ...INTL_LAYOUT, answerSheet: 'none', essayStyle: 'lines', essayLines: 22 },
    scoreNote: 'Task 2 tính gấp đôi Task 1. Nhập điểm Task 1 = band ÷ 3, Task 2 = band × 2 ÷ 3 → tổng (thang 9) chính là band Writing.',
    tint: 'sky',
  },
  {
    key: 'ielts-writing-gt',
    category: 'EN',
    name: 'IELTS Writing (General Training)',
    badge: 'IELTS',
    desc: 'Task 1: viết thư ≥150 từ (20 phút). Task 2: bài luận ≥250 từ (40 phút).',
    basis: 'Định dạng bài thi IELTS General Training Writing',
    subject: 'IELTS Writing',
    examName: 'IELTS PRACTICE TEST – GENERAL TRAINING WRITING',
    minutes: 60,
    totalPoints: 9,
    kind: 'OTHER',
    blocks: [
      {
        section: 'WRITING TASK 1',
        intro: 'You should spend about 20 minutes on this task.',
        type: 'ESSAY',
        count: 1,
        points: 3,
        prompt:
          '[Tình huống]\n\nWrite a letter to [người nhận]. In your letter\n• [ý 1]\n• [ý 2]\n• [ý 3]\n\nWrite at least 150 words.\nYou do NOT need to write any addresses.\nBegin your letter as follows:\nDear ……………,',
        guide: 'Chấm band 0–9. Điểm nhập = band ÷ 3.',
      },
      {
        section: 'WRITING TASK 2',
        intro: 'You should spend about 40 minutes on this task.',
        type: 'ESSAY',
        count: 1,
        points: 6,
        prompt:
          'Write about the following topic:\n\n[Đề bài]\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.\n\nWrite at least 250 words.',
        guide: 'Chấm band 0–9. Điểm nhập = band × 2 ÷ 3.',
      },
    ],
    layout: { ...INTL_LAYOUT, answerSheet: 'none', essayStyle: 'lines', essayLines: 22 },
    scoreNote: 'Task 2 tính gấp đôi Task 1. Nhập điểm Task 1 = band ÷ 3, Task 2 = band × 2 ÷ 3 → tổng (thang 9) chính là band Writing.',
    tint: 'sky',
  },
  {
    key: 'ielts-speaking',
    category: 'EN',
    name: 'IELTS Speaking (đề nói)',
    badge: 'IELTS',
    desc: 'Part 1 phỏng vấn (4–5 phút), Part 2 thẻ đề nói 2 phút (cue card), Part 3 thảo luận (4–5 phút).',
    basis: 'Định dạng bài thi IELTS Speaking',
    subject: 'IELTS Speaking',
    examName: 'IELTS PRACTICE TEST – SPEAKING',
    minutes: 14,
    totalPoints: 9,
    kind: 'OTHER',
    blocks: [
      {
        section: 'PART 1 – Introduction and interview (4–5 minutes)',
        type: 'ESSAY',
        count: 1,
        points: 3,
        prompt: 'Let’s talk about [topic].\n• [question 1]\n• [question 2]\n• [question 3]\n• [question 4]',
      },
      {
        section: 'PART 2 – Long turn (3–4 minutes)',
        intro:
          'You will have to talk about the topic for one to two minutes. You have one minute to think about what you are going to say. You can make some notes to help you if you wish.',
        type: 'ESSAY',
        count: 1,
        points: 3,
        prompt: 'Describe [topic].\nYou should say:\n• [point 1]\n• [point 2]\n• [point 3]\nand explain [point 4].',
      },
      { section: 'PART 3 – Discussion (4–5 minutes)', type: 'ESSAY', count: 1, points: 3, prompt: '[Chủ đề thảo luận mở rộng]\n• [question 1]\n• [question 2]\n• [question 3]' },
    ],
    layout: { ...INTL_LAYOUT, answerSheet: 'none', essayStyle: 'none', scoreStyle: 'none', infoClass: false },
    scoreNote: 'Chấm band 0–9 theo Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation; điểm mỗi part = band ÷ 3.',
    tint: 'sky',
  },
];

// ───────────────────────── TOEIC ─────────────────────────

const TOEIC_P1: ExamBlock = {
  section: 'PART 1 – PHOTOGRAPHS',
  intro:
    'Directions: For each question in this part, you will hear four statements about a picture in your test book. When you hear the statements, you must select the one statement that best describes what you see in the picture. Then find the number of the question on your answer sheet and mark your answer. The statements will not be printed in your test book and will be spoken only one time.',
  type: 'SINGLE_CHOICE',
  count: 6,
  points: 1,
  options: 4,
  letters: true,
  prompt: '[Chèn ảnh cho câu này]',
};
const TOEIC_P2: ExamBlock = {
  section: 'PART 2 – QUESTION-RESPONSE',
  intro:
    'Directions: You will hear a question or statement and three responses spoken in English. They will not be printed in your test book and will be spoken only one time. Select the best response to the question or statement and mark the letter (A), (B), or (C) on your answer sheet.',
  type: 'SINGLE_CHOICE',
  count: 25,
  points: 1,
  options: 3,
  letters: true,
  prompt: 'Mark your answer on your answer sheet.',
};
const TOEIC_P3: ExamBlock = {
  section: 'PART 3 – CONVERSATIONS',
  intro:
    'Directions: You will hear some conversations between two or more people. You will be asked to answer three questions about what the speakers say in each conversation. Select the best response to each question and mark the letter (A), (B), (C), or (D) on your answer sheet. The conversations will not be printed in your test book and will be spoken only one time.',
  type: 'SINGLE_CHOICE',
  count: 39,
  points: 1,
  groups: Array(13).fill(3),
  groupIntro: 'Questions {from}–{to} refer to the following conversation.',
};
const TOEIC_P4: ExamBlock = {
  section: 'PART 4 – TALKS',
  intro:
    'Directions: You will hear some talks given by a single speaker. You will be asked to answer three questions about what the speaker says in each talk. Select the best response to each question and mark the letter (A), (B), (C), or (D) on your answer sheet. The talks will not be printed in your test book and will be spoken only one time.',
  type: 'SINGLE_CHOICE',
  count: 30,
  points: 1,
  groups: Array(10).fill(3),
  groupIntro: 'Questions {from}–{to} refer to the following talk.',
};
const TOEIC_P5: ExamBlock = {
  section: 'PART 5 – INCOMPLETE SENTENCES',
  intro:
    'Directions: A word, phrase, or sentence is missing in each of the sentences below. Four answer choices are given below each sentence. Select the best answer to complete the sentence. Then mark the letter (A), (B), (C), or (D) on your answer sheet.',
  type: 'SINGLE_CHOICE',
  count: 30,
  points: 1,
  prompt: '[Câu có chỗ trống -------]',
};
const TOEIC_P6: ExamBlock = {
  section: 'PART 6 – TEXT COMPLETION',
  intro:
    'Directions: Read the texts that follow. A word, phrase, or sentence is missing in parts of each text. Four answer choices for each question are given below the text. Select the best answer to complete the text. Then mark the letter (A), (B), (C), or (D) on your answer sheet.',
  type: 'SINGLE_CHOICE',
  count: 16,
  points: 1,
  groups: Array(4).fill(4),
  groupIntro: 'Questions {from}–{to} refer to the following [e-mail / notice / article].\n\n[Dán văn bản có chỗ trống {from}–{to}]',
  prompt: '[Phương án cho chỗ trống]',
};
const TOEIC_P7_SINGLE: ExamBlock = {
  section: 'PART 7 – READING COMPREHENSION',
  intro:
    'Directions: In this part you will read a selection of texts, such as magazine and newspaper articles, e-mails, and instant messages. Each text or set of texts is followed by several questions. Select the best answer for each question and mark the letter (A), (B), (C), or (D) on your answer sheet.',
  type: 'SINGLE_CHOICE',
  count: 29,
  points: 1,
  groups: [2, 2, 2, 3, 3, 3, 3, 3, 4, 4],
  groupIntro: 'Questions {from}–{to} refer to the following [text].\n\n[Dán văn bản {n}]',
};
const TOEIC_P7_MULTI: ExamBlock = {
  section: 'PART 7 – READING COMPREHENSION',
  type: 'SINGLE_CHOICE',
  count: 25,
  points: 1,
  groups: Array(5).fill(5),
  groupIntro: 'Questions {from}–{to} refer to the following [e-mail and article].\n\n[Dán 2–3 văn bản liên quan]',
};
const TOEIC_NOTE = 'Điểm TOEIC thật quy đổi riêng từng kỹ năng (5–495) theo bảng của ETS; ở đây số câu đúng được quy đổi tỉ lệ về thang — chỉ dùng để luyện tập.';

EN.push(
  {
    key: 'toeic-lr',
    category: 'EN',
    name: 'TOEIC Listening & Reading (đầy đủ)',
    badge: 'TOEIC',
    desc: '200 câu, 7 parts: Listening 100 câu (45 phút), Reading 100 câu (75 phút).',
    basis: 'Định dạng TOEIC Listening & Reading (ETS, từ 2019)',
    subject: 'TOEIC Listening & Reading',
    examName: 'TOEIC PRACTICE TEST',
    minutes: 120,
    totalPoints: 990,
    kind: 'OTHER',
    blocks: [TOEIC_P1, TOEIC_P2, TOEIC_P3, TOEIC_P4, TOEIC_P5, TOEIC_P6, TOEIC_P7_SINGLE, TOEIC_P7_MULTI],
    layout: { ...INTL_LAYOUT },
    scoreNote: TOEIC_NOTE,
    tint: 'grape',
  },
  {
    key: 'toeic-l',
    category: 'EN',
    name: 'TOEIC Listening (Part 1–4)',
    badge: 'TOEIC',
    desc: '100 câu: tranh, hỏi – đáp, hội thoại, bài nói. 45 phút.',
    basis: 'Định dạng TOEIC Listening (ETS, từ 2019)',
    subject: 'TOEIC Listening',
    examName: 'TOEIC PRACTICE TEST – LISTENING',
    minutes: 45,
    totalPoints: 495,
    kind: 'OTHER',
    blocks: [TOEIC_P1, TOEIC_P2, TOEIC_P3, TOEIC_P4],
    layout: { ...INTL_LAYOUT },
    scoreNote: TOEIC_NOTE,
    tint: 'grape',
  },
  {
    key: 'toeic-r',
    category: 'EN',
    name: 'TOEIC Reading (Part 5–7)',
    badge: 'TOEIC',
    desc: '100 câu, đánh số 101–200: hoàn thành câu, hoàn thành đoạn văn, đọc hiểu. 75 phút.',
    basis: 'Định dạng TOEIC Reading (ETS, từ 2019)',
    subject: 'TOEIC Reading',
    examName: 'TOEIC PRACTICE TEST – READING',
    minutes: 75,
    totalPoints: 495,
    kind: 'OTHER',
    blocks: [TOEIC_P5, TOEIC_P6, TOEIC_P7_SINGLE, TOEIC_P7_MULTI],
    layout: { ...INTL_LAYOUT, startNumber: 101 },
    scoreNote: TOEIC_NOTE,
    tint: 'grape',
  },
);

// ───────────────────────── VSTEP, Cambridge ─────────────────────────

EN.push(
  {
    key: 'vstep',
    category: 'EN',
    name: 'VSTEP bậc 3–5 (B1–C1)',
    badge: 'VSTEP',
    desc: 'Listening 35 câu (40 phút), Reading 40 câu – 4 bài (60 phút), Writing 2 tasks (60 phút). Speaking thi riêng.',
    basis: 'Định dạng đề thi đánh giá năng lực tiếng Anh bậc 3–5 (VSTEP.3-5, Bộ GD&ĐT)',
    subject: 'Tiếng Anh (VSTEP)',
    examName: 'ĐỀ THI THỬ VSTEP BẬC 3–5',
    minutes: 160,
    totalPoints: 10,
    kind: 'OTHER',
    blocks: [
      {
        section: 'LISTENING',
        intro: 'Part 1 – Questions {from}–{to}\nYou will hear some short announcements and instructions. Choose the correct answer A, B, C or D.',
        type: 'SINGLE_CHOICE',
        count: 8,
        points: 1,
      },
      {
        section: 'LISTENING',
        intro: 'Part 2 – Questions {from}–{to}\nYou will hear three conversations. For each conversation there are four questions.',
        type: 'SINGLE_CHOICE',
        count: 12,
        points: 1,
        groups: [4, 4, 4],
        groupIntro: 'Conversation {n} – Questions {from}–{to}',
      },
      {
        section: 'LISTENING',
        intro: 'Part 3 – Questions {from}–{to}\nYou will hear three talks or lectures. For each talk there are five questions.',
        type: 'SINGLE_CHOICE',
        count: 15,
        points: 1,
        groups: [5, 5, 5],
        groupIntro: 'Talk {n} – Questions {from}–{to}',
      },
      {
        section: 'READING',
        intro: 'Read the passages below and choose the correct answer A, B, C or D.',
        type: 'SINGLE_CHOICE',
        count: 40,
        points: 1,
        groups: [10, 10, 10, 10],
        groupIntro: 'Passage {n} – Questions {from}–{to}\n\n[Dán bài đọc {n}]',
      },
      { section: 'WRITING', intro: 'Task 1 (about 20 minutes)', type: 'ESSAY', count: 1, points: 3.33, prompt: '[Tình huống] Write a letter/e-mail of at least 120 words.' },
      {
        section: 'WRITING',
        intro: 'Task 2 (about 40 minutes)',
        type: 'ESSAY',
        count: 1,
        points: 6.67,
        prompt: 'Write an essay of at least 250 words on the following topic:\n\n[Đề bài]',
      },
    ],
    sectionTotals: { LISTENING: 10, READING: 10 },
    layout: { ...INTL_LAYOUT },
    scoreNote: 'Mỗi kỹ năng thang 10; điểm bài = trung bình 3 kỹ năng Nghe – Đọc – Viết (Speaking thi riêng). Task 2 Writing tính gấp đôi Task 1.',
    tint: 'teal',
  },
  {
    key: 'cam-a2',
    category: 'EN',
    name: 'Cambridge A2 Key (KET)',
    badge: 'Cambridge',
    desc: 'Reading & Writing 7 parts – 32 câu (60 phút), Listening 5 parts – 25 câu (30 phút).',
    basis: 'Định dạng A2 Key (Cambridge English, từ 2020)',
    subject: 'A2 Key',
    examName: 'A2 KEY PRACTICE TEST',
    minutes: 90,
    totalPoints: 85,
    kind: 'OTHER',
    blocks: [
      {
        section: 'READING AND WRITING – Part 1',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
        options: 3,
        prompt: '[Biển báo / tin nhắn ngắn]',
      },
      {
        section: 'READING AND WRITING – Part 2',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán 3 đoạn văn A, B, C]',
        type: 'SINGLE_CHOICE',
        count: 7,
        points: 1,
        options: 3,
        letters: true,
      },
      {
        section: 'READING AND WRITING – Part 3',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán bài đọc]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 3,
      },
      {
        section: 'READING AND WRITING – Part 4',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán đoạn văn có chỗ trống ({from})–({to})]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
        options: 3,
      },
      {
        section: 'READING AND WRITING – Part 5',
        intro: 'Questions {from}–{to}\nFor each question, write the correct answer. Write ONE word for each gap.\n\n[Dán đoạn văn có chỗ trống]',
        type: 'SHORT_ANSWER',
        count: 6,
        points: 1,
      },
      {
        section: 'READING AND WRITING – Part 6',
        type: 'ESSAY',
        count: 1,
        points: 15,
        prompt: '[Tình huống] Write an email to [người nhận]. In your email:\n• [ý 1]\n• [ý 2]\n• [ý 3]\nWrite 25 words or more.',
      },
      {
        section: 'READING AND WRITING – Part 7',
        type: 'ESSAY',
        count: 1,
        points: 15,
        prompt: 'Look at the three pictures. Write the story shown in the pictures.\nWrite 35 words or more.\n\n[Chèn 3 tranh]',
      },
      {
        section: 'LISTENING – Part 1',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct picture.',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 3,
        letters: true,
        prompt: '[Câu hỏi + chèn 3 tranh A, B, C]',
      },
      {
        section: 'LISTENING – Part 2',
        intro: 'Questions {from}–{to}\nFor each question, write the correct answer in the gap. Write one word or a number or a date or a time.\n\n[Tiêu đề phiếu ghi chú]',
        type: 'SHORT_ANSWER',
        count: 5,
        points: 1,
      },
      { section: 'LISTENING – Part 3', intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.', type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      { section: 'LISTENING – Part 4', intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.', type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      {
        section: 'LISTENING – Part 5',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán danh sách A–H]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 8,
        letters: true,
      },
    ],
    layout: { ...INTL_LAYOUT },
    scoreNote: 'Điểm thô: Reading 30, Writing 30 (Part 6: 15, Part 7: 15), Listening 25. Cambridge quy đổi sang thang 100–150 theo bảng riêng; điểm ở đây là tỉ lệ để luyện tập.',
    tint: 'leaf',
  },
  {
    key: 'cam-b1',
    category: 'EN',
    name: 'Cambridge B1 Preliminary (PET)',
    badge: 'Cambridge',
    desc: 'Reading 6 parts – 32 câu (45 phút), Writing 2 parts (45 phút), Listening 4 parts – 25 câu (30 phút).',
    basis: 'Định dạng B1 Preliminary (Cambridge English, từ 2020)',
    subject: 'B1 Preliminary',
    examName: 'B1 PRELIMINARY PRACTICE TEST',
    minutes: 120,
    totalPoints: 97,
    kind: 'OTHER',
    blocks: [
      {
        section: 'READING – Part 1',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 3,
        prompt: '[Tin nhắn / thông báo ngắn]',
      },
      {
        section: 'READING – Part 2',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán 8 đoạn mô tả A–H]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 8,
        letters: true,
        prompt: '[Mô tả nhu cầu của người]',
      },
      { section: 'READING – Part 3', intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán bài đọc]', type: 'SINGLE_CHOICE', count: 5, points: 1 },
      {
        section: 'READING – Part 4',
        intro:
          'Questions {from}–{to}\nFive sentences have been removed from the text below. For each question, choose the correct answer. There are three extra sentences which you do not need to use.\n\n[Dán bài đọc có chỗ trống và 8 câu A–H]',
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 8,
        letters: true,
      },
      {
        section: 'READING – Part 5',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.\n\n[Dán đoạn văn có chỗ trống]',
        type: 'SINGLE_CHOICE',
        count: 6,
        points: 1,
      },
      {
        section: 'READING – Part 6',
        intro: 'Questions {from}–{to}\nFor each question, write the correct answer. Write ONE word for each gap.\n\n[Dán đoạn văn có chỗ trống]',
        type: 'SHORT_ANSWER',
        count: 6,
        points: 1,
      },
      {
        section: 'WRITING – Part 1',
        type: 'ESSAY',
        count: 1,
        points: 20,
        prompt:
          'Read this email from [người gửi] and the notes you have made.\n\n[Email + ghi chú]\n\nWrite your email to [người nhận] using all the notes. Write about 100 words.',
      },
      {
        section: 'WRITING – Part 2',
        type: 'ESSAY',
        count: 1,
        points: 20,
        prompt: 'Choose ONE of these questions. Write about 100 words.\n• Article: [đề bài viết bài báo]\n• Story: [câu mở đầu câu chuyện …]',
      },
      {
        section: 'LISTENING – Part 1',
        intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.',
        type: 'SINGLE_CHOICE',
        count: 7,
        points: 1,
        options: 3,
        letters: true,
        prompt: '[Câu hỏi + chèn 3 tranh A, B, C]',
      },
      { section: 'LISTENING – Part 2', intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.', type: 'SINGLE_CHOICE', count: 6, points: 1, options: 3 },
      {
        section: 'LISTENING – Part 3',
        intro: 'Questions {from}–{to}\nFor each question, write the correct answer in the gap. Write one or two words or a number or a date or a time.',
        type: 'SHORT_ANSWER',
        count: 6,
        points: 1,
      },
      { section: 'LISTENING – Part 4', intro: 'Questions {from}–{to}\nFor each question, choose the correct answer.', type: 'SINGLE_CHOICE', count: 6, points: 1, options: 3 },
    ],
    layout: { ...INTL_LAYOUT },
    scoreNote: 'Điểm thô: Reading 32, Writing 40 (2 bài × 20), Listening 25. Cambridge quy đổi sang thang 120–170 theo bảng riêng; điểm ở đây là tỉ lệ để luyện tập.',
    tint: 'leaf',
  },
);

// ───────────────────────── HSK 1–6 (HSK 2.0) ─────────────────────────

const L = '一、听力（Nghe hiểu）';
const R = '二、阅读（Đọc hiểu）';
const W = '三、书写（Viết）';
const YESNO = ['√', '×'];
const part = (n: number, task: string) => `第${['一', '二', '三', '四'][n - 1]}部分\n第{from}–{to}题：${task}`;

function hsk(level: number, minutes: number, blocks: ExamBlock[], desc: string): ExamTemplate {
  const hasW = blocks.some((b) => b.section === W);
  const total = hasW ? 300 : 200;
  return {
    key: `hsk${level}`,
    category: 'ZH',
    name: `HSK ${level}`,
    badge: 'HSK',
    desc,
    basis: 'Định dạng đề thi HSK (汉语水平考试) cấp 1–6, Trung tâm Khảo thí Hán ngữ',
    subject: `Tiếng Trung – HSK ${level}`,
    examName: `汉语水平考试 HSK（${['一', '二', '三', '四', '五', '六'][level - 1]}级）`,
    minutes,
    totalPoints: total,
    kind: 'OTHER',
    blocks,
    sectionTotals: hasW ? { [L]: 100, [R]: 100, [W]: 100 } : { [L]: 100, [R]: 100 },
    layout: { ...INTL_LAYOUT, endText: '— 结束 / HẾT —', note: '注意：请把答案写在答题卡上。', sheetStyle: 'hsk' },
    scoreNote: `Mỗi phần 100 điểm (chia đều cho các câu), tổng ${total}. Đạt: ${hasW ? '≥ 180/300' : '≥ 120/200'}.`,
    tint: 'coral',
  };
}

// Phiếu bài tập HSK theo bài: 5 dạng (tên phần không ghi số câu — khi in tự thêm "(10 CÂU)")
const WS1 = 'DẠNG 1: ĐIỀN TỪ THÍCH HỢP VÀO CHỖ TRỐNG';
const WS2 = 'DẠNG 2: SẮP XẾP CÁC TỪ THÀNH CÂU HOÀN CHỈNH';
const WS3 = 'DẠNG 3: CHỌN ĐÁP ÁN ĐÚNG';
const WS4 = 'DẠNG 4: DỊCH CÁC CÂU SAU SANG TIẾNG TRUNG';
const WS5 = 'DẠNG 5: TÌM VÀ SỬA LỖI SAI TRONG CÁC CÂU SAU';

/** Nội dung "Phiếu bài tập HSK 2.0 – Bài 1" (định dạng nhập đề), để điền sẵn khi tạo phiếu. */
const HSK_WS_SAMPLE = `[Phần] ${WS1}
[Đoạn dẫn] Từ vựng cho sẵn: [ 请, 让, 叫, 接, 介绍, 帮忙, 懂, 吧, 不好意思 ]
Câu 1. 明天下午谁去机场 _________ 你？
Đáp án: 接
Câu 2. 我来给你 _________ 一下，这是我的好朋友，小明。
Đáp án: 介绍
Câu 3. 经理 _________ 我去给他买一杯咖啡。
Đáp án: 让 | 叫
Câu 4. 你是新来的汉语老师 _________？
Đáp án: 吧
Câu 5. 这次太感谢你 _________ 了！
Đáp án: 帮忙
Câu 6. 周末我 _________ 大家去吃北京烤鸭。
Đáp án: 请
Câu 7. 我的听力不太好，听不 _________ 他在说什么。
Đáp án: 懂
Câu 8. 真 _________，我今天出门忘了带钱。
Đáp án: 不好意思
Câu 9. 妈妈 _________ 弟弟快点去洗脸。
Đáp án: 叫 | 让
Câu 10. 昨天他 _________ 我看了一场很有意思的电影。
Đáp án: 请

[Phần] ${WS2}
Câu 1. 我们 / 吃 / 请 / 她 / 北京烤鸭 / 了 / 。
Đáp án: 我们请她吃了北京烤鸭。
Câu 2. 老师 / 回答 / 叫 / 我 / 问题 / 。
Đáp án: 老师叫我回答问题。
Câu 3. 没 / 他 / 我 / 帮忙 / 请 / 。
Đáp án: 他没请我帮忙。
Câu 4. 很多 / 介绍 / 给 / 朋友 / 我 / 了 / 东西 / 。
Đáp án: 朋友给我介绍了很多东西。
Câu 5. 接 / 昨天 / 机场 / 去 / 谁 / 你 / 了 / ？
Đáp án: 昨天谁去机场接你了？
Câu 6. 懂 / 老师 / 我 / 不太 / 的话 / 。
Đáp án: 我不太懂老师的话。
Câu 7. 是 / 哥哥 / 帮 / 我 / 的 / 忙 / 昨天 / 。
Đáp án: 昨天是哥哥帮我的忙。
Câu 8. 吧 / 你 / 已经 / 知道 / 了 / 这件事 / 。
Đáp án: 你已经知道这件事了吧。
Câu 9. 给 / 介绍 / 我 / 一下 / 请 / 你的 / 新工作 / 。
Đáp án: 请给我介绍一下你的新工作。
Câu 10. 叫 / 爸爸 / 回家 / 马上 / 我 / 。
Đáp án: 爸爸叫我马上回家。

[Phần] ${WS3}
Câu 1. 你是在北京大学学习的 ___？
A. 吗
B. 吧
C. 呢
D. 啊
Đáp án: B
Câu 2. 谢谢你帮 ___。
A. 忙我
B. 我的忙
C. 忙
D. Cả B và C đều đúng
Đáp án: D
Giải thích: B và C đều đúng — 帮忙 là động từ ly hợp: 帮我的忙 / 帮忙.
Câu 3. 老板 ______ 他马上来办公室，有急事。
A. 请
B. 接
C. 叫
D. 懂
Đáp án: C
Câu 4. 下午我去火车站 ______ 朋友。
A. 接
B. 请
C. 让
D. 给
Đáp án: A
Câu 5. 昨天小王 ______ 我们吃了一顿大餐。
A. 叫
B. 让
C. 请
D. 给
Đáp án: C
Câu 6. 这家好吃的餐厅是小明 ______ 我的。
A. 介绍给
B. 给介绍
C. 请给
D. 帮忙
Đáp án: A
Câu 7. 真 ___，让你在外面等了这么久。
A. 不好意思
B. 没关系
C. 不客气
D. 谢谢
Đáp án: A
Câu 8. 他的语速太快了，我听不 ______ 他的意思。
A. 懂
B. 知道
C. 认识
D. 明白
Đáp án: A
Câu 9. 昨天 ______ 妈妈来接我的，不是爸爸。
A. 是
B. 有
C. 在
D. 把
Đáp án: A
Câu 10. 谁给你 ______ 的这份工作？
A. 介绍
B. 帮忙
C. 请
D. 接
Đáp án: A

[Phần] ${WS4}
Câu 1. [Tự luận] Cô ấy đã mời chúng tôi ăn vịt quay Bắc Kinh.
Hướng dẫn chấm: 她请我们吃了北京烤鸭。
Câu 2. [Tự luận] Mẹ bảo tôi đi siêu thị mua một ít đồ.
Hướng dẫn chấm: 妈妈叫我去超市买一些东西。
Câu 3. [Tự luận] Ngày mai ai ra sân bay đón bạn?
Hướng dẫn chấm: 明天谁去机场接你？
Câu 4. [Tự luận] Tiếng Trung của tôi không tốt lắm, thỉnh thoảng không hiểu lời anh ấy.
Hướng dẫn chấm: 我的中文不太好，有时不太懂他的话。
Câu 5. [Tự luận] Chuyến đi này cảm ơn bạn đã giúp đỡ!
Hướng dẫn chấm: 这次旅行，谢谢你帮忙！
Câu 6. [Tự luận] Bạn là sinh viên mới đến đúng không?
Hướng dẫn chấm: 你是新来的学生吧？
Câu 7. [Tự luận] Để tôi giới thiệu cho bạn một chút nhé.
Hướng dẫn chấm: 我来给你介绍一下吧。
Câu 8. [Tự luận] Thật ngại quá, hôm nay tôi đến muộn.
Hướng dẫn chấm: 真不好意思，今天我迟到了。
Câu 9. [Tự luận] Chị gái tôi bảo tôi dọn dẹp phòng.
Hướng dẫn chấm: 姐姐叫我打扫房间。
Câu 10. [Tự luận] Cuối tuần trước, giám đốc đã mời chúng tôi uống cà phê.
Hướng dẫn chấm: 上个周末，经理请我们喝了咖啡。

[Phần] ${WS5}
Câu 1. [Tự luận] 谢谢你帮忙我。
Hướng dẫn chấm: 谢谢你帮忙 / 谢谢你帮我的忙（帮忙 là động từ ly hợp）。
Câu 2. [Tự luận] 我介绍你给一下我的朋友。
Hướng dẫn chấm: 我给你介绍一下我的朋友（Cấu trúc 给 + ai đó + 介绍）。
Câu 3. [Tự luận] 明天我去机场接人你。
Hướng dẫn chấm: 明天我去机场接你（Thừa chữ 人）。
Câu 4. [Tự luận] 妈妈请我洗碗，我不去。
Hướng dẫn chấm: 妈妈叫/让我洗碗（Người trên sai bảo dùng 叫/让）。
Câu 5. [Tự luận] 昨天是她来接我。
Hướng dẫn chấm: 昨天是她来接我的（Cấu trúc nhấn mạnh 是…的）。
Câu 6. [Tự luận] 他说得太快了，我不懂听。
Hướng dẫn chấm: 我听不懂（Nghe không hiểu dùng 听不懂）。
Câu 7. [Tự luận] 昨天我吃北京烤鸭，很好吃。
Hướng dẫn chấm: 昨天我吃了北京烤鸭（Thiếu 了 chỉ hành động đã xảy ra）。
Câu 8. [Tự luận] 经理叫我明天来早一点儿吧。
Hướng dẫn chấm: 经理叫我明天来早一点儿（Câu truyền đạt mệnh lệnh không dùng 吧 phỏng đoán）。
Câu 9. [Tự luận] 他给我们介绍了有很多东西。
Hướng dẫn chấm: 他给我们介绍了很多东西（Thừa chữ 有）。
Câu 10. [Tự luận] 真不好意思，我是迟到了。
Hướng dẫn chấm: 真不好意思，我迟到了（Thừa chữ 是）。`;

const ZH: ExamTemplate[] = [
  hsk(
    1,
    40,
    [
      {
        section: L,
        intro: part(1, '听录音，判断对错。(Nghe và chọn √ nếu khớp với tranh, × nếu không)'),
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        fixedOptions: YESNO,
        prompt: '[Chèn tranh]',
      },
      { section: L, intro: part(2, '听录音，选择对应的图片。'), type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3, letters: true, prompt: '[Chèn 3 tranh A, B, C]' },
      {
        section: L,
        intro: `${part(3, '听对话，选择与对话内容一致的图片。')}\n\n[Chèn 6 tranh A–F]`,
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        options: 6,
        letters: true,
        prompt: '(Nghe đoạn hội thoại)',
      },
      { section: L, intro: part(4, '听句子，回答问题。'), type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      { section: R, intro: part(1, '看图片，判断词语与图片是否一致。'), type: 'SINGLE_CHOICE', count: 5, points: 1, fixedOptions: YESNO, prompt: '[Chèn tranh + từ]' },
      { section: R, intro: `${part(2, '看句子，选择对应的图片。')}\n\n[Chèn 6 tranh A–F]`, type: 'SINGLE_CHOICE', count: 5, points: 1, options: 6, letters: true },
      { section: R, intro: `${part(3, '为问句选择合适的回答。')}\n\n[Dán 6 câu trả lời A–F]`, type: 'SINGLE_CHOICE', count: 5, points: 1, options: 6, letters: true },
      { section: R, intro: `${part(4, '选词填空。')}\n\n[Dán 6 từ A–F]`, type: 'SINGLE_CHOICE', count: 5, points: 1, options: 6, letters: true, prompt: '[Câu có chỗ trống（ ）]' },
    ],
    '40 câu: Nghe 20 câu (4 phần), Đọc 20 câu (4 phần). Khoảng 40 phút.',
  ),
  hsk(
    2,
    55,
    [
      { section: L, intro: part(1, '听录音，判断对错。'), type: 'SINGLE_CHOICE', count: 10, points: 1, fixedOptions: YESNO, prompt: '[Chèn tranh]' },
      {
        section: L,
        intro: `${part(2, '听对话，选择与对话内容一致的图片。')}\n\n[Chèn 6 tranh A–F]`,
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 1,
        options: 6,
        letters: true,
        prompt: '(Nghe đoạn hội thoại)',
      },
      { section: L, intro: part(3, '听对话，回答问题。'), type: 'SINGLE_CHOICE', count: 10, points: 1, options: 3 },
      { section: L, intro: part(4, '听对话，回答问题。'), type: 'SINGLE_CHOICE', count: 5, points: 1, options: 3 },
      { section: R, intro: `${part(1, '看句子，选择对应的图片。')}\n\n[Chèn 6 tranh A–F]`, type: 'SINGLE_CHOICE', count: 5, points: 1, options: 6, letters: true },
      { section: R, intro: `${part(2, '选词填空。')}\n\n[Dán 6 từ A–F]`, type: 'SINGLE_CHOICE', count: 5, points: 1, options: 6, letters: true, prompt: '[Câu có chỗ trống（ ）]' },
      {
        section: R,
        intro: part(3, '先读句子，再判断★句的内容是否正确。'),
        type: 'SINGLE_CHOICE',
        count: 5,
        points: 1,
        fixedOptions: YESNO,
        prompt: '[Đoạn văn]\n★ [Câu nhận định]',
      },
      { section: R, intro: `${part(4, '为句子选择对应的回答。')}\n\n[Dán 2 bộ câu A–E]`, type: 'SINGLE_CHOICE', count: 10, points: 1, options: 5, letters: true },
    ],
    '60 câu: Nghe 35 câu, Đọc 25 câu. Khoảng 55 phút.',
  ),
  hsk(
    3,
    90,
    [
      {
        section: L,
        intro: `${part(1, '听对话，选择与对话内容一致的图片。')}\n\n[Chèn 2 bộ tranh A–F]`,
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 1,
        options: 6,
        letters: true,
        prompt: '(Nghe đoạn hội thoại)',
      },
      { section: L, intro: part(2, '听句子，判断★句的内容是否正确。'), type: 'SINGLE_CHOICE', count: 10, points: 1, fixedOptions: YESNO, prompt: '★ [Câu nhận định]' },
      { section: L, intro: part(3, '听对话，回答问题。'), type: 'SINGLE_CHOICE', count: 10, points: 1, options: 3 },
      { section: L, intro: part(4, '听对话，回答问题。'), type: 'SINGLE_CHOICE', count: 10, points: 1, options: 3 },
      { section: R, intro: `${part(1, '为句子选择对应的句子。')}\n\n[Dán 2 bộ câu A–F]`, type: 'SINGLE_CHOICE', count: 10, points: 1, options: 6, letters: true },
      {
        section: R,
        intro: `${part(2, '选词填空。')}\n\n[Dán 2 bộ từ A–F]`,
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 1,
        options: 6,
        letters: true,
        prompt: '[Câu có chỗ trống（ ）]',
      },
      { section: R, intro: part(3, '阅读短文，回答问题。'), type: 'SINGLE_CHOICE', count: 10, points: 1, options: 3, prompt: '[Đoạn văn ngắn]\n★ [Câu hỏi]' },
      { section: W, intro: part(1, '完成句子。(Sắp xếp các từ thành câu hoàn chỉnh)'), type: 'SHORT_ANSWER', count: 5, points: 1, prompt: '[Các từ cần sắp xếp]' },
      { section: W, intro: part(2, '看拼音写汉字。(Viết chữ Hán theo phiên âm)'), type: 'SHORT_ANSWER', count: 5, points: 1, prompt: '[Câu có chỗ trống（ ）kèm phiên âm]' },
    ],
    '80 câu: Nghe 40, Đọc 30, Viết 10 (sắp xếp câu, viết chữ Hán). Khoảng 90 phút.',
  ),
  hsk(
    4,
    105,
    [
      { section: L, intro: part(1, '听句子，判断★句的内容是否正确。'), type: 'SINGLE_CHOICE', count: 10, points: 1, fixedOptions: YESNO, prompt: '★ [Câu nhận định]' },
      { section: L, intro: part(2, '听对话，选择正确答案。'), type: 'SINGLE_CHOICE', count: 15, points: 1 },
      { section: L, intro: part(3, '听对话或短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1 },
      {
        section: R,
        intro: `${part(1, '选词填空。')}\n\n[Dán 2 bộ từ A–F]`,
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 1,
        options: 6,
        letters: true,
        prompt: '[Câu có chỗ trống（ ）]',
      },
      { section: R, intro: part(2, '排列顺序。(Ghi thứ tự đúng của 3 câu A, B, C — vd: BAC)'), type: 'SHORT_ANSWER', count: 10, points: 1, prompt: 'A. […]\nB. […]\nC. […]' },
      { section: R, intro: part(3, '阅读短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1, prompt: '[Đoạn văn]\n★ [Câu hỏi]' },
      { section: W, intro: part(1, '完成句子。'), type: 'SHORT_ANSWER', count: 10, points: 1, prompt: '[Các từ cần sắp xếp]' },
      { section: W, intro: part(2, '看图，用词造句。'), type: 'ESSAY', count: 5, points: 1, prompt: '[Chèn tranh] — dùng từ: [từ]' },
    ],
    '100 câu: Nghe 45, Đọc 40, Viết 15 (sắp xếp câu, nhìn tranh đặt câu). Khoảng 105 phút.',
  ),
  hsk(
    5,
    125,
    [
      { section: L, intro: part(1, '听对话，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1 },
      { section: L, intro: part(2, '听对话或短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 25, points: 1 },
      {
        section: R,
        intro: part(1, '选词填空。'),
        type: 'SINGLE_CHOICE',
        count: 15,
        points: 1,
        groups: [4, 4, 3, 4],
        groupIntro: '[Dán đoạn văn {n} có chỗ trống {from}–{to}]',
        prompt: '[Phương án cho chỗ trống]',
      },
      { section: R, intro: part(2, '选出与试题内容一致的一项。'), type: 'SINGLE_CHOICE', count: 10, points: 1, prompt: '[Đoạn văn ngắn]' },
      { section: R, intro: part(3, '阅读短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1, groups: [4, 4, 4, 4, 4], groupIntro: '[Dán bài đọc {n}]' },
      { section: W, intro: part(1, '完成句子。'), type: 'SHORT_ANSWER', count: 8, points: 1, prompt: '[Các từ cần sắp xếp]' },
      { section: W, intro: part(2, '写短文。'), type: 'ESSAY', count: 1, points: 1, prompt: '请结合下列词语（要全部使用，顺序不分先后），写一篇80字左右的短文。\n[5 từ]' },
      { section: W, type: 'ESSAY', count: 1, points: 1, prompt: '请结合这张图片写一篇80字左右的短文。\n[Chèn tranh]' },
    ],
    '100 câu: Nghe 45, Đọc 45, Viết 10 (8 câu sắp xếp + 2 đoạn văn ~80 chữ). Khoảng 125 phút.',
  ),
  hsk(
    6,
    140,
    [
      { section: L, intro: part(1, '听短文，选出与所听内容一致的一项。'), type: 'SINGLE_CHOICE', count: 15, points: 1 },
      { section: L, intro: part(2, '听采访，选择正确答案。'), type: 'SINGLE_CHOICE', count: 15, points: 1, groups: [5, 5, 5], groupIntro: '(Bài phỏng vấn {n})' },
      { section: L, intro: part(3, '听短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1 },
      { section: R, intro: part(1, '请选出有语病的一项。'), type: 'SINGLE_CHOICE', count: 10, points: 1, prompt: '(Chọn câu có lỗi sai)' },
      { section: R, intro: part(2, '选词填空。'), type: 'SINGLE_CHOICE', count: 10, points: 1, prompt: '[Đoạn văn có 3–5 chỗ trống; mỗi phương án là một bộ từ]' },
      {
        section: R,
        intro: part(3, '选句填空。'),
        type: 'SINGLE_CHOICE',
        count: 10,
        points: 1,
        options: 5,
        letters: true,
        groups: [5, 5],
        groupIntro: '[Dán bài đọc {n} có chỗ trống {from}–{to} và 5 câu A–E]',
      },
      { section: R, intro: part(4, '阅读短文，选择正确答案。'), type: 'SINGLE_CHOICE', count: 20, points: 1, groups: [4, 4, 4, 4, 4], groupIntro: '[Dán bài đọc {n}]' },
      {
        section: W,
        intro:
          '缩写：仔细阅读下面这篇文章，时间为10分钟，阅读时不能抄写、记录。10分钟后，监考收回阅读材料，请你将这篇文章缩写成一篇短文，时间为35分钟。标题自拟。只需复述文章内容，不需加入自己的观点。字数为400字左右。',
        type: 'ESSAY',
        count: 1,
        points: 1,
        prompt: '[Bài đọc ~1000 chữ — phát riêng, thu lại sau 10 phút]',
      },
    ],
    '101 câu: Nghe 50, Đọc 50, Viết 1 (tóm tắt bài ~1000 chữ thành ~400 chữ). Khoảng 140 phút.',
  ),
  {
    key: 'hsk-phieu-bt',
    category: 'ZH',
    name: 'Phiếu bài tập HSK theo bài (5 dạng)',
    badge: 'Phiếu BT',
    desc: '50 câu ôn ngữ pháp – từ vựng theo bài: điền từ, sắp xếp câu, chọn đáp án, dịch sang tiếng Trung, tìm và sửa lỗi sai. In phiếu màu, kèm đáp án & giải thích.',
    basis: 'Phiếu bài tập ôn theo bài giáo trình HSK (mẫu "Phiếu bài tập HSK 2.0 – Bài 1")',
    subject: 'Tiếng Trung – HSK 2',
    subjects: ['Tiếng Trung – HSK 1', 'Tiếng Trung – HSK 2', 'Tiếng Trung – HSK 3', 'Tiếng Trung – HSK 4', 'Tiếng Trung – HSK 5', 'Tiếng Trung – HSK 6'],
    examName: 'PHIẾU BÀI TẬP HSK 2.0 - BÀI 1',
    minutes: 45,
    totalPoints: 10,
    kind: 'TX',
    blocks: [
      { section: WS1, intro: 'Từ vựng cho sẵn: [ từ 1, từ 2, từ 3, … ]', type: 'SHORT_ANSWER', count: 10, points: 0.2, prompt: '[Câu tiếng Trung có chỗ trống _________]' },
      { section: WS2, type: 'SHORT_ANSWER', count: 10, points: 0.2, prompt: '[Các từ cách nhau bằng " / "]' },
      { section: WS3, type: 'SINGLE_CHOICE', count: 10, points: 0.2, prompt: '[Câu có chỗ trống ___]' },
      { section: WS4, type: 'ESSAY', count: 10, points: 0.2, prompt: '[Câu tiếng Việt]', guide: '[Câu dịch mẫu]' },
      { section: WS5, type: 'ESSAY', count: 10, points: 0.2, prompt: '[Câu tiếng Trung có lỗi sai]', guide: '[Câu đúng (giải thích lỗi)]' },
    ],
    layout: {
      paperStyle: 'worksheet',
      subtitle: 'ÔN TẬP NGỮ PHÁP & TỪ VỰNG CHUYÊN SÂU',
      note: 'Lời nhắc nhỏ: Nắm vững cấu trúc trọng tâm của bài và luyện tập thành thạo! (加油!)',
      restartNumbering: true,
      numberLabel: '',
      showPoints: false,
      showCode: false,
      versions: 1,
      infoName: true,
      infoClass: true,
      infoSbd: false,
      infoRoom: false,
      showProctors: false,
      scoreStyle: 'none',
      answerSheet: 'none',
      essayStyle: 'lines',
      essayLines: 1,
      shortLines: 1,
      answerLinesShort: true,
      includeKey: true,
      showSignatures: false,
      endText: '',
    },
    scoreNote: 'Mỗi câu 0,2 điểm (thang 10). Dạng 4, 5 là câu viết: giáo viên chấm theo câu mẫu trong đáp án.',
    tint: 'rose',
    sample: { name: 'Bài 1 HSK 2 — 让/叫, 请, 是…的 (50 câu, đủ đáp án & giải thích)', text: HSK_WS_SAMPLE },
  },
];

// ───────────────────────── Ngôn ngữ khác, tự thiết kế ─────────────────────────

const OTHER: ExamTemplate[] = [
  {
    key: 'topik1',
    category: 'OTHER',
    name: 'TOPIK I (tiếng Hàn sơ cấp)',
    badge: 'TOPIK',
    desc: 'Nghe 30 câu (40 phút), Đọc 40 câu (60 phút), trắc nghiệm 4 phương án. Thang 200.',
    basis: 'Định dạng TOPIK I (한국어능력시험, NIIED)',
    subject: 'Tiếng Hàn – TOPIK I',
    examName: '한국어능력시험 TOPIK Ⅰ',
    minutes: 100,
    totalPoints: 200,
    kind: 'OTHER',
    blocks: [
      { section: 'Ⅰ. 듣기 (Nghe hiểu)', intro: '[{from}~{to}] 다음을 듣고 알맞은 것을 고르십시오.', type: 'SINGLE_CHOICE', count: 30, points: 1 },
      { section: 'Ⅱ. 읽기 (Đọc hiểu)', intro: '[{from}~{to}] 다음을 읽고 알맞은 것을 고르십시오.', type: 'SINGLE_CHOICE', count: 40, points: 1 },
    ],
    sectionTotals: { 'Ⅰ. 듣기 (Nghe hiểu)': 100, 'Ⅱ. 읽기 (Đọc hiểu)': 100 },
    layout: { ...INTL_LAYOUT, endText: '— 끝 / HẾT —' },
    scoreNote: 'Mỗi phần 100 điểm. Cấp 1: từ 80 điểm, cấp 2: từ 140 điểm (tổng 200).',
    tint: 'teal',
  },
  {
    key: 'custom',
    category: 'OTHER',
    name: 'Đề tự thiết kế',
    badge: 'Tự chọn',
    desc: 'Bắt đầu từ một phần trống: tự đặt tên phần, dạng câu, số câu, điểm — lưu thành đề như mọi mẫu khác.',
    basis: 'Thầy cô tự dựng cấu trúc',
    subject: 'Tin học',
    subjects: SUBJECTS_THCS,
    examName: 'ĐỀ KIỂM TRA',
    minutes: 45,
    totalPoints: 10,
    kind: 'TX',
    blocks: [
      { section: 'PHẦN I. TRẮC NGHIỆM', type: 'SINGLE_CHOICE', count: 20, points: 0.25 },
      { section: 'PHẦN II. TỰ LUẬN', type: 'ESSAY', count: 2, points: 2.5 },
    ],
    tint: 'sun',
  },
];

export const EXAM_TEMPLATES: ExamTemplate[] = [...THPT, ...DINHKY, ...EN, ...ZH, ...OTHER];

export function findExamTemplate(key: string | null | undefined): ExamTemplate | undefined {
  return key ? EXAM_TEMPLATES.find((t) => t.key === key) : undefined;
}

// ───────────────────────── Sinh đề khung ─────────────────────────

/** Số câu của khối (theo nhóm nếu có). */
export function blockCount(b: ExamBlock): number {
  return b.groups?.length ? b.groups.reduce((t, n) => t + n, 0) : b.count;
}

/** Điểm câu thứ i của khối. */
function pointAt(b: ExamBlock, i: number): number {
  if (Array.isArray(b.points)) return b.points[Math.min(i, b.points.length - 1)] ?? 1;
  return b.points;
}

/** Tóm tắt các phần của đề: tên phần, số câu, tổng điểm (trước khi quy đổi thang). */
export function examBlueprint(blocks: ExamBlock[], sectionTotals?: Record<string, number>) {
  const out: { section: string; count: number; points: number }[] = [];
  for (const b of blocks) {
    const n = blockCount(b);
    const pts = Array.from({ length: n }, (_, i) => pointAt(b, i)).reduce((t, x) => t + x, 0);
    const last = out[out.length - 1];
    if (last && last.section === b.section) {
      last.count += n;
      last.points += pts;
    } else out.push({ section: b.section, count: n, points: pts });
  }
  for (const s of out) {
    if (sectionTotals?.[s.section] !== undefined) s.points = sectionTotals[s.section];
    s.points = Math.round(s.points * 100) / 100;
  }
  return out;
}

const fill = (text: string, v: Record<string, number>) => text.replace(/\{(from|to|sfrom|sto|n)\}/g, (_, k: string) => String(v[k] ?? ''));

let seq = 0;
const newQid = () => `t${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const PH = {
  prompt: '[Soạn nội dung câu hỏi]',
  option: (k: number) => `[Phương án ${String.fromCharCode(65 + k)}]`,
  statement: (k: number) => `[Ý ${String.fromCharCode(97 + k)}]`,
  short: '[đáp án]',
  essay: '[Soạn đề bài tự luận]',
};

/** Một câu khung theo khối. */
function draftQuestion(b: ExamBlock, i: number, section: string, intro: string | undefined): AssessmentQuestion {
  const base = { id: newQid(), prompt: b.prompt ?? PH.prompt, points: pointAt(b, i), draft: true as const, ...(section ? { section } : {}), ...(intro ? { intro } : {}) };
  switch (b.type) {
    case 'SINGLE_CHOICE':
    case 'MULTIPLE_CHOICE': {
      const n = b.fixedOptions?.length ?? Math.min(8, Math.max(2, b.options ?? 4));
      const options = b.fixedOptions ? [...b.fixedOptions] : Array.from({ length: n }, (_, k) => (b.letters ? String.fromCharCode(65 + k) : PH.option(k)));
      return b.type === 'SINGLE_CHOICE' ? { ...base, type: 'SINGLE_CHOICE', options, answer: 0 } : { ...base, type: 'MULTIPLE_CHOICE', options, answers: [0] };
    }
    case 'TRUE_FALSE':
      return { ...base, type: 'TRUE_FALSE', statements: Array.from({ length: Math.min(8, Math.max(1, b.statements ?? 4)) }, (_, k) => ({ text: PH.statement(k), answer: true })) };
    case 'FILL_BLANK':
      return { ...base, type: 'FILL_BLANK', prompt: b.prompt ?? 'Điền vào chỗ trống:', text: 'Đoạn văn có chỗ trống [đáp án].' };
    case 'SHORT_ANSWER':
      return { ...base, type: 'SHORT_ANSWER', accepted: [PH.short] };
    case 'ESSAY':
      return { ...base, type: 'ESSAY', prompt: b.prompt ?? PH.essay, guide: b.guide ?? '' };
  }
}

/**
 * Sinh đề khung từ các khối: mỗi câu mang tên phần, đoạn dẫn (đã thay số câu), điểm theo mẫu
 * và cờ draft. `restart`/`start` phải khớp cách đánh số khi in để "từ câu … đến câu …" đúng.
 */
export function buildExamQuestions(blocks: ExamBlock[], opts: { restart?: boolean; start?: number; sectionTotals?: Record<string, number> } = {}): AssessmentQuestion[] {
  const start = opts.start ?? 1;
  // Lượt 1: số câu đầu/cuối của từng khối và từng phần
  const ranges: { from: number; to: number }[] = [];
  // Phần = dãy khối liền nhau cùng tên (giống cách in chia phần)
  const sectionRanges: { from: number; to: number }[] = [];
  let no = start - 1;
  let prevSection: string | null = null;
  blocks.forEach((b) => {
    const isNew = b.section !== prevSection;
    if (opts.restart && isNew) no = start - 1;
    const from = no + 1;
    no += blockCount(b);
    ranges.push({ from, to: no });
    if (isNew) sectionRanges.push({ from, to: no });
    else sectionRanges[sectionRanges.length - 1].to = no;
    prevSection = b.section;
  });
  // Lượt 2: sinh câu
  const out: AssessmentQuestion[] = [];
  let si = -1;
  prevSection = null;
  blocks.forEach((b, bi) => {
    if (b.section !== prevSection) si += 1;
    prevSection = b.section;
    const r = ranges[bi];
    const sr = sectionRanges[si] ?? r;
    const vars = { from: r.from, to: r.to, sfrom: sr.from, sto: sr.to, n: 1 };
    const sizes = b.groups?.length ? b.groups : [b.count];
    let k = 0;
    sizes.forEach((size, gi) => {
      const g = { ...vars, from: r.from + k, to: r.from + k + size - 1, n: gi + 1 };
      for (let i = 0; i < size; i++) {
        const parts: string[] = [];
        if (k === 0 && b.intro) parts.push(fill(b.intro, vars));
        if (i === 0 && b.groups?.length && b.groupIntro) parts.push(fill(b.groupIntro, g));
        out.push(draftQuestion(b, k, b.section, parts.join('\n\n') || undefined));
        k += 1;
      }
    });
  });
  // Điểm theo tổng của phần (HSK, TOPIK, VSTEP): chia đều, bước 0,01, tổng đúng bằng số đã định
  if (opts.sectionTotals) {
    for (const [name, total] of Object.entries(opts.sectionTotals)) {
      const qs = out.filter((q) => q.section === name);
      if (!qs.length) continue;
      splitPoints(
        qs.map(() => 1),
        total,
        0.01,
      ).forEach((p, i) => (qs[i].points = p));
    }
  }
  return out;
}
