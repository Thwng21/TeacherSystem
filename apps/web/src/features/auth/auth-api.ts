import type { AuthResponse, RegisterResult, RegistrationInfo, SessionUser } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import { useSession } from './session-store';

function applySession(res: AuthResponse): AuthResponse {
  useSession.getState().setSession(res.accessToken, res.user);
  return res;
}

export const authApi = {
  loginTeacher: async (email: string, password: string) =>
    applySession(await api<AuthResponse>('/auth/login/teacher', { method: 'POST', body: { email, password } })),

  loginStaff: async (email: string, password: string) =>
    applySession(await api<AuthResponse>('/auth/login/staff', { method: 'POST', body: { email, password } })),

  loginAdmin: async (email: string, password: string) =>
    applySession(await api<AuthResponse>('/auth/login/admin', { method: 'POST', body: { email, password } })),

  adminRegistration: () => api<{ enabled: boolean }>('/auth/admin-registration'),

  registerAdmin: async (body: { fullName: string; email: string; password: string; setupKey: string }) =>
    applySession(await api<AuthResponse>('/auth/register/admin', { method: 'POST', body })),

  loginStudent: async (studentCode: string, password: string) =>
    applySession(await api<AuthResponse>('/auth/login/student', { method: 'POST', body: { studentCode, password } })),

  changePassword: async (currentPassword: string, newPassword: string) =>
    applySession(await api<AuthResponse>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } })),

  registrationInfo: () => api<RegistrationInfo>('/auth/registration'),

  registerTeacher: async (body: { fullName: string; email: string; password: string }) => {
    const res = await api<RegisterResult>('/auth/register/teacher', { method: 'POST', body });
    if (!res.pending) applySession(res);
    return res;
  },

  forgotPassword: (email: string) => api<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email } }),

  resetPassword: (token: string, newPassword: string) => api<void>('/auth/reset-password', { method: 'POST', body: { token, newPassword } }),

  logout: async () => {
    try {
      await api<void>('/auth/logout', { method: 'POST' });
    } finally {
      useSession.getState().clear();
    }
  },

  logoutAll: async () => {
    await api<void>('/auth/logout-all', { method: 'POST' });
    useSession.getState().clear();
  },

  changeEmail: async (email: string, currentPassword: string) => {
    const user = await api<SessionUser>('/users/me/email', { method: 'PATCH', body: { email, currentPassword } });
    useSession.getState().setUser(user);
    return user;
  },

  updateProfile: async (data: Partial<Pick<SessionUser, 'fullName' | 'displayName' | 'title' | 'schoolName'>> & { bio?: string; phone?: string }) => {
    const user = await api<SessionUser>('/users/me/profile', { method: 'PATCH', body: data });
    useSession.getState().setUser(user);
    return user;
  },
};
