import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type ResourceType = 'PDF' | 'DOCX' | 'PPTX' | 'IMAGE' | 'VIDEO' | 'SCRATCH' | 'LINK' | 'PRACTICE' | 'OTHER' | 'LESSON';

export interface LibFileMeta {
  name: string;
  size: number;
  mime: string;
}

export interface LibResource {
  id: string;
  title: string;
  description: string | null;
  type: ResourceType;
  url: string | null;
  lessonKey: string | null;
  gradeLevel: number | null;
  file: LibFileMeta | null;
  classes: { id: string; name: string; sharedAt: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface StudentLibItem {
  id: string;
  title: string;
  description: string | null;
  type: ResourceType;
  url: string | null;
  lessonKey: string | null;
  gradeLevel: number | null;
  file: LibFileMeta | null;
  className: string;
  sharedAt: string;
}

export type StudentLibAttachment = Omit<StudentLibItem, 'className' | 'sharedAt'>;
export interface StudentLibDetail extends StudentLibItem {
  teacherName: string | null;
  attachments: StudentLibAttachment[];
}

export const libKeys = {
  all: ['library'] as const,
  list: ['library', 'resources'] as const,
  student: ['student-library'] as const,
  studentDetail: (id: string) => ['student-library', id] as const,
};

export const useLibResources = () => useQuery({ queryKey: libKeys.list, queryFn: () => api<LibResource[]>('/library/resources') });
export const useStudentLibrary = () => useQuery({ queryKey: libKeys.student, queryFn: () => api<StudentLibItem[]>('/student/library') });
export const useStudentLibItem = (id: string) => useQuery({ queryKey: libKeys.studentDetail(id), queryFn: () => api<StudentLibDetail>(`/student/library/${id}`) });

function useDone() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: libKeys.all });
}

export interface NewResource {
  title: string;
  description?: string;
  url?: string;
  lessonKey?: string;
  gradeLevel?: number;
  file?: File | null;
}

export function useCreateResource() {
  const done = useDone();
  return useMutation({
    mutationFn: (v: NewResource) => {
      const form = new FormData();
      form.set('title', v.title);
      if (v.description) form.set('description', v.description);
      if (v.url && !v.file) form.set('url', v.url);
      if (v.lessonKey) form.set('lessonKey', v.lessonKey);
      if (v.gradeLevel) form.set('gradeLevel', String(v.gradeLevel));
      if (v.file) form.set('file', v.file);
      return api<LibResource>('/library/resources', { method: 'POST', form });
    },
    onSuccess: done,
  });
}

export function useUpdateResource() {
  const done = useDone();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; title?: string; description?: string | null; gradeLevel?: number | null }) => api<LibResource>(`/library/resources/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useDeleteResource() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api<void>(`/library/resources/${id}`, { method: 'DELETE' }), onSuccess: done });
}

export function useShareResource() {
  const done = useDone();
  return useMutation({
    mutationFn: ({ id, classIds, note }: { id: string; classIds: string[]; note?: string }) => api<LibResource>(`/library/resources/${id}/share`, { method: 'POST', body: { classIds, note } }),
    onSuccess: done,
  });
}

export function useShareLesson() {
  const done = useDone();
  return useMutation({
    mutationFn: ({ slug, classIds, note }: { slug: string; classIds: string[]; note?: string }) => api<LibResource>(`/library/lessons/${encodeURIComponent(slug)}/share`, { method: 'POST', body: { classIds, note } }),
    onSuccess: done,
  });
}

export function useUnshare() {
  const done = useDone();
  return useMutation({ mutationFn: ({ id, classId }: { id: string; classId: string }) => api<LibResource>(`/library/resources/${id}/classes/${classId}`, { method: 'DELETE' }), onSuccess: done });
}
