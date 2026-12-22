import type { AnswerSheet, AssessmentKind, AssessmentQuestion, AssignmentMode, PaperLayout, PracticeStep, PublicQuestion, QuestionGrade, RubricCriterion } from '@teacheros/shared';

export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
export type ResultVisibility = 'HIDDEN' | 'SCORE_ONLY' | 'FULL_AFTER_DUE' | 'FULL_IMMEDIATE';
export type SubmissionState = 'NONE' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'RETURNED';

export interface AssignmentListItem {
  id: string;
  title: string;
  mode: AssignmentMode;
  assessmentKind: AssessmentKind | null;
  status: AssignmentStatus;
  totalPoints: number;
  questionCount: number;
  timeLimitMinutes: number | null;
  classes: { id: string; name: string; dueAt: string | null }[];
  submitted: number;
  returned: boolean;
  /** Mẫu đề đã dùng ở "Tạo đề", null = tự soạn */
  examTemplate: string | null;
  /** Số câu khung chưa soạn */
  draftCount: number;
  updatedAt: string;
}

export interface AssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  mode: AssignmentMode;
  assessmentKind: AssessmentKind | null;
  status: AssignmentStatus;
  totalPoints: number;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  resultVisibility: ResultVisibility;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  questions: AssessmentQuestion[];
  paperLayout: PaperLayout;
  paperLayoutSaved: boolean;
  layoutDefaults: PaperLayout;
  submissions: number;
  /** studentIds rỗng = giao cả lớp; có phần tử = chỉ giao các em đó */
  classes: { id: string; name: string; gradeLevel: number; openAt: string | null; dueAt: string | null; allowLate: boolean; studentIds?: string[] }[];
  createdAt: string;
  updatedAt: string;
  regraded?: number;
}

export interface SheetRow {
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  submissionId: string | null;
  attempts: number;
  inProgress: boolean;
  status: SubmissionState;
  submittedAt: string | null;
  isLate: boolean;
  score: number | null;
  autoScore: number | null;
  pendingManual: number;
  absent: boolean;
  comment: string | null;
  published: boolean;
}

export interface AssignmentSheet {
  assignment: { id: string; title: string; mode: AssignmentMode; totalPoints: number };
  class: { id: string; name: string; dueAt: string | null; openAt: string | null; allowLate: boolean };
  rows: SheetRow[];
  summary: {
    total: number;
    submitted: number;
    scored: number;
    pendingManual: number;
    published: number;
    average: number | null;
    highest: number | null;
    lowest: number | null;
    bands: { weak: number; average: number; good: number; excellent: number };
  };
  questionStats: { id: string; index: number; type: AssessmentQuestion['type']; prompt: string; seen: number; rate: number | null }[];
}

export interface SubmissionDetail {
  id: string;
  attemptNo: number;
  status: SubmissionState;
  startedAt: string;
  submittedAt: string | null;
  isLate: boolean;
  student: { studentCode: string; fullName: string };
  totalPoints: number;
  questions: AssessmentQuestion[];
  answers: AnswerSheet;
  items: Record<string, QuestionGrade & { manual?: number | null }>;
  score: number | null;
  autoScore: number | null;
  pending: number;
  comment: string | null;
  published: boolean;
  attempts: { id: string; attemptNo: number; autoScore: number | null; submittedAt: string | null }[];
}

export interface GradebookColumn {
  id: string;
  assignmentClassId: string;
  title: string;
  mode: AssignmentMode | 'PRACTICE';
  practiceId: string | null;
  kind: AssessmentKind;
  totalPoints: number;
  dueAt: string | null;
  date?: string;
  termId?: string | null;
}

export interface TermAverage {
  value: number | null;
  complete: boolean;
}

export interface Gradebook {
  class: { id: string; name: string };
  /** Thiếu khi máy chủ còn bản cũ → hiện một bảng gộp như trước */
  terms?: { id: string; name: string; current: boolean }[];
  columns: GradebookColumn[];
  rows: {
    studentId: string;
    studentNumber: number | null;
    studentCode: string;
    fullName: string;
    /** assigned = false: bài giao riêng một số em, không giao cho em này */
    scores: { score: number | null; score10: number | null; absent: boolean; published: boolean; assigned?: boolean }[];
    average: TermAverage;
    terms?: Record<string, TermAverage>;
    year?: number | null;
  }[];
  columnAverages: (number | null)[];
}

// ───────── Học sinh ─────────

export interface StudentAssignmentItem {
  id: string;
  title: string;
  description: string | null;
  assessmentKind: AssessmentKind | null;
  className: string;
  questionCount: number;
  timeLimitMinutes: number | null;
  totalPoints: number;
  openAt: string | null;
  dueAt: string | null;
  notOpenYet: boolean;
  overdue: boolean;
  closed: boolean;
  maxAttempts: number;
  attempts: number;
  inProgress: boolean;
  score: number | null;
  scoreFinal: boolean;
  returned: boolean;
}

export interface StudentAssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  className: string;
  assessmentKind: AssessmentKind | null;
  totalPoints: number;
  questionCount: number;
  timeLimitMinutes: number | null;
  maxAttempts: number;
  openAt: string | null;
  dueAt: string | null;
  allowLate: boolean;
  notOpenYet: boolean;
  closed: boolean;
  resultVisibility: ResultVisibility;
  /** Máy chủ bản cũ chưa trả về trường này */
  options?: import('@/features/assignments/extras-api').AssignmentOptions;
  attempts: {
    id: string;
    attemptNo: number;
    submittedAt: string | null;
    isLate: boolean;
    score: number | null;
    provisional: number | null;
    pendingManual: number;
    published: boolean;
    comment: string | null;
  }[];
  current: { submissionId: string; startedAt: string; deadline: string | null; questions: PublicQuestion[]; answers: AnswerSheet } | null;
  review: {
    attemptNo: number;
    questions: (AssessmentQuestion & { key: string })[];
    answers: AnswerSheet;
    items: Record<string, QuestionGrade & { manual?: number | null }>;
  } | null;
  serverTime: string;
}

export interface StudentGradeItem {
  assignmentId: string;
  title: string;
  mode: AssignmentMode | 'PRACTICE';
  practiceId: string | null;
  kind: AssessmentKind;
  className: string;
  classId: string;
  teacher: string;
  totalPoints: number;
  score: number | null;
  absent: boolean;
  final: boolean;
  waiting: boolean;
  comment: string | null;
  returnedAt: string | null;
  submittedAt: string | null;
}

// ───────── Phòng thực hành ─────────

export interface PracticeBase {
  id: string;
  title: string;
  platform: string;
  level: number;
  objectives: string | null;
  steps: PracticeStep[];
  rubric: RubricCriterion[];
  rubricTotal: number;
  starterUrl: string | null;
  kitKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PracticeListItem extends PracticeBase {
  classes: { id: string; name: string; dueAt: string | null }[];
  submitted: number;
  toGrade: number;
}

export interface PracticeDetail extends PracticeBase {
  assignmentId: string | null;
  classes: { id: string; name: string; dueAt: string | null; allowLate: boolean }[];
}

export interface PracticeSubmissionRow {
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  submissionId: string | null;
  status: SubmissionState;
  submittedAt: string | null;
  isLate: boolean;
  projectUrl: string | null;
  projectId: string | null;
  note: string | null;
  fileName: string | null;
  fileSize: number | null;
  stepsDone: number;
  rubricScores: (number | null)[] | null;
  resubmits: number;
  score: number | null;
  comment: string | null;
  published: boolean;
}

export interface PracticeClassSubmissions {
  exercise: { id: string; title: string; stepCount: number; rubric: RubricCriterion[] };
  class: { id: string; name: string; dueAt: string | null; allowLate: boolean };
  rows: PracticeSubmissionRow[];
  summary: { total: number; submitted: number; graded: number; toGrade: number; published: number; average: number | null };
}

export interface StudentPracticeItem {
  id: string;
  title: string;
  platform: string;
  level: number;
  className: string;
  stepCount: number;
  stepsDone: number;
  dueAt: string | null;
  overdue: boolean;
  closed: boolean;
  submittedAt: string | null;
  returned: boolean;
  score: number | null;
}

export interface StudentPracticeDetail extends PracticeBase {
  className: string;
  dueAt: string | null;
  allowLate: boolean;
  closed: boolean;
  checked: number[];
  submission: {
    submittedAt: string;
    isLate: boolean;
    projectUrl: string | null;
    projectId: string | null;
    note: string | null;
    fileName: string | null;
    fileSize: number | null;
    graded: boolean;
    returned: boolean;
    score: number | null;
    rubricScores: (number | null)[] | null;
    comment: string | null;
  } | null;
}
