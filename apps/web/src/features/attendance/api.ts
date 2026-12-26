import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'EXCUSED_ABSENT' | 'UNEXCUSED_ABSENT' | 'OTHER';

export const STATUS_INFO: Record<AttendanceStatus, { label: string; short: string; chip: string; solid: string }> = {
  PRESENT: { label: 'Có mặt', short: 'C', chip: 'bg-leaf-100 text-leaf-600', solid: 'bg-leaf-600 text-white border-leaf-600' },
  LATE: { label: 'Đi muộn', short: 'M', chip: 'bg-amber-100 text-amber-600', solid: 'bg-amber-600 text-white border-amber-600' },
  EXCUSED_ABSENT: { label: 'Vắng có phép', short: 'P', chip: 'bg-sky-100 text-sky-600', solid: 'bg-sky-600 text-white border-sky-600' },
  UNEXCUSED_ABSENT: { label: 'Vắng không phép', short: 'K', chip: 'bg-coral-100 text-coral-600', solid: 'bg-coral-600 text-white border-coral-600' },
  OTHER: { label: 'Khác', short: '?', chip: 'bg-ivory-200 text-muted', solid: 'bg-navy-700 text-white border-navy-700' },
};
export const STATUS_ORDER: AttendanceStatus[] = ['PRESENT', 'LATE', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT', 'OTHER'];

export interface AttendanceOverview {
  today: string;
  classes: {
    id: string;
    name: string;
    gradeLevel: number;
    students: number;
    sessions30: number;
    rate30: number | null;
    lastDate: string | null;
    today: { status: string; marked: number; absent: number } | null;
    lessonsToday: { id: string; period: number; startTime: string }[];
  }[];
}

export interface AttendanceDay {
  class: { id: string; name: string };
  date: string;
  timetableEntryId: string | null;
  lessons: { id: string; period: number; startTime: string; endTime: string; subject: string; status: string }[];
  session: { id: string; status: 'OPEN' | 'CLOSED' | 'FINALIZED'; mode: string; codeActive: boolean; finalizedAt: string | null; updatedAt: string } | null;
  students: {
    id: string;
    number: number | null;
    code: string;
    fullName: string;
    gender: string | null;
    status: AttendanceStatus | null;
    method: 'MANUAL' | 'QR' | null;
    checkedInAt: string | null;
    note: string | null;
    /** Đơn xin nghỉ đã báo giáo vụ; prefill = nghỉ đúng buổi/tiết đang điểm danh */
    leave: { reason: string; periods: number[]; prefill: boolean } | null;
  }[];
}

export interface AttendanceSummary {
  class: { id: string; name: string };
  sessions: { id: string; date: string; period: number | null; status: string; present: number; absent: number; total: number }[];
  students: {
    id: string;
    number: number | null;
    code: string;
    fullName: string;
    counts: Record<AttendanceStatus, number>;
    total: number;
    rate: number | null;
    marks: (AttendanceStatus | null)[];
  }[];
}

export interface StudentAttendance {
  counts: Record<AttendanceStatus, number>;
  rate: number | null;
  records: { id: string; date: string; className: string; period: number | null; status: AttendanceStatus; method: string; note: string | null }[];
}

export const useAttendanceOverview = () => useQuery({ queryKey: ['attendance', 'overview'], queryFn: () => api<AttendanceOverview>('/attendance') });

export const useAttendanceDay = (classId: string, date: string, entry?: string | null, live = false) =>
  useQuery({
    queryKey: ['attendance', 'day', classId, date, entry ?? null],
    queryFn: () => api<AttendanceDay>(`/attendance/classes/${classId}`, { query: { date, timetableEntryId: entry ?? undefined } }),
    refetchInterval: live ? 4000 : false,
  });

export const useAttendanceSummary = (classId: string, from?: string, to?: string) =>
  useQuery({
    queryKey: ['attendance', 'summary', classId, from ?? null, to ?? null],
    queryFn: () => api<AttendanceSummary>(`/attendance/classes/${classId}/summary`, { query: { from, to } }),
  });

export function useSaveAttendance(classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { date: string; timetableEntryId?: string; records: { studentId: string; status: AttendanceStatus; note?: string }[]; finalize?: boolean }) =>
      api<{ sessionId: string; status: string; changed: number }>(`/attendance/classes/${classId}`, { method: 'PUT', body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['attendance'] });
      void qc.invalidateQueries({ queryKey: ['journal'] });
    },
  });
}

export function useOpenCode(classId: string) {
  return useMutation({
    mutationFn: (body: { date: string; timetableEntryId?: string }) =>
      api<{ sessionId: string; code: string; expiresAt: string; ttlSeconds: number }>(`/attendance/classes/${classId}/code`, { method: 'POST', body }),
  });
}

export function useCloseCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api(`/attendance/sessions/${sessionId}/close-code`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance'] }),
  });
}

export const useStudentAttendance = () => useQuery({ queryKey: ['attendance', 'mine'], queryFn: () => api<StudentAttendance>('/student/attendance') });

export function useCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api<{ ok: boolean; already: boolean; className: string; status: AttendanceStatus }>('/student/attendance/checkin', { method: 'POST', body: { code } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['attendance', 'mine'] }),
  });
}
