import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { defaultReasons, type UserSettings } from '@teacheros/shared';
import { useSession } from '@/features/auth/session-store';
import { api } from '@/lib/api-client';

export interface MySettings {
  settings: UserSettings;
  phone: string;
}
export interface LoginSession {
  id: string;
  current: boolean;
  userAgent: string | null;
  lastUsedAt: string;
}

const key = ['settings'] as const;
const DEFAULT_REASONS = defaultReasons();

export const useSettings = () => useQuery({ queryKey: key, queryFn: () => api<MySettings>('/users/me/settings'), staleTime: 5 * 60_000 });

/** Lý do cộng, trừ điểm bấm nhanh của giáo viên; chưa tải được thì dùng danh sách có sẵn. */
export const useReasons = () => useSettings().data?.settings.reasons ?? DEFAULT_REASONS;

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<UserSettings> & { phone?: string }) => api<MySettings>('/users/me/settings', { method: 'PATCH', body }),
    // Các lần lưu chạy lần lượt để lần sau không ghi đè lần trước
    scope: { id: 'settings' },
    onSuccess: (d) => {
      qc.setQueryData(key, d);
      const { user, setUser } = useSession.getState();
      if (user?.teacherId) setUser({ ...user, startPage: d.settings.startPage, hiddenNav: d.settings.hiddenNav });
    },
  });
}

const sessionsKey = ['login-sessions'] as const;
export const useLoginSessions = () => useQuery({ queryKey: sessionsKey, queryFn: () => api<LoginSession[]>('/auth/sessions'), staleTime: 0 });

export function useRevokeSessions() {
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: sessionsKey });
  return {
    one: useMutation({ mutationFn: (id: string) => api<void>(`/auth/sessions/${id}`, { method: 'DELETE' }), onSettled }),
    others: useMutation({ mutationFn: () => api<{ count: number }>('/auth/sessions', { method: 'DELETE' }), onSettled }),
  };
}
