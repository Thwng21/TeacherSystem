import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

/** Các chức năng ở bàn làm việc của giáo vụ: dạy thay, đơn nghỉ, sổ văn bản, thu hồ sơ, chuyển đi chuyển đến */

export type LeaveKind = 'SICK' | 'PERSONAL' | 'DUTY' | 'MATERNITY' | 'OTHER';
export const LEAVE_KINDS: Record<LeaveKind, string> = { SICK: 'Ốm', PERSONAL: 'Việc riêng', DUTY: 'Đi công tác, tập huấn', MATERNITY: 'Thai sản', OTHER: 'Lý do khác' };

export interface TeacherLeave {
  id: string;
  teacherId: string;
  teacher: string;
  phone: string | null;
  kind: LeaveKind;
  fromDate: string;
  toDate: string;
  periods: number[];
  reason: string;
  lessons: number;
}

export interface Candidate {
  id: string;
  name: string;
  phone: string | null;
  busy: string | null;
  sameSubject: boolean;
  knowsClass: boolean;
  covered: number;
  planned: boolean;
}

export interface CoverLesson {
  id: string;
  classId: string;
  className: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  room: string | null;
  teacherId: string;
  teacher: string;
  off: boolean;
  cover: { substituteId: string | null; name: string | null; phone: string | null; note: string; problem: string | null } | null;
  candidates: Candidate[];
}

export interface CoverDay {
  date: string;
  today: string;
  leaves: TeacherLeave[];
  lessons: CoverLesson[];
  teachers: { id: string; name: string }[];
  periods: number[];
}

export interface CoverSummary {
  teachers: { teacherId: string; name: string; missed: number; days: number; taught: number }[];
  detail: { date: string; period: number; className: string; subject: string; teacher: string; cover: string; note: string }[];
  open: number;
  self: number;
}

export interface StudentLeave {
  id: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  className: string;
  fromDate: string;
  toDate: string;
  periods: number[];
  reason: string;
  reportedBy: string;
  guardian: { name: string; phone: string } | null;
  unexcused: number;
  present: number;
}

export type MoveKind = 'OUT' | 'DROP' | 'IN';
export const MOVE_KINDS: Record<MoveKind, string> = { OUT: 'Chuyển trường', DROP: 'Thôi học', IN: 'Chuyển đến' };

export interface StudentMove {
  id: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  kind: MoveKind;
  date: string;
  place: string;
  reason: string;
  className: string;
  returnedOn: string | null;
}

export type Book = 'IN' | 'OUT' | 'PAPER';
export interface OfficeDoc {
  id: string;
  kind: Book;
  number: number;
  suffix: string;
  date: string;
  code: string;
  signedOn: string | null;
  party: string;
  title: string;
  handler: string;
  dueDate: string | null;
  doneOn: string | null;
  voided: boolean;
  note: string;
}

export interface DocList {
  today: string;
  next: number;
  items: OfficeDoc[];
  due: (OfficeDoc & { year: number })[];
}

export interface CollectionItem {
  id: string;
  name: string;
}

export interface CollectionRow {
  id: string;
  title: string;
  items: CollectionItem[];
  classIds: string[];
  dueDate: string | null;
  closed: boolean;
  students: number;
  complete: number;
}

export type MarkState = 'DONE' | 'EXEMPT';
export interface CollectionDetail {
  id: string;
  title: string;
  items: CollectionItem[];
  classIds: string[];
  dueDate: string | null;
  closed: boolean;
  today: string;
  students: { id: string; studentCode: string; fullName: string; classId: string; className: string; guardian: { name: string; phone: string } | null; marks: Record<string, MarkState> }[];
}

export interface Range {
  from: string;
  to: string;
}

const rangeOk = (q: Range) => !!q.from && !!q.to;

export const useCoverDay = (date: string) => useQuery({ queryKey: ['office', 'cover', 'day', date], queryFn: () => api<CoverDay>('/office/cover', { query: { date } }), placeholderData: keepPreviousData, enabled: !!date });
export const useCoverUpcoming = () => useQuery({ queryKey: ['office', 'cover', 'upcoming'], queryFn: () => api<(TeacherLeave & { open: number; openDays: string[] })[]>('/office/cover/upcoming') });
export const useCoverSummary = (q: Range) => useQuery({ queryKey: ['office', 'cover', 'summary', q], queryFn: () => api<CoverSummary>('/office/cover/summary', { query: { ...q } }), placeholderData: keepPreviousData, enabled: rangeOk(q) });
export const useStudentLeaves = (q: Range & { classId?: string }) => useQuery({ queryKey: ['office', 'student-leaves', q], queryFn: () => api<{ today: string; items: StudentLeave[] }>('/office/student-leaves', { query: { ...q } }), placeholderData: keepPreviousData, enabled: rangeOk(q) });
export const useMoves = (q: Range) => useQuery({ queryKey: ['office', 'moves', q], queryFn: () => api<StudentMove[]>('/office/moves', { query: { ...q } }), placeholderData: keepPreviousData, enabled: rangeOk(q) });
export const useDocs = (kind: Book, year: number) => useQuery({ queryKey: ['office', 'documents', kind, year], queryFn: () => api<DocList>('/office/documents', { query: { kind, year } }), placeholderData: keepPreviousData });
export const useCollections = () => useQuery({ queryKey: ['office', 'collections'], queryFn: () => api<CollectionRow[]>('/office/collections') });
export const collectionKey = (id: string) => ['office', 'collections', id] as const;
export const useCollection = (id: string) => useQuery({ queryKey: collectionKey(id), queryFn: () => api<CollectionDetail>(`/office/collections/${id}`) });

/** Mọi thao tác ghi ở đây đều làm mới dữ liệu giáo vụ; rời trường hay nhận lại còn đổi danh sách lớp, học sinh. */
export function useDesk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown }) => api<Record<string, unknown>>(`/office${path}`, { method, body }),
    onSettled: (_d, _e, v) => (v.path.startsWith('/moves') ? qc.invalidateQueries() : qc.invalidateQueries({ queryKey: ['office'] })),
  });
}
