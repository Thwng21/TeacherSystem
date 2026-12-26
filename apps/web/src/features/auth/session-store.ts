import { START_PAGES, type SessionUser } from '@teacheros/shared';
import { create } from 'zustand';

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous';

interface SessionState {
  status: SessionStatus;
  /** Access token chỉ nằm trong bộ nhớ — không localStorage, không cookie đọc được từ JS. */
  accessToken: string | null;
  user: SessionUser | null;
  setSession: (accessToken: string, user: SessionUser) => void;
  setUser: (user: SessionUser) => void;
  clear: () => void;
}

export const useSession = create<SessionState>((set) => ({
  status: 'loading',
  accessToken: null,
  user: null,
  setSession: (accessToken, user) => set({ status: 'authenticated', accessToken, user }),
  setUser: (user) => set({ user }),
  clear: () => set({ status: 'anonymous', accessToken: null, user: null }),
}));

/** Trang chủ theo vai trò. Giáo viên kiêm quản trị → khu giảng dạy. */
export function homeFor(user: SessionUser | null): string {
  if (!user) return '/login';
  if (user.mustChangePassword) return '/change-password';
  if (user.roles.includes('TEACHER')) return START_PAGES.find((p) => p.href === user.startPage)?.href ?? '/teacher';
  if (user.roles.includes('SYSTEM_ADMIN')) return '/admin';
  if (user.roles.includes('OFFICE')) return '/office';
  if (user.roles.includes('STUDENT')) return '/student';
  return '/login';
}
