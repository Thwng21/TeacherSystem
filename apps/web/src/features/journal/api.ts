import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export type Rating = 'A' | 'B' | 'C' | 'D';

export interface JournalNote {
  studentId: string;
  note: string;
  fullName: string;
}

export interface JournalContent {
  contentTaught: string;
  observations: string | null;
  issues: string | null;
  nextSteps: string | null;
  homework: string | null;
  rating: Rating | null;
  studentNotes: JournalNote[];
  updatedAt: string;
}

export interface JournalLesson {
  id: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  room: string | null;
  status: string;
  class: { id: string; name: string };
  topic: string | null;
  past: boolean;
  attendance: { total: number; present: number } | null;
  journal: JournalContent | null;
}

export interface JournalList {
  lessons: JournalLesson[];
  stats: { past: number; written: number; missing: number; byRating: Record<Rating, number> };
}

export interface JournalDetail {
  id: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  subject: string;
  status: string;
  class: { id: string; name: string; gradeLevel: number };
  future: boolean;
  /** room, note, curriculumLesson: thiếu khi máy chủ còn bản cũ */
  room?: string | null;
  note?: string | null;
  topic: string | null;
  curriculumLesson?: { id: string; title: string; objectives: string | null } | null;
  lessonPlan: { id: string; title: string } | null;
  suggestion: string;
  previous: { date: string; period: number; contentTaught: string; homework: string | null; nextSteps: string | null; studentNotes?: JournalNote[] } | null;
  attendance: { total: number; present: number; late: string[]; absent: string[] } | null;
  roster: { id: string; number: number | null; fullName: string }[];
  journal: JournalContent | null;
}

export interface LessonBoard {
  day: { id: string; period: number; startTime: string; endTime: string; className: string; written: boolean }[];
  oral: { studentId: string; fullName: string; score: number }[];
  work: { id: string; title: string; practiceId: string | null; game: boolean; dueAt: string | null; total: number; missing: { studentId: string; fullName: string }[] }[];
  draft: { observations: string; issues: string; homework: string; studentNotes: JournalNote[] };
}

export interface JournalInput {
  contentTaught: string;
  observations: string;
  issues: string;
  nextSteps: string;
  homework: string;
  rating: Rating | null;
  studentNotes: { studentId: string; note: string }[];
}

export const useJournal = (from: string, to: string, classId?: string) =>
  useQuery({
    queryKey: ['journal', 'list', from, to, classId ?? null],
    queryFn: () => api<JournalList>('/journal', { query: { from, to, classId } }),
    placeholderData: keepPreviousData,
    enabled: !!from && !!to && from <= to,
  });

export const useJournalEntry = (id: string | null) =>
  useQuery({ queryKey: ['journal', 'entry', id], queryFn: () => api<JournalDetail>(`/journal/entries/${id}`), enabled: !!id, refetchOnWindowFocus: false });

/** Diễn biến của tiết, luôn tải mới vì điểm danh, điểm miệng, nề nếp thay đổi ở các trang khác. */
export const useLessonBoard = (id: string | null) =>
  useQuery({ queryKey: ['journal', 'board', id], queryFn: () => api<LessonBoard>(`/journal/entries/${id}/board`), enabled: !!id, staleTime: 0, retry: 1 });

export const useStudentNotes = (studentId: string) =>
  useQuery({
    queryKey: ['journal', 'student', studentId],
    queryFn: () => api<{ entryId: string; date: string; period: number; subject: string; className: string; note: string }[]>(`/journal/students/${studentId}`),
  });

function useDone() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['journal'] });
    void qc.invalidateQueries({ queryKey: ['timetable'] });
  };
}

export function useSaveJournal() {
  const done = useDone();
  return useMutation({ mutationFn: ({ id, ...body }: JournalInput & { id: string }) => api<JournalDetail>(`/journal/entries/${id}`, { method: 'PUT', body }), onSuccess: done });
}

export function useDeleteJournal() {
  const done = useDone();
  return useMutation({ mutationFn: (id: string) => api<void>(`/journal/entries/${id}`, { method: 'DELETE' }), onSuccess: done });
}
