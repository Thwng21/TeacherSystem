import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface OralStudent {
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  absentToday: boolean;
  score: number | null;
  comment: string | null;
  published: boolean;
  gradedAt: string | null;
}

export interface OralCheckData {
  class: { id: string; name: string; gradeLevel: number };
  termName: string | null;
  assignmentId: string | null;
  attendanceTaken: boolean;
  students: OralStudent[];
}

export const oralKeys = { detail: (classId: string, date: string) => ['oral-check', classId, date] as const };

export function useOralCheck(classId: string | null, date: string) {
  return useQuery({
    queryKey: oralKeys.detail(classId ?? '', date),
    queryFn: () => api<OralCheckData>(`/oral-check/${classId}`, { query: { date } }),
    enabled: !!classId,
  });
}

export function useSaveOralScore(classId: string, date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { studentId: string; score: number | null; comment?: string; publish?: boolean }) =>
      api<{ assignmentId: string }>(`/oral-check/${classId}/score`, { method: 'POST', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: oralKeys.detail(classId, date) });
      void qc.invalidateQueries({ queryKey: ['assignments'] });
    },
  });
}
