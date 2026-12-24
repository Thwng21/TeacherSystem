import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Paginated, StudentCredential } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { Guardian, StudentDetail, StudentListItem } from '@/types/api';

export interface StudentsQuery {
  page: number;
  search?: string;
  classId?: string;
  accountStatus?: 'ACTIVE' | 'INACTIVE';
}

export function useStudents(q: StudentsQuery) {
  return useQuery({
    queryKey: ['students', 'list', q],
    queryFn: () => api<Paginated<StudentListItem>>('/students', { query: { ...q, pageSize: 25, sortOrder: 'asc' } }),
    placeholderData: keepPreviousData,
  });
}

export function useStudent(id: string) {
  return useQuery({ queryKey: ['students', id], queryFn: () => api<StudentDetail>(`/students/${id}`) });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['students'] });
    void qc.invalidateQueries({ queryKey: ['classes'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useUpdateStudent(id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { fullName?: string; dateOfBirth?: string | null; gender?: string | null; contact?: { phone?: string; address?: string; note?: string; guardians?: Guardian[] } }) =>
      api<StudentDetail>(`/students/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useResetStudentPassword() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api<StudentCredential>(`/students/${id}/reset-password`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useSetStudentStatus() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api<{ id: string; accountStatus: string }>(`/students/${id}/${active ? 'activate' : 'deactivate'}`, { method: 'POST' }),
    onSuccess: invalidate,
  });
}

export function useTransferStudent() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, fromClassId, toClassId }: { id: string; fromClassId: string; toClassId: string }) =>
      api<{ to: { id: string; name: string } }>(`/students/${id}/transfer`, { method: 'POST', body: { fromClassId, toClassId } }),
    onSuccess: invalidate,
  });
}
