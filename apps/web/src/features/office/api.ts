import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Guardian } from '@/types/api';

export type LessonState = 'OFF' | 'UPCOMING' | 'MISSING' | 'OPEN' | 'DONE';

export interface OfficeLesson {
  id: string;
  classId: string;
  className: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  room: string | null;
  teacher: string;
  teacherPhone: string | null;
  /** Người dạy thay; '' = lớp tự học; null = dạy bình thường */
  cover: string | null;
  state: LessonState;
}

export interface OfficeAbsence {
  studentId: string;
  studentCode: string;
  fullName: string;
  classId: string;
  className: string;
  periods: number[];
  unexcused: boolean;
  note: string | null;
  /** Lý do trong đơn xin nghỉ đã nhận */
  leave: string | null;
  guardians: Guardian[];
}

export interface OfficeDay {
  date: string;
  today: string;
  lessons: OfficeLesson[];
  absences: OfficeAbsence[];
  /** Số em có đơn xin nghỉ hôm đó */
  leaves: number;
}

export function useOfficeDay(date: string) {
  return useQuery({
    queryKey: ['office', 'day', date],
    queryFn: () => api<OfficeDay>('/office/day', { query: { date: date || undefined } }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

export function useCreateOfficeStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; fullName: string; password: string; schoolId: string }) => api('/office/staff', { method: 'POST', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export interface OfficeWeek {
  from: string;
  entries: { id: string; date: string; period: number; startTime: string; endTime: string; subject: string; room: string | null; classId: string; teacherId: string; off: boolean }[];
  clashes: { kind: 'CLASS' | 'ROOM'; a: string; b: string }[];
  teachers: { id: string; name: string; phone: string | null }[];
  classes: { id: string; name: string }[];
}

export function useOfficeWeek(from: string) {
  return useQuery({ queryKey: ['office', 'week', from], queryFn: () => api<OfficeWeek>('/office/timetable', { query: { from } }), placeholderData: keepPreviousData });
}

export interface OfficeAbsences {
  students: { studentId: string; studentCode: string; fullName: string; classId: string; className: string; excused: number; unexcused: number; late: number; days: number; guardian: { name: string; phone: string } | null }[];
  classes: { classId: string; className: string; sessions: number; marked: number; absent: number }[];
}

export function useOfficeAbsences(q: { from: string; to: string; classId?: string }) {
  return useQuery({ queryKey: ['office', 'absences', q], queryFn: () => api<OfficeAbsences>('/office/absences', { query: q }), placeholderData: keepPreviousData, enabled: !!q.from && !!q.to });
}

export interface RegisterStudent {
  id: string;
  studentCode: string;
  fullName: string;
  classId: string;
  className: string;
  gradeLevel: number;
  dateOfBirth: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  address: string | null;
  hasPhone: boolean;
  guardian: { relation: string; name: string } | null;
}

export interface OfficeRegister {
  school: { name: string; address: string | null };
  year: string | null;
  students: RegisterStudent[];
}

export function useOfficeRegister() {
  return useQuery({ queryKey: ['office', 'register'], queryFn: () => api<OfficeRegister>('/office/register') });
}

export function useAnnounce() {
  return useMutation({
    mutationFn: (body: { title: string; body: string; to: 'TEACHERS' | 'CLASSES'; ids: string[] }) => api<{ sent: number }>('/office/announce', { method: 'POST', body }),
  });
}
