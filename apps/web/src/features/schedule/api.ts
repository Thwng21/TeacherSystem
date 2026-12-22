import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_BELL, type BellSchedule } from '@teacheros/shared';
import { api } from '@/lib/api-client';
import type { TimetableStatus } from '@/types/api';
import type { CalendarEventItem, CalendarEventType, CreateLessonResult, StudentLesson, TimetableLesson, TimetableWeek } from '@/types/teaching';

export const scheduleKeys = {
  all: ['timetable'] as const,
  week: (from: string, to: string) => ['timetable', from, to] as const,
  student: (from: string, to: string) => ['timetable', 'student', from, to] as const,
};

export function useTimetable(from: string, to: string) {
  return useQuery({
    queryKey: scheduleKeys.week(from, to),
    queryFn: () => api<TimetableWeek>('/timetable', { query: { from, to } }),
    placeholderData: keepPreviousData,
  });
}

export function useStudentTimetable(from: string, to: string) {
  return useQuery({
    queryKey: scheduleKeys.student(from, to),
    queryFn: () => api<{ lessons: StudentLesson[] }>('/timetable/student', { query: { from, to } }),
    placeholderData: keepPreviousData,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: scheduleKeys.all });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
    void qc.invalidateQueries({ queryKey: ['journal'] });
  };
}

export interface CreateLessonInput {
  classId: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  subject?: string;
  room?: string;
  note?: string;
  repeatWeekly?: boolean;
  repeatUntil?: string;
  status?: 'SCHEDULED' | 'MAKEUP';
}

export function useCreateLesson() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateLessonInput) => api<CreateLessonResult>('/timetable', { method: 'POST', body }),
    onSuccess: done,
  });
}

export interface UpdateLessonInput {
  scope?: 'ONE' | 'FOLLOWING';
  date?: string;
  period?: number;
  startTime?: string;
  endTime?: string;
  classId?: string;
  subject?: string;
  room?: string | null;
  note?: string | null;
  status?: TimetableStatus;
  curriculumLessonId?: string | null;
  lessonPlanId?: string | null;
  color?: string | null;
  labelColor?: string | null;
}

export type BulkLessonInput = Pick<UpdateLessonInput, 'startTime' | 'endTime' | 'subject' | 'room' | 'note' | 'status' | 'color' | 'labelColor'>;

export function useBulkUpdateLessons() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: BulkLessonInput & { ids: string[] }) =>
      api<{ updated: number; skipped: number; skippedStatus: number }>('/timetable/bulk', { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useBulkDeleteLessons() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (ids: string[]) => api<{ deleted: number }>('/timetable/bulk-delete', { method: 'POST', body: { ids } }),
    onSuccess: done,
  });
}

export function useUpdateLesson() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateLessonInput & { id: string }) => api<TimetableLesson | { updated: number }>(`/timetable/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useMoveLesson() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; date: string; period: number; scope?: 'ONE' | 'FOLLOWING'; swap?: boolean }) =>
      api<{ moved: number }>(`/timetable/${id}/move`, { method: 'POST', body }),
    onSuccess: done,
  });
}

export function useRescheduleLesson() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; date: string; period: number; startTime: string; endTime: string; room?: string; note?: string }) =>
      api<TimetableLesson>(`/timetable/${id}/reschedule`, { method: 'POST', body }),
    onSuccess: done,
  });
}

export function useDeleteLesson() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ id, scope }: { id: string; scope: 'ONE' | 'FOLLOWING' | 'SERIES' }) =>
      api<{ deleted: number }>(`/timetable/${id}`, { method: 'DELETE', query: { scope } }),
    onSuccess: done,
  });
}

export interface CreateEventInput {
  type: CalendarEventType;
  title: string;
  description?: string;
  location?: string;
  classId?: string;
  startAt: string;
  endAt: string;
  allDay?: boolean;
  color?: string | null;
}

export function useUpdateEvent() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<CreateEventInput> & { id: string }) => api<CalendarEventItem>(`/timetable/events/${id}`, { method: 'PATCH', body }),
    onSuccess: done,
  });
}

export function useCreateEvent() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (body: CreateEventInput) => api<CalendarEventItem>('/timetable/events', { method: 'POST', body }),
    onSuccess: done,
  });
}

export function useDeleteEvent() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/timetable/events/${id}`, { method: 'DELETE' }),
    onSuccess: done,
  });
}

const bellKey = ['bell-schedule'] as const;

/** Khung giờ riêng của giáo viên (buổi, số tiết, giờ từng tiết). Chưa tải xong → khung mặc định. */
export function useBellSchedule(): BellSchedule {
  const q = useQuery({
    queryKey: bellKey,
    queryFn: () => api<BellSchedule>('/timetable/bell'),
    staleTime: 10 * 60_000,
  });
  return q.data ?? DEFAULT_BELL;
}

export function useSaveBellSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BellSchedule) => api<BellSchedule>('/timetable/bell', { method: 'PUT', body }),
    onSuccess: (data) => qc.setQueryData(bellKey, data),
  });
}
