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
  guardians: Guardian[];
}

export interface OfficeDay {
  date: string;
  today: string;
  lessons: OfficeLesson[];
  absences: OfficeAbsence[];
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
