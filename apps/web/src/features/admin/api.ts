import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Paginated, SessionUser } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { AcademicYear, AdminUser, AuditItem, School } from '@/types/api';

export function useAdminUsers(q: { page: number; role?: string; status?: string; search?: string }) {
  return useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () => api<Paginated<AdminUser>>('/users', { query: { ...q, pageSize: 25 } }),
    placeholderData: keepPreviousData,
  });
}

export function useSchools() {
  return useQuery({ queryKey: ['schools'], queryFn: () => api<School[]>('/schools') });
}

export function useAuditLogs(q: { page: number; action?: string }) {
  return useQuery({
    queryKey: ['admin', 'audit', q],
    queryFn: () => api<Paginated<AuditItem>>('/audit-logs', { query: { ...q, pageSize: 30 } }),
    placeholderData: keepPreviousData,
  });
}

export function useCreateTeacher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; fullName: string; password: string; schoolId: string; makeAdmin: boolean }) =>
      api<SessionUser>('/users/teachers', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export function useSetUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) => api(`/users/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export type DeletionPreview = {
  id: string;
  fullName: string | null;
  login: string | null;
  roles: string[];
  soleClasses: { id: string; name: string; students: number }[];
  sharedClasses: number;
  classOnlyStudents: number;
  counts: { assignments: number; questions: number; lessonPlans: number; practices: number; resources: number; files: number; submissions: number; attendance: number };
};

export function useDeletionPreview(id: string | null) {
  return useQuery({
    queryKey: ['admin', 'deletion-preview', id],
    queryFn: () => api<DeletionPreview>(`/users/${id}/deletion-preview`),
    enabled: !!id,
    retry: false,
    gcTime: 0,
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; confirm: string; deleteClasses: boolean; deleteStudents: boolean }) =>
      api<{ deleted: number; classes: number; files: number }>(`/users/${id}`, { method: 'DELETE', body }),
    onSuccess: () => qc.invalidateQueries(),
  });
}

export function useCreateSchool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; name: string; address?: string }) => api<School>('/schools', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['schools'] }),
  });
}

export function useCreateAcademicYear() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      schoolId: string;
      name: string;
      startDate: string;
      endDate: string;
      isCurrent: boolean;
      terms: { name: string; order: number; startDate: string; endDate: string }[];
    }) => api<AcademicYear>('/academic-years', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['academic-years'] }),
  });
}

export function useSetCurrentYear() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<AcademicYear>(`/academic-years/${id}/set-current`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['academic-years'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}
