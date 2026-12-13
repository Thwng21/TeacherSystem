import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type Level = 'TOT' | 'KHA' | 'DAT' | 'CHUA_DAT';
export type LevelCounts = Record<Level | 'NONE', number>;
export type Kind = 'TX' | 'GK' | 'CK' | 'OTHER';
export type MarkStatus = 'GRADED' | 'PENDING' | 'ABSENT' | 'MISSING' | 'NOT_DUE' | 'NONE';
export type AttCode = 'P' | 'L' | 'E' | 'U' | 'O';
export type InsightTone = 'good' | 'info' | 'warning' | 'critical';
export interface Insight {
  tone: InsightTone;
  text: string;
}

export const LEVEL_LABEL: Record<Level, string> = { TOT: 'Tốt', KHA: 'Khá', DAT: 'Đạt', CHUA_DAT: 'Chưa đạt' };
export const KIND_LABEL: Record<Kind, string> = { TX: 'Thường xuyên', GK: 'Giữa kỳ', CK: 'Cuối kỳ', OTHER: 'Khác' };

export interface Describe {
  n: number;
  mean: number | null;
  median: number | null;
  sd: number | null;
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  passRate: number | null;
  goodRate: number | null;
}

export interface ClassSummary {
  classAverage: number | null;
  levels: LevelCounts;
  histogram: number[];
  histogram10: number[];
  stats: Describe;
  attendanceRate: number | null;
  attendanceSessions: number;
  absences: number;
  submissionRate: number | null;
  dueAssignments: number;
  missingTotal: number;
  lateTotal: number;
  atRisk: number;
  assessmentCount: number;
  classTrend: number | null;
  attendanceScoreCorrelation: number | null;
}

export interface StudentInsight {
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  average: number | null;
  averageComplete: boolean;
  level: Level | null;
  rank: number | null;
  scores: number;
  best: number | null;
  worst: number | null;
  trend: number | null;
  relative: number | null;
  kindAvg: Record<Kind, number | null>;
  marks: (number | null)[];
  markStatus: MarkStatus[];
  attendanceRate: number | null;
  absentExcused: number;
  absentUnexcused: number;
  lateArrivals: number;
  absentStreak: number;
  missing: number;
  lateSubmissions: number;
  flags: string[];
}

export interface AssessmentRow {
  id: string;
  title: string;
  kind: Kind;
  mode: 'PAPER' | 'ONLINE' | 'PRACTICE';
  totalPoints: number;
  dueAt: string | null;
  date: string;
  average10: number | null;
  graded: number;
  gradedRate: number | null;
  below5: number;
  histogram: number[];
  histogram10: number[];
  stats: Describe;
  absent: number;
  missing: number;
  pending: number;
  late: number;
  avgMinutes: number | null;
}

export interface ClassReport {
  class: { id: string; name: string; gradeLevel: number; termName: string | null };
  studentCount: number;
  summary: ClassSummary;
  kindAverages: { kind: Kind; label: string; count: number; average: number | null }[];
  genderGroups: { gender: string; label: string; count: number; average: number | null; attendanceRate: number | null }[];
  timeline: { id: string; title: string; kind: Kind; date: string; average: number; median: number | null; min: number | null; max: number | null }[];
  assessments: AssessmentRow[];
  submissions: { assignmentId: string; title: string; dueAt: string | null; onTime: number; late: number; missing: number }[];
  attendance: { date: string; present: number; late: number; absent: number; rate: number | null }[];
  attendanceByWeekday: { label: string; day: number; sessions: number; present: number; late: number; absent: number; rate: number | null }[];
  attendanceTotals: { present: number; late: number; excused: number; unexcused: number };
  attendanceMatrix: { sessions: { id: string; date: string }[]; rows: { studentId: string; codes: (AttCode | null)[] }[] };
  students: StudentInsight[];
  insights: Insight[];
}

export interface ItemAnalysis {
  index: number;
  id: string;
  type: string;
  typeLabel: string;
  prompt: string;
  points: number;
  responses: number;
  pending: number;
  avgPoints: number | null;
  p: number | null;
  d: number | null;
  difficulty: 'TOO_HARD' | 'HARD' | 'GOOD' | 'EASY' | 'TOO_EASY' | null;
  correct: number;
  partial: number;
  wrong: number;
  blank: number;
  options: { label: string; text: string; count: number; rate: number | null; correct: boolean }[] | null;
  statements: { label: string; text: string; answer: boolean; rightRate: number | null }[] | null;
  commonWrong: { answer: string; count: number }[];
}

export interface AssessmentReport {
  class: { id: string; name: string };
  assessment: { id: string; title: string; kind: Kind; mode: AssessmentRow['mode']; totalPoints: number; dueAt: string | null; date: string; questionCount: number; timeLimitMinutes: number | null };
  stats: Describe;
  histogram10: number[];
  counts: { students: number; graded: number; pending: number; absent: number; missing: number; late: number };
  avgMinutes: number | null;
  rows: {
    studentId: string;
    studentNumber: number | null;
    studentCode: string;
    fullName: string;
    score: number | null;
    score10: number | null;
    rank: number | null;
    status: MarkStatus;
    late: boolean;
    attempts: number;
    minutes: number | null;
    submittedAt: string | null;
    comment: string | null;
  }[];
  items: ItemAnalysis[];
  types: { type: string; label: string; count: number; p: number | null }[];
  hasItemData: boolean;
  insights: Insight[];
}

export interface StudentReport {
  class: ClassReport['class'];
  student: StudentInsight;
  classAverage: number | null;
  classKind: Partial<Record<Kind, number | null>>;
  timeline: {
    id: string;
    title: string;
    kind: Kind;
    mode: AssessmentRow['mode'];
    date: string;
    score10: number | null;
    score: number | null;
    totalPoints: number;
    status: MarkStatus;
    classAverage: number | null;
    rank: number | null;
    of: number;
    late: boolean;
    comment: string | null;
  }[];
  questionTypes: { type: string; label: string; questions: number; me: number; cls: number }[];
  attendance: { records: { date: string; status: string; note: string | null }[]; weekday: { label: string; absent: number; total: number }[] };
  missingWork: { assignmentId: string; title: string; dueAt: string | null }[];
  insights: Insight[];
}

type ClassRow = ClassReport['class'] & ClassSummary & { studentCount: number; kindAverages: ClassReport['kindAverages'] };
type RankedStudent = StudentInsight & { classId: string; className: string };

export interface Overview {
  totals: {
    classes: number;
    students: number;
    atRisk: number;
    pendingGrading: number;
    levels: LevelCounts;
    average: number | null;
    stats: Describe;
    histogram10: number[];
    assessments: number;
    attendanceRate: number | null;
    attendanceTotals: ClassReport['attendanceTotals'];
    submissionRate: number | null;
  };
  classes: ClassRow[];
  months: { month: string; average: number; tests: number }[];
  improved: RankedStudent[];
  declined: RankedStudent[];
  top: RankedStudent[];
  atRisk: RankedStudent[];
  insights: Insight[];
}

export function useAnalyticsOverview(enabled: boolean) {
  return useQuery({ queryKey: ['analytics', 'overview'], queryFn: () => api<Overview>('/analytics/overview'), enabled });
}

export function useClassReport(classId: string | null) {
  return useQuery({ queryKey: ['analytics', 'class', classId], queryFn: () => api<ClassReport>(`/analytics/classes/${classId}`), enabled: !!classId });
}

export function useAssessmentReport(classId: string, assignmentId: string | null) {
  return useQuery({
    queryKey: ['analytics', 'assessment', classId, assignmentId],
    queryFn: () => api<AssessmentReport>(`/analytics/classes/${classId}/assessments/${assignmentId}`),
    enabled: !!assignmentId,
  });
}

export function useStudentReport(classId: string, studentId: string | null) {
  return useQuery({
    queryKey: ['analytics', 'student', classId, studentId],
    queryFn: () => api<StudentReport>(`/analytics/classes/${classId}/students/${studentId}`),
    enabled: !!studentId,
  });
}
