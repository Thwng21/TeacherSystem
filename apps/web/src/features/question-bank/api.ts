import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssessmentKind, AssessmentQuestion, AssessmentQuestionType, AssignmentMode, BankLevel, MatrixCell, MatrixPick, Paginated } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { AssignmentDetail } from '@/types/assessment';

export interface BankItem {
  id: string;
  question: AssessmentQuestion;
  type: AssessmentQuestionType;
  level: BankLevel;
  gradeLevel: number | null;
  topic: string | null;
  subject: string;
  tags: string[];
  source: string | null;
  usedCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  /** Số lượt học sinh đã làm câu này và tỉ lệ điểm đạt (%) */
  seen: number;
  rate: number | null;
}

export interface BankMeta {
  level?: BankLevel;
  gradeLevel?: number | null;
  topic?: string | null;
  subject?: string;
  tags?: string[];
}

export interface BankFacetCell {
  subject: string;
  gradeLevel: number | null;
  topic: string | null;
  type: AssessmentQuestionType;
  level: BankLevel;
  count: number;
}
export interface BankFacets {
  cells: BankFacetCell[];
  tags: { tag: string; count: number }[];
}

export interface BankQuery {
  search?: string;
  type?: AssessmentQuestionType;
  level?: BankLevel;
  gradeLevel?: number;
  topic?: string;
  subject?: string;
  tag?: string;
  sort?: 'new' | 'used' | 'unused';
  page?: number;
  pageSize?: number;
}

export interface MatrixInput {
  cells: MatrixCell[];
  gradeLevel?: number;
  subject?: string;
  seed?: string;
}
export interface MatrixPreview {
  seed: string;
  shortages: MatrixPick['shortages'];
  picked: BankItem[][];
}

const KEY = ['question-bank'] as const;

export const useBank = (q: BankQuery) =>
  useQuery({ queryKey: [...KEY, 'list', q], queryFn: () => api<Paginated<BankItem>>('/question-bank', { query: { ...q } }), placeholderData: keepPreviousData });
export const useBankFacets = () => useQuery({ queryKey: [...KEY, 'facets'], queryFn: () => api<BankFacets>('/question-bank/facets') });

function useDone() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: KEY });
}

export function useAddToBank() {
  const onSuccess = useDone();
  return useMutation({
    mutationFn: (body: BankMeta & { questions: AssessmentQuestion[]; source?: string }) => api<{ added: number; duplicates: number; drafts: number }>('/question-bank', { method: 'POST', body }),
    onSuccess,
  });
}
export function useUpdateBankItem() {
  const onSuccess = useDone();
  return useMutation({ mutationFn: ({ id, ...body }: BankMeta & { id: string; question?: AssessmentQuestion }) => api<BankItem>(`/question-bank/${id}`, { method: 'PATCH', body }), onSuccess });
}
export function useBulkBank() {
  const onSuccess = useDone();
  return useMutation({ mutationFn: (body: BankMeta & { ids: string[]; remove?: boolean; addTags?: string[] }) => api<{ count: number }>('/question-bank/bulk', { method: 'POST', body }), onSuccess });
}
export function useRestoreBank() {
  const onSuccess = useDone();
  return useMutation({ mutationFn: (ids: string[]) => api<{ count: number }>('/question-bank/restore', { method: 'POST', body: { ids } }), onSuccess });
}
export function useRenameTopic() {
  const onSuccess = useDone();
  return useMutation({ mutationFn: (body: { from: string; to: string; gradeLevel?: number }) => api<{ count: number }>('/question-bank/topics/rename', { method: 'POST', body }), onSuccess });
}
export function useTakeFromBank() {
  const onSuccess = useDone();
  return useMutation({ mutationFn: (ids: string[]) => api<AssessmentQuestion[]>('/question-bank/take', { method: 'POST', body: { ids } }), onSuccess });
}
export const useMatrixPreview = () => useMutation({ mutationFn: (body: MatrixInput) => api<MatrixPreview>('/question-bank/matrix/preview', { method: 'POST', body }) });
export function useCreateFromMatrix() {
  const onSuccess = useDone();
  return useMutation({
    mutationFn: (body: MatrixInput & { title: string; mode: AssignmentMode; assessmentKind?: AssessmentKind; timeLimitMinutes?: number }) =>
      api<AssignmentDetail>('/question-bank/matrix/create', { method: 'POST', body }),
    onSuccess,
  });
}
