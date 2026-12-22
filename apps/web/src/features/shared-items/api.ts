import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssessmentQuestion, GameData, GameTemplate } from '@teacheros/shared';
import type { LessonActivity } from '@/features/lesson-plans/api';
import { api } from '@/lib/api-client';

export type SharedKind = 'EXAM' | 'GAME' | 'LESSON_PLAN';

export interface SharedItem {
  id: string;
  kind: SharedKind;
  itemId?: string;
  title: string;
  info: string;
  missing: boolean;
  description: string | null;
  subject: string;
  gradeLevel: number | null;
  owner: string;
  mine: boolean;
  teacherIds: string[];
  everyone: boolean;
  copyCount: number;
  createdAt: string;
}

export interface SharedPage {
  items: SharedItem[];
  meta: { total: number; page: number; totalPages: number };
}

export interface SharedPreview {
  id: string;
  kind: SharedKind;
  title: string;
  description: string | null;
  owner: string;
  exam: { instructions: string | null; totalPoints: number; timeLimitMinutes: number | null; questions: AssessmentQuestion[] } | null;
  game: { template: GameTemplate; data: GameData; instructions: string | null } | null;
  plan: {
    subject: string;
    gradeLevel: number;
    durationMinutes: number;
    objectives: string | null;
    knowledge: string | null;
    competencies: string | null;
    qualities: string | null;
    equipment: string | null;
    materials: string | null;
    activities: LessonActivity[];
  } | null;
}

export interface SharedFilter {
  scope: 'others' | 'mine';
  kind?: SharedKind;
  gradeLevel?: number;
  search?: string;
  sort: 'new' | 'popular';
  page: number;
}

export interface ShareMeta {
  description?: string | null;
  subject?: string;
  gradeLevel?: number | null;
  teacherIds?: string[];
  notify?: boolean;
}

export const useShared = (f: SharedFilter) => useQuery({ queryKey: ['shared', 'list', f], queryFn: () => api<SharedPage>('/shared', { query: { ...f } }), placeholderData: keepPreviousData });
export const useColleagues = (on = true) => useQuery({ queryKey: ['shared', 'teachers'], queryFn: () => api<{ id: string; fullName: string; subjects: string[] }[]>('/shared/teachers'), enabled: on });
export const useSharedPreview = (id: string | null) => useQuery({ queryKey: ['shared', 'preview', id], queryFn: () => api<SharedPreview>(`/shared/${id}`), enabled: !!id });

function useDone() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ['shared', 'list'] });
}

export function useShareItem() {
  const done = useDone();
  return useMutation({ mutationFn: (body: ShareMeta & { kind: SharedKind; itemId: string }) => api<{ id: string }>('/shared', { method: 'POST', body }), onSuccess: done });
}

export function useUpdateShare() {
  const done = useDone();
  return useMutation({ mutationFn: ({ id, ...body }: ShareMeta & { id: string }) => api(`/shared/${id}`, { method: 'PATCH', body }), onSuccess: done });
}

export function useUnshare() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api(`/shared/${id}`, { method: 'DELETE' }), onSuccess: done });
}

export function useCopyShared() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api<{ kind: SharedKind; id: string }>(`/shared/${id}/copy`, { method: 'POST' }), onSuccess: () => qc.invalidateQueries() });
}

export const itemHref = (kind: SharedKind, id: string) => (kind === 'EXAM' ? `/teacher/assignments/${id}?tab=questions` : kind === 'GAME' ? `/teacher/games/${id}?tab=content` : `/teacher/lesson-plans/${id}`);
