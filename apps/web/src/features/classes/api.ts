import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Paginated, StudentCredential } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { Guardian, AcademicYear, ClassDetail, ClassItem, EnrollResult, ImportResponse, MembershipStatus, RosterRow, TeacherOption } from '@/types/api';

export const classKeys = {
  all: ['classes'] as const,
  list: (q: object) => ['classes', 'list', q] as const,
  detail: (id: string) => ['classes', id] as const,
  roster: (id: string, status: MembershipStatus) => ['classes', id, 'roster', status] as const,
};

export function useAcademicYears(schoolId?: string) {
  return useQuery({
    queryKey: ['academic-years', schoolId ?? 'mine'],
    queryFn: () => api<AcademicYear[]>('/academic-years', { query: { schoolId } }),
  });
}

export function useClasses(q: { academicYearId?: string; gradeLevel?: number; search?: string; page?: number; pageSize?: number } = {}) {
  return useQuery({
    queryKey: classKeys.list(q),
    queryFn: () => api<Paginated<ClassItem>>('/classes', { query: { pageSize: 100, ...q } }),
    placeholderData: keepPreviousData,
  });
}

export function useClass(id: string) {
  return useQuery({ queryKey: classKeys.detail(id), queryFn: () => api<ClassDetail>(`/classes/${id}`) });
}

export function useRoster(id: string, status: MembershipStatus = 'ACTIVE') {
  return useQuery({
    queryKey: classKeys.roster(id, status),
    queryFn: () => api<RosterRow[]>(`/classes/${id}/students`, { query: { status } }),
  });
}

export function useTeachers(enabled = true) {
  return useQuery({ queryKey: ['teachers'], queryFn: () => api<TeacherOption[]>('/teachers'), enabled });
}

function useInvalidateClasses() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: classKeys.all });
    void qc.invalidateQueries({ queryKey: ['students'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useCreateClass() {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (body: { academicYearId: string; name: string; gradeLevel: number; termId?: string | null; room?: string; description?: string }) =>
      api<ClassItem>('/classes', { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUpdateClass(id: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (body: { name?: string; termId?: string | null; room?: string; description?: string }) => api<ClassDetail>(`/classes/${id}`, { method: 'PATCH', body }),
    onSuccess: invalidate,
  });
}

export function useAddStudent(classId: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (body: { fullName: string; dateOfBirth?: string; gender?: string; studentCode?: string; contact?: { guardians: Guardian[] } }) =>
      api<EnrollResult>(`/classes/${classId}/students`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useImportStudents(classId: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: ({ file, dryRun }: { file: File; dryRun: boolean }) => {
      const form = new FormData();
      form.append('file', file);
      return api<ImportResponse>(`/classes/${classId}/students/import`, { method: 'POST', form, query: { dryRun } });
    },
    onSuccess: (data) => {
      if (!data.dryRun) invalidate();
    },
  });
}

export function useIssueCredentials(classId: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (body: { studentIds?: string[]; onlyNeverLoggedIn?: boolean }) =>
      api<{ credentials: StudentCredential[] }>(`/classes/${classId}/credentials`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useAssignTeacher(classId: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (body: { teacherId: string; role: 'SUBJECT_TEACHER' | 'HOMEROOM_TEACHER' }) =>
      api(`/classes/${classId}/teachers`, { method: 'POST', body }),
    onSuccess: invalidate,
  });
}

export function useUnassignTeacher(classId: string) {
  const invalidate = useInvalidateClasses();
  return useMutation({
    mutationFn: (teacherClassId: string) => api<void>(`/classes/${classId}/teachers/${teacherClassId}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });
}
