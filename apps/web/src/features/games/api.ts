import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssessmentImportResult, ExamImportResult, GameData, GameTemplate } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { GameDetail, GameListItem, GameResults, StudentGameDetail, StudentGameItem, SubmitGameResponse } from '@/types/teaching';

export const gameKeys = {
  all: ['games'] as const,
  list: ['games', 'list'] as const,
  detail: (id: string) => ['games', id] as const,
  results: (id: string) => ['games', id, 'results'] as const,
  student: ['student-games'] as const,
  studentDetail: (id: string) => ['student-games', id] as const,
};

export const useGames = () => useQuery({ queryKey: gameKeys.list, queryFn: () => api<GameListItem[]>('/games') });
export const useGame = (id: string) => useQuery({ queryKey: gameKeys.detail(id), queryFn: () => api<GameDetail>(`/games/${id}`) });
export const useGameResults = (id: string, enabled = true) =>
  useQuery({ queryKey: gameKeys.results(id), queryFn: () => api<GameResults>(`/games/${id}/results`), enabled, refetchInterval: enabled ? 15_000 : false });

export interface GameInput {
  title: string;
  description?: string;
  template: GameTemplate;
  data: GameData;
  maxAttempts?: number;
  showAnswers?: boolean;
}

function useInvalidateGames() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: gameKeys.all });
}

/** Đọc file đề (.docx/.txt) trên máy chủ → câu hỏi để xem trước (chưa lưu). */
export function useImportExamFile() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return api<ExamImportResult>('/games/import', { method: 'POST', form });
    },
  });
}

/** Đọc file đề cho BÀI KIỂM TRA: đủ 6 dạng câu (trắc nghiệm, nhiều đáp án, Đúng/Sai, trả lời ngắn, điền khuyết, tự luận). */
export function useImportAssessmentFile() {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return api<AssessmentImportResult>('/games/import?kind=assessment', { method: 'POST', form });
    },
  });
}

export function useCreateGame() {
  const done = useInvalidateGames();
  return useMutation({ mutationFn: (body: GameInput) => api<GameDetail>('/games', { method: 'POST', body }), onSuccess: done });
}

export function useUpdateGame(id: string) {
  const done = useInvalidateGames();
  return useMutation({
    mutationFn: (body: Partial<Omit<GameInput, 'template'>> & { status?: 'DRAFT' | 'PUBLISHED' | 'CLOSED' }) => api<GameDetail>(`/games/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useDeleteGame() {
  const done = useInvalidateGames();
  return useMutation({ mutationFn: (id: string) => api<void>(`/games/${id}`, { method: 'DELETE' }), onSuccess: done });
}

export function useDuplicateGame() {
  const done = useInvalidateGames();
  return useMutation({ mutationFn: (id: string) => api<GameDetail>(`/games/${id}/duplicate`, { method: 'POST' }), onSuccess: done });
}

export function useAssignGame(id: string) {
  const done = useInvalidateGames();
  return useMutation({
    mutationFn: (body: { classIds: string[]; studentIds?: string[]; dueAt?: string; allowLate?: boolean }) => api<GameDetail>(`/games/${id}/assign`, { method: 'POST', body }),
    onSuccess: done,
  });
}

export function useUnassignGame(id: string) {
  const done = useInvalidateGames();
  return useMutation({ mutationFn: (classId: string) => api<GameDetail>(`/games/${id}/classes/${classId}`, { method: 'DELETE' }), onSuccess: done });
}

/** Đổi người nhận của lớp đã giao: [] = cả lớp. */
export function useSetGameTargets(id: string) {
  const done = useInvalidateGames();
  return useMutation({
    mutationFn: ({ classId, studentIds }: { classId: string; studentIds: string[] }) => api<GameDetail>(`/games/${id}/classes/${classId}/students`, { method: 'PUT', body: { studentIds } }),
    onSuccess: done,
  });
}

// ───────── Học sinh ─────────

export const useStudentGames = () => useQuery({ queryKey: gameKeys.student, queryFn: () => api<StudentGameItem[]>('/student/games') });
export const useStudentGame = (id: string) => useQuery({ queryKey: gameKeys.studentDetail(id), queryFn: () => api<StudentGameDetail>(`/student/games/${id}`) });

export function useSubmitGame(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { answers: unknown; durationSeconds: number }) => api<SubmitGameResponse>(`/student/games/${id}/submit`, { method: 'POST', body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: gameKeys.student }),
  });
}
