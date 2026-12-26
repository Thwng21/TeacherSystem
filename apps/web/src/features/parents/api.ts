import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssessmentKind } from '@teacheros/shared';
import type { ConductBook } from '@/features/conduct/api';
import { api } from '@/lib/api-client';

export interface ParentLink {
  id: string;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
  viewCount: number;
  lastViewedAt: string | null;
  message: string | null;
}

export interface ParentStudent {
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  link: ParentLink | null;
}

export interface NewLinks {
  expiresAt: string;
  links: { studentId: string; token: string; fullName: string; studentCode: string }[];
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'EXCUSED_ABSENT' | 'UNEXCUSED_ABSENT' | 'OTHER';

export interface GradeCell {
  score: number | null;
  absent: boolean;
}
export interface GradeTable {
  className: string;
  subject: string;
  teacher: string;
  rows: { name: string | null; tx: GradeCell[]; gk: GradeCell[]; ck: GradeCell[]; average: number | null; complete: boolean }[];
  year: number | null;
}

export interface ParentView {
  student: { fullName: string };
  classes: { name: string; year: string }[];
  teacher: string;
  /** Có khi giáo viên cho hiện; máy chủ bản cũ không gửi */
  phone?: string;
  school: string;
  message: string | null;
  expiresAt: string;
  attendance: {
    counts: Record<AttendanceStatus, number>;
    rate: number | null;
    issues: { date: string; status: AttendanceStatus; note: string | null; className: string; period: number | null; subject: string | null }[];
  };
  /** Thiếu khi máy chủ còn bản cũ */
  gradeTables?: GradeTable[];
  grades: { column?: string | null; title: string; kind: AssessmentKind | null; className: string; score: number | null; absent: boolean; totalPoints: number; comment: string | null; returnedAt: string | null }[];
  work: { title: string; className: string; kind: AssessmentKind | null; dueAt: string | null; overdue: boolean; closed: boolean; inProgress: boolean }[];
  conduct: Omit<ConductBook, 'records'> & { records: Omit<ConductBook['records'][number], 'id'>[] };
  lessons: { id: string; date: string; period: number | null; startTime: string; endTime: string; subject: string; room: string | null; status: string; class: string }[];
  news: { id: string; title: string; body: string | null; createdAt: string }[];
}

export const useParentLinks = (classId: string | undefined) =>
  useQuery({ queryKey: ['parents', classId], queryFn: () => api<{ school?: string; students: ParentStudent[] }>(`/parents/classes/${classId}`), enabled: !!classId, placeholderData: keepPreviousData });

function useDone() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ['parents'] });
}

export function useSetSchool(classId: string) {
  const done = useDone();
  return useMutation({ mutationFn: (body: { name: string; all: boolean }) => api<{ school: string }>(`/parents/classes/${classId}/school`, { method: 'PUT', body }), onSuccess: done });
}

export function useCreateLinks(classId: string) {
  const done = useDone();
  return useMutation({ mutationFn: (body: { studentIds: string[]; days: number; message?: string }) => api<NewLinks>('/parents/links', { method: 'POST', body: { classId, ...body } }), onSuccess: done });
}

export function useUpdateLink() {
  const done = useDone();
  return useMutation({ mutationFn: ({ id, ...body }: { id: string; message?: string | null; days?: number }) => api(`/parents/links/${id}`, { method: 'PATCH', body }), onSuccess: done });
}

export function useRevokeLink() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api(`/parents/links/${id}`, { method: 'DELETE' }), onSuccess: done });
}

export function useRevokeAll(classId: string) {
  const done = useDone();
  return useMutation({ mutationFn: () => api(`/parents/classes/${classId}/links`, { method: 'DELETE' }), onSuccess: done });
}

/** Mã nằm sau dấu # nên trình duyệt không gửi nó lên máy chủ web. */
export const parentUrl = (token: string) => `${window.location.origin}/phu-huynh#${token}`;
