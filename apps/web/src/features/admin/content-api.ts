import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Paginated } from '@teacheros/shared';
import { api } from '@/lib/api-client';

export type TeacherRef = { id: string; name: string; login: string | null };
export type AssignmentKind = 'exam' | 'game' | 'scratch';

export interface AdminStats {
  counts: {
    teachers: number;
    students: number;
    classes: number;
    exams: number;
    games: number;
    scratch: number;
    lessonPlans: number;
    resources: number;
    files: number;
    submissions: number;
    auditLogs: number;
  };
  deleted: { assignments: number; lessonPlans: number; classes: number };
  fileBytes: number;
  database: { bytes: number; tables: { name: string; bytes: number; rows: number }[] };
  maintenance: { auditRetentionDays: number; last: CleanupResult | null };
}

export interface CleanupResult {
  auditLogs: number;
  refreshTokens: number;
  resetTokens: number;
  ranAt: string;
}

export interface AdminAssignment {
  id: string;
  title: string;
  type: string;
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
  kind: AssignmentKind;
  gameTemplate: string | null;
  assessmentKind: string | null;
  createdAt: string;
  updatedAt: string;
  teacher: TeacherRef;
  classes: string[];
  questions: number;
  submissions: number;
}

export interface AdminAssignmentDetail extends Omit<AdminAssignment, 'kind' | 'classes' | 'questions'> {
  description: string | null;
  totalPoints: number;
  timeLimitMinutes: number | null;
  publishedAt: string | null;
  classes: { name: string; dueAt: string | null }[];
  questionCount: number;
  questions: { type: string; prompt: string; points: number | null; section: string | null }[];
}

export interface AdminClass {
  id: string;
  name: string;
  gradeLevel: number;
  code: string;
  createdAt: string;
  year: string;
  isCurrentYear: boolean;
  term: string | null;
  teachers: TeacherRef[];
  students: number;
  assignments: number;
}

export interface AdminLessonPlan {
  id: string;
  title: string;
  subject: string;
  gradeLevel: number;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  teacher: TeacherRef;
  activities: number;
}

export type ContentQuery = { page: number; search?: string; teacherId?: string; kind?: AssignmentKind };

export function useAdminStats() {
  return useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api<AdminStats>('/admin/stats') });
}

export function useCleanupNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<CleanupResult>('/admin/maintenance/cleanup', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useTeacherOptions() {
  return useQuery({ queryKey: ['admin', 'teacher-options'], queryFn: () => api<TeacherRef[]>('/admin/teachers'), staleTime: 60_000 });
}

function useContentList<T>(path: string, q: ContentQuery, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'content', path, q],
    queryFn: () => api<Paginated<T>>(`/admin/${path}`, { query: { ...q, pageSize: 20 } }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export const useAdminAssignments = (q: ContentQuery, enabled?: boolean) => useContentList<AdminAssignment>('assignments', q, enabled);
export const useAdminClasses = (q: ContentQuery, enabled?: boolean) => useContentList<AdminClass>('classes', q, enabled);
export const useAdminLessonPlans = (q: ContentQuery, enabled?: boolean) => useContentList<AdminLessonPlan>('lesson-plans', q, enabled);

export function useAdminAssignment(id: string | null) {
  return useQuery({ queryKey: ['admin', 'assignment', id], queryFn: () => api<AdminAssignmentDetail>(`/admin/assignments/${id}`), enabled: !!id });
}

export function useAdminDelete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, id }: { path: 'assignments' | 'classes' | 'lesson-plans'; id: string }) => api(`/admin/${path}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'content'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
