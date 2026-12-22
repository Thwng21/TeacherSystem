import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type LessonPhase = 'WARM_UP' | 'EXPLORE' | 'PRACTICE' | 'APPLY' | 'SUMMARY';
export type LessonPlanStatus = 'DRAFT' | 'READY' | 'ARCHIVED';

export const PHASES: Record<LessonPhase, { label: string; color: string }> = {
  WARM_UP: { label: 'Mở đầu', color: 'bg-sun-100 text-amber-600' },
  EXPLORE: { label: 'Hình thành kiến thức', color: 'bg-sky-100 text-sky-600' },
  PRACTICE: { label: 'Luyện tập', color: 'bg-leaf-100 text-leaf-600' },
  APPLY: { label: 'Vận dụng', color: 'bg-grape-100 text-grape-600' },
  SUMMARY: { label: 'Tổng kết', color: 'bg-coral-100 text-coral-600' },
};

export const PLAN_STATUS: Record<LessonPlanStatus, string> = { DRAFT: 'Đang soạn', READY: 'Sẵn sàng dạy', ARCHIVED: 'Lưu trữ' };

export interface LessonPlanListItem {
  id: string;
  title: string;
  subject: string;
  gradeLevel: number;
  durationMinutes: number;
  status: LessonPlanStatus;
  isTemplate: boolean;
  version: number;
  curriculumLesson: string | null;
  activities: number;
  usedInLessons: number;
  updatedAt: string;
}

export interface LessonActivity {
  phase: LessonPhase;
  title: string;
  objective: string | null;
  content: string | null;
  organization: string | null;
  product: string | null;
  assessment: string | null;
  durationMinutes: number;
}

export interface LessonPlanDetail {
  id: string;
  title: string;
  subject: string;
  gradeLevel: number;
  durationMinutes: number;
  curriculumLessonId: string | null;
  curriculumLesson: { id: string; title: string; unit: { title: string; code: string | null; curriculum: { id: string; name: string } } } | null;
  objectives: string | null;
  knowledge: string | null;
  competencies: string | null;
  qualities: string | null;
  equipment: string | null;
  materials: string | null;
  status: LessonPlanStatus;
  isTemplate: boolean;
  version: number;
  activities: (LessonActivity & { id: string })[];
  versions: { id: string; version: number; createdAt: string }[];
  updatedAt: string;
}

export type SaveLessonPlanInput = Partial<Omit<LessonPlanDetail, 'id' | 'curriculumLesson' | 'versions' | 'version' | 'updatedAt' | 'activities'>> & {
  activities?: LessonActivity[];
};

const keys = { all: ['lesson-plans'] as const, detail: (id: string) => ['lesson-plans', id] as const };

export const useLessonPlans = (q: { search?: string; gradeLevel?: number } = {}) =>
  useQuery({ queryKey: [...keys.all, 'list', q], queryFn: () => api<LessonPlanListItem[]>('/lesson-plans', { query: q }) });
export const useLessonPlan = (id: string, enabled = true) => useQuery({ queryKey: keys.detail(id), queryFn: () => api<LessonPlanDetail>(`/lesson-plans/${id}`), enabled });

export function useCreateLessonPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; gradeLevel: number; curriculumLessonId?: string | null; template?: 'CV5512' | 'BLANK'; durationMinutes?: number }) =>
      api<LessonPlanDetail>('/lesson-plans', { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useSaveLessonPlan(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SaveLessonPlanInput) => api<LessonPlanDetail>(`/lesson-plans/${id}`, { method: 'PUT', body }),
    onSuccess: (data) => {
      qc.setQueryData(keys.detail(id), data);
      void qc.invalidateQueries({ queryKey: [...keys.all, 'list'] });
    },
  });
}

export function useSaveVersion(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<LessonPlanDetail>(`/lesson-plans/${id}/versions`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(keys.detail(id), data),
  });
}

export function useRestoreVersion(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => api<LessonPlanDetail>(`/lesson-plans/${id}/versions/${versionId}/restore`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(keys.detail(id), data),
  });
}

export function useDuplicateLessonPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ id: string }>(`/lesson-plans/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
  });
}

export function useDeleteLessonPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/lesson-plans/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.all }),
  });
}
