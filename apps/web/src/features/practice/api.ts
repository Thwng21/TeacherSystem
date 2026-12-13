import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PracticeStep, RubricCriterion } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { PracticeClassSubmissions, PracticeDetail, PracticeListItem, StudentPracticeDetail, StudentPracticeItem } from '@/types/assessment';

export const prKeys = {
  all: ['practice'] as const,
  list: ['practice', 'list'] as const,
  detail: (id: string) => ['practice', id] as const,
  subs: (id: string, classId: string) => ['practice', id, 'subs', classId] as const,
  student: ['student-practice'] as const,
  studentDetail: (id: string) => ['student-practice', id] as const,
};

export interface PracticeInput {
  title: string;
  platform?: string;
  level?: number;
  objectives?: string;
  steps: PracticeStep[];
  rubric: RubricCriterion[];
  starterUrl?: string | null;
}

export const usePractices = () => useQuery({ queryKey: prKeys.list, queryFn: () => api<PracticeListItem[]>('/practice') });
export const usePractice = (id: string) => useQuery({ queryKey: prKeys.detail(id), queryFn: () => api<PracticeDetail>(`/practice/${id}`) });
export const usePracticeSubmissions = (id: string, classId: string | null) =>
  useQuery({
    queryKey: prKeys.subs(id, classId ?? ''),
    queryFn: () => api<PracticeClassSubmissions>(`/practice/${id}/classes/${classId}/submissions`),
    enabled: !!classId,
    refetchInterval: 30_000,
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: prKeys.all });
    void qc.invalidateQueries({ queryKey: ['assignments'] });
  };
}

export function useCreatePractice() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (body: PracticeInput) => api<PracticeDetail>('/practice', { method: 'POST', body }), onSuccess: done });
}
export function useUpdatePractice(id: string) {
  const done = useInvalidate();
  return useMutation({ mutationFn: (body: Partial<PracticeInput>) => api<PracticeDetail>(`/practice/${id}`, { method: 'PATCH', body }), onSuccess: done });
}
export function useDeletePractice() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<void>(`/practice/${id}`, { method: 'DELETE' }), onSuccess: done });
}
export function useDuplicatePractice() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api<PracticeDetail>(`/practice/${id}/duplicate`, { method: 'POST' }), onSuccess: done });
}
export function useAssignPractice(id: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: { classIds: string[]; dueAt?: string; allowLate?: boolean }) => api<PracticeDetail>(`/practice/${id}/assign`, { method: 'POST', body }),
    onSuccess: done,
  });
}
export function useUnassignPractice(id: string) {
  const done = useInvalidate();
  return useMutation({ mutationFn: (classId: string) => api<PracticeDetail>(`/practice/${id}/classes/${classId}`, { method: 'DELETE' }), onSuccess: done });
}
export function useGradePractice(id: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ sid, scores, comment }: { sid: string; scores: (number | null)[]; comment: string }) =>
      api<{ score: number; raw: number; max: number }>(`/practice/${id}/submissions/${sid}/grade`, { method: 'PUT', body: { scores, comment } }),
    onSuccess: done,
  });
}
export function usePublishPractice(id: string, classId: string) {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (publish: boolean) => api<{ published: number; pendingManual: number }>(`/practice/${id}/classes/${classId}/publish`, { method: 'POST', body: { publish } }),
    onSuccess: done,
  });
}

// ───────── Phiếu thực hành soạn sẵn ─────────
export interface KitUsage {
  kitKey: string;
  practiceId: string;
  title: string;
  classes: { id: string; name: string; dueAt: string | null }[];
}
export interface UpcomingPeriod {
  entryId: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  room: string | null;
  note: string | null;
  lessonTitle: string | null;
  class: { id: string; name: string; gradeLevel: number };
  kitKey: string | null;
  source: 'lesson' | 'note' | 'next' | null;
  assigned: boolean;
}

export const useKitState = () =>
  useQuery({ queryKey: [...prKeys.all, 'kits'], queryFn: () => api<{ usage: KitUsage[]; upcoming: UpcomingPeriod[] }>('/practice/kits/state') });

export function useOpenKit() {
  const done = useInvalidate();
  return useMutation({ mutationFn: (key: string) => api<PracticeDetail>(`/practice/kits/${key}`, { method: 'POST' }), onSuccess: done });
}
export function useAssignKit() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ key, ...body }: { key: string; classIds: string[]; dueAt?: string; allowLate?: boolean }) =>
      api<PracticeDetail>(`/practice/kits/${key}/assign`, { method: 'POST', body }),
    onSuccess: done,
  });
}

// ───────── Học sinh ─────────
export const useStudentPractices = () => useQuery({ queryKey: prKeys.student, queryFn: () => api<StudentPracticeItem[]>('/student/practice') });
export const useStudentPractice = (id: string) => useQuery({ queryKey: prKeys.studentDetail(id), queryFn: () => api<StudentPracticeDetail>(`/student/practice/${id}`) });

export function useSaveProgress(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (checked: number[]) => api<{ checked: number[] }>(`/student/practice/${id}/progress`, { method: 'PUT', body: { checked } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: prKeys.student }),
  });
}

export function useSubmitPractice(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectUrl, note, file }: { projectUrl: string; note: string; file: File | null }) => {
      const form = new FormData();
      if (projectUrl) form.append('projectUrl', projectUrl);
      if (note) form.append('note', note);
      if (file) form.append('file', file);
      return api<StudentPracticeDetail>(`/student/practice/${id}/submit`, { method: 'POST', form });
    },
    onSuccess: (d) => {
      qc.setQueryData(prKeys.studentDetail(id), d);
      void qc.invalidateQueries({ queryKey: prKeys.student });
    },
  });
}
