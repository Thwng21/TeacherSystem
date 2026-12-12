import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface CurriculumListItem {
  id: string;
  name: string;
  subject: string;
  gradeLevel: number;
  textbookSeries: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  academicYear: string | null;
  units: number;
  lessons: number;
  periods: number;
  classes: { id: string; name: string; taught: number }[];
  updatedAt: string;
}

export interface CurriculumLessonItem {
  id?: string;
  title: string;
  periods: number;
  plannedWeek: number | null;
  objectives?: string | null;
}
export interface CurriculumUnitItem {
  id?: string;
  code: string | null;
  title: string;
  lessons: CurriculumLessonItem[];
}

export interface CurriculumDetail {
  id: string;
  name: string;
  subject: string;
  gradeLevel: number;
  textbookSeries: string | null;
  framework: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  academicYearId: string | null;
  academicYear: string | null;
  currentWeek: number | null;
  units: (CurriculumUnitItem & { id: string; lessons: (CurriculumLessonItem & { id: string })[] })[];
  classes: { id: string; name: string; taught: string[]; planned: string[]; behind: number }[];
}

export interface ClassCurriculumLessons {
  id: string;
  name: string;
  units: { code: string | null; title: string; lessons: { id: string; title: string; periods: number; plannedWeek: number | null; taughtPeriods: number }[] }[];
}

const keys = { all: ['curricula'] as const, detail: (id: string) => ['curricula', id] as const };

export const useCurricula = () => useQuery({ queryKey: keys.all, queryFn: () => api<CurriculumListItem[]>('/curricula') });
export const useCurriculum = (id: string) => useQuery({ queryKey: keys.detail(id), queryFn: () => api<CurriculumDetail>(`/curricula/${id}`) });
export const useClassCurriculumLessons = (classId: string | null | undefined) =>
  useQuery({
    queryKey: ['curricula', 'class', classId],
    queryFn: () => api<ClassCurriculumLessons[]>(`/curricula/class/${classId}/lessons`),
    enabled: !!classId,
  });

function useDone() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: keys.all });
}

export function useCreateCurriculum() {
  const done = useDone();
  return useMutation({
    mutationFn: (body: { name: string; gradeLevel: number; subject?: string; textbookSeries?: string | null; outline?: string }) =>
      api<CurriculumDetail>('/curricula', { method: 'POST', body }),
    onSuccess: done,
  });
}
export function useUpdateCurriculum(id: string) {
  const done = useDone();
  return useMutation({
    mutationFn: (body: Partial<{ name: string; gradeLevel: number; subject: string; textbookSeries: string | null; status: CurriculumDetail['status'] }>) =>
      api<CurriculumDetail>(`/curricula/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}
export function useSaveStructure(id: string) {
  const done = useDone();
  return useMutation({
    mutationFn: (units: CurriculumUnitItem[]) => api<CurriculumDetail>(`/curricula/${id}/structure`, { method: 'PUT', body: { units } }),
    onSuccess: done,
  });
}
export function useAppendOutline(id: string) {
  const done = useDone();
  return useMutation({ mutationFn: (outline: string) => api<CurriculumDetail>(`/curricula/${id}/outline`, { method: 'POST', body: { outline } }), onSuccess: done });
}
export function useAssignCurriculum(id: string) {
  const done = useDone();
  return useMutation({ mutationFn: (classIds: string[]) => api<CurriculumDetail>(`/curricula/${id}/classes`, { method: 'PUT', body: { classIds } }), onSuccess: done });
}
export function useDuplicateCurriculum() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api<{ id: string }>(`/curricula/${id}/duplicate`, { method: 'POST' }), onSuccess: done });
}
export function useDeleteCurriculum() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api(`/curricula/${id}`, { method: 'DELETE' }), onSuccess: done });
}
export function usePreviewOutline() {
  return useMutation({ mutationFn: (outline: string) => api<CurriculumUnitItem[]>('/curricula/preview-outline', { method: 'POST', body: { outline } }) });
}
