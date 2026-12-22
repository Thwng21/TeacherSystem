import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BadgeProgress, ConductTotals } from '@teacheros/shared';
import { api } from '@/lib/api-client';

export interface ConductStudent extends ConductTotals {
  id: string;
  number: number | null;
  code: string;
  fullName: string;
  gender: string | null;
  today: number;
  week: number;
  badges: string[];
  rank: number | null;
}

export interface ConductBatch {
  batchId: string;
  date: string;
  createdAt: string;
  points: number;
  reason: string;
  note: string | null;
  teacher: string;
  mine: boolean;
  students: string[];
}

export interface ConductOverview {
  class: { id: string; name: string };
  students: ConductStudent[];
  recent: ConductBatch[];
  reasons: { reason: string; points: number }[];
}

export interface ConductWeek {
  class: { id: string; name: string };
  from: string;
  to: string;
  days: string[];
  current: boolean;
  totals: ConductTotals;
  rows: (ConductTotals & {
    id: string;
    number: number | null;
    code: string;
    fullName: string;
    days: number[];
    late: number;
    absent: number;
    rank: number;
    reasons: { reason: string; points: number }[];
  })[];
}

export interface ConductBook extends ConductTotals {
  badges: BadgeProgress[];
  weeks: ({ week: string } & ConductTotals)[];
  records: { id: string; date: string; points: number; reason: string; note: string | null; className: string }[];
}

export interface AddConductInput {
  studentIds: string[];
  points: number;
  reason: string;
  note?: string;
  date?: string;
}

export const useConduct = (classId: string | undefined) =>
  useQuery({ queryKey: ['conduct', 'class', classId], queryFn: () => api<ConductOverview>(`/conduct/classes/${classId}`), enabled: !!classId, placeholderData: keepPreviousData });

export const useConductWeek = (classId: string | undefined, week: string) =>
  useQuery({ queryKey: ['conduct', 'week', classId, week], queryFn: () => api<ConductWeek>(`/conduct/classes/${classId}/week`, { query: { week } }), enabled: !!classId, placeholderData: keepPreviousData });

export const useStudentConduct = (studentId: string | null) =>
  useQuery({ queryKey: ['conduct', 'student', studentId], queryFn: () => api<ConductBook>(`/conduct/students/${studentId}`), enabled: !!studentId });

export const useMyConduct = () => useQuery({ queryKey: ['conduct', 'mine'], queryFn: () => api<ConductBook>('/student/conduct') });

function useDone() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['conduct'] });
    void qc.invalidateQueries({ queryKey: ['journal', 'board'] });
  };
}

export function useAddConduct(classId: string) {
  const done = useDone();
  return useMutation({ mutationFn: (body: AddConductInput) => api<{ batchId: string; count: number }>(`/conduct/classes/${classId}`, { method: 'POST', body }), onSuccess: done });
}

export function useUndoConduct() {
  const done = useDone();
  return useMutation({ mutationFn: (batchId: string) => api<{ count: number }>(`/conduct/batches/${batchId}`, { method: 'DELETE' }), onSuccess: done });
}

export function useSendWeek(classId: string) {
  return useMutation({ mutationFn: (body: { week: string; message?: string }) => api<{ sent: number; already: number }>(`/conduct/classes/${classId}/week/send`, { method: 'POST', body }) });
}
