import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AnswerSheet, AssessmentKind, AssessmentQuestion, AssignmentMode, PaperLayout, QuestionGrade } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type {
  AssignmentDetail,
  AssignmentListItem,
  AssignmentSheet,
  Gradebook,
  ResultVisibility,
  StudentAssignmentDetail,
  StudentAssignmentItem,
  StudentGradeItem,
  SubmissionDetail,
} from '@/types/assessment';

export const asgKeys = {
  all: ['assignments'] as const,
  list: ['assignments', 'list'] as const,
  detail: (id: string) => ['assignments', id] as const,
  sheet: (id: string, classId: string) => ['assignments', id, 'sheet', classId] as const,
  submission: (id: string, sid: string) => ['assignments', id, 'submission', sid] as const,
  gradebook: (classId: string) => ['assignments', 'gradebook', classId] as const,
  student: ['student-assignments'] as const,
  studentDetail: (id: string) => ['student-assignments', id] as const,
  grades: ['student-grades'] as const,
};

export interface AssignmentInput {
  title: string;
  mode: AssignmentMode;
  description?: string;
  assessmentKind?: AssessmentKind;
  totalPoints?: number;
  timeLimitMinutes?: number | null;
  maxAttempts?: number;
  resultVisibility?: ResultVisibility;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  questions?: AssessmentQuestion[];
  /** Lưu cả bố cục, hoặc (khi tạo từ mẫu) chỉ các mục khác mặc định */
  paperLayout?: Partial<PaperLayout>;
}

export const useAssignments = () => useQuery({ queryKey: asgKeys.list, queryFn: () => api<AssignmentListItem[]>('/assignments') });
export const useAssignment = (id: string) => useQuery({ queryKey: asgKeys.detail(id), queryFn: () => api<AssignmentDetail>(`/assignments/${id}`) });
export const useSheet = (id: string, classId: string | null) =>
  useQuery({
    queryKey: asgKeys.sheet(id, classId ?? ''),
    queryFn: () => api<AssignmentSheet>(`/assignments/${id}/classes/${classId}/sheet`),
    enabled: !!classId,
    refetchInterval: 20_000,
  });
export const useSubmission = (id: string, sid: string | null) =>
  useQuery({ queryKey: asgKeys.submission(id, sid ?? ''), queryFn: () => api<SubmissionDetail>(`/assignments/${id}/submissions/${sid}`), enabled: !!sid });
export const useGradebook = (classId: string | null) =>
  useQuery({ queryKey: asgKeys.gradebook(classId ?? ''), queryFn: () => api<Gradebook>('/assignments/gradebook', { query: { classId } }), enabled: !!classId });

/** Bài trên giấy chấm bằng phiếu: kết quả đã quét của một học sinh */
export interface ScanRow {
  studentId: string;
  studentCode: string;
  fullName: string;
  score: number | null;
  absent: boolean;
  published: boolean;
  scan: { code: number | null; answers: AnswerSheet; items: Record<string, QuestionGrade & { manual?: number | null }>; pending: number; earned: number; maxRaw: number } | null;
}
export interface ScanSheet {
  class: { id: string; name: string };
  totalPoints: number;
  rows: ScanRow[];
}
export interface ScanRowInput {
  studentId: string;
  code: number | null;
  answers: AnswerSheet;
  manual?: Record<string, number>;
}
export const useScans = (id: string, classId: string | null) =>
  useQuery({ queryKey: [...asgKeys.detail(id), 'scans', classId], queryFn: () => api<ScanSheet>(`/assignments/${id}/classes/${classId}/scans`), enabled: !!classId });
export function useSaveScans(id: string, classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: ScanRowInput[]) => api<ScanSheet>(`/assignments/${id}/classes/${classId}/scans`, { method: 'PUT', body: { rows } }),
    onSuccess: (data) => {
      qc.setQueryData([...asgKeys.detail(id), 'scans', classId], data);
      void qc.invalidateQueries({ queryKey: asgKeys.sheet(id, classId) });
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: asgKeys.all });
}

export function useCreateAssignment() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (body: AssignmentInput) => api<AssignmentDetail>('/assignments', { method: 'POST', body }), onSuccess: done });
}

export function useUpdateAssignment(id: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: Partial<Omit<AssignmentInput, 'mode'>> & { status?: 'DRAFT' | 'PUBLISHED' | 'CLOSED' }) =>
      api<AssignmentDetail>(`/assignments/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useDeleteAssignment() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<void>(`/assignments/${id}`, { method: 'DELETE' }), onSuccess: done });
}

export function useDuplicateAssignment() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<AssignmentDetail>(`/assignments/${id}/duplicate`, { method: 'POST' }), onSuccess: done });
}

export function useAssignClasses(id: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: { classIds: string[]; studentIds?: string[]; openAt?: string; dueAt?: string; allowLate?: boolean }) => api<AssignmentDetail>(`/assignments/${id}/assign`, { method: 'POST', body }),
    onSuccess: done,
  });
}

export function useUnassignClass(id: string) {
  const done = useInvalidate();
  return useMutation({ mutationFn: (classId: string) => api<AssignmentDetail>(`/assignments/${id}/classes/${classId}`, { method: 'DELETE' }), onSuccess: done });
}

/** Đổi người nhận của lớp đã giao: [] = cả lớp. */
export function useSetAssignmentTargets(id: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ classId, studentIds }: { classId: string; studentIds: string[] }) => api<AssignmentDetail>(`/assignments/${id}/classes/${classId}/students`, { method: 'PUT', body: { studentIds } }),
    onSuccess: done,
  });
}

export function useSaveScores(id: string, classId: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (rows: { studentId: string; score: number | null; absent: boolean; comment: string }[]) =>
      api<{ saved: number; cleared: number }>(`/assignments/${id}/classes/${classId}/scores`, { method: 'PUT', body: { rows } }),
    onSuccess: done,
  });
}

export function usePublish(id: string, classId: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (publish: boolean) => api<{ published: number; pendingManual: number }>(`/assignments/${id}/classes/${classId}/publish`, { method: 'POST', body: { publish } }),
    onSuccess: done,
  });
}

export function useGradeSubmission(id: string, sid: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: { manual: Record<string, number | null>; comment: string }) => api<SubmissionDetail>(`/assignments/${id}/submissions/${sid}/grade`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

// ───────── Học sinh ─────────

export const useStudentAssignments = () => useQuery({ queryKey: asgKeys.student, queryFn: () => api<StudentAssignmentItem[]>('/student/assignments') });
export const useStudentAssignment = (id: string) =>
  useQuery({ queryKey: asgKeys.studentDetail(id), queryFn: () => api<StudentAssignmentDetail>(`/student/assignments/${id}`), refetchOnWindowFocus: false });
export const useStudentGrades = () => useQuery({ queryKey: asgKeys.grades, queryFn: () => api<StudentGradeItem[]>('/student/grades') });

export function useStartAssignment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<StudentAssignmentDetail>(`/student/assignments/${id}/start`, { method: 'POST' }),
    onSuccess: (d) => qc.setQueryData(asgKeys.studentDetail(id), d),
  });
}

export function useSaveAnswers(id: string) {
  return useMutation({
    mutationFn: (answers: AnswerSheet) => api<{ saved: boolean; submitted: boolean; savedAt?: string }>(`/student/assignments/${id}/answers`, { method: 'PUT', body: { answers } }),
  });
}

export function useSubmitAssignment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (answers: AnswerSheet) => api<StudentAssignmentDetail>(`/student/assignments/${id}/submit`, { method: 'POST', body: { answers } }),
    onSuccess: (d) => {
      qc.setQueryData(asgKeys.studentDetail(id), d);
      void qc.invalidateQueries({ queryKey: asgKeys.student });
      void qc.invalidateQueries({ queryKey: asgKeys.grades });
    },
  });
}
