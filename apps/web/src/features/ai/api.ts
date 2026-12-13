import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AiContextType, AiTool } from '@teacheros/shared';
import { api } from '@/lib/api-client';

export interface AiStatus {
  enabled: boolean;
  model: string;
  usedToday: number;
  dailyLimit: number;
  monthCostUsd: number;
  monthlyBudgetUsd: number;
  tools: AiTool[];
}

export interface AiConversationItem {
  id: string;
  title: string;
  contextType: AiContextType | null;
  updatedAt: string;
}

export interface AiMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  createdAt: string;
}

export interface AiConversation {
  id: string;
  title: string;
  contextType: AiContextType | null;
  pseudonyms: Record<string, string>;
  messages: AiMessage[];
}

export type AiStreamEvent =
  | { t: 'meta'; conversationId: string; pseudonyms: Record<string, string> | null }
  | { t: 'delta'; v: string }
  | { t: 'error'; message: string }
  | { t: 'done'; conversationId: string };

export interface ChatInput {
  conversationId?: string;
  message?: string;
  tool?: string;
  values?: Record<string, string>;
  context?: { type: AiContextType; id: string };
}

export const aiKeys = {
  status: ['ai', 'status'] as const,
  list: ['ai', 'conversations'] as const,
  detail: (id: string) => ['ai', 'conversations', id] as const,
};

export const useAiStatus = () => useQuery({ queryKey: aiKeys.status, queryFn: () => api<AiStatus>('/ai/status') });
export const useAiConversations = () => useQuery({ queryKey: aiKeys.list, queryFn: () => api<AiConversationItem[]>('/ai/conversations') });
export const useAiConversation = (id: string | null) =>
  useQuery({ queryKey: aiKeys.detail(id ?? ''), queryFn: () => api<AiConversation>(`/ai/conversations/${id}`), enabled: !!id });

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api(`/ai/conversations/${id}`, { method: 'DELETE' }), onSuccess: () => qc.invalidateQueries({ queryKey: aiKeys.list }) });
}
