import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { useSession } from '@/features/auth/session-store';

export type NotificationType =
  | 'LESSON_UPCOMING'
  | 'ASSIGNMENT_NEW'
  | 'ASSIGNMENT_DUE_SOON'
  | 'SUBMISSION_NEW'
  | 'GRADING_PENDING'
  | 'GRADE_PUBLISHED'
  | 'TEACHER_ANNOUNCEMENT'
  | 'SYSTEM';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  sender: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  items: NotificationItem[];
  nextCursor: string | null;
  unread: number;
}

export interface SentAnnouncement {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  classes: string[];
  recipients: number;
  read: number;
}

const KEY = ['notifications'] as const;

/** Số thông báo chưa đọc — tự làm mới mỗi phút và khi quay lại tab. */
export function useUnreadCount() {
  const authed = useSession((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: [...KEY, 'unread'],
    queryFn: () => api<{ unread: number }>('/notifications/unread-count'),
    enabled: authed,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    select: (d) => d.unread,
  });
}

export function useNotifications(unreadOnly = false) {
  return useInfiniteQuery({
    queryKey: [...KEY, 'list', unreadOnly],
    queryFn: ({ pageParam }) => api<NotificationPage>('/notifications', { query: { unread: unreadOnly || undefined, cursor: pageParam, limit: 20 } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useMarkRead() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: refresh });
}

export function useMarkAllRead() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: refresh });
}

export function useDismiss() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: string) => api(`/notifications/${id}`, { method: 'DELETE' }), onSuccess: refresh });
}

export function useSentAnnouncements(enabled = true) {
  return useQuery({ queryKey: [...KEY, 'sent'], queryFn: () => api<SentAnnouncement[]>('/notifications/sent'), enabled });
}

export interface AnnounceInput {
  classIds: string[];
  title: string;
  body?: string;
  link?: string;
}

export function useAnnounce() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (body: AnnounceInput) => api<{ recipients: number }>('/notifications/announce', { method: 'POST', body }), onSuccess: refresh });
}

export function useRetract() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (id: string) => api(`/notifications/sent/${id}`, { method: 'DELETE' }), onSuccess: refresh });
}
