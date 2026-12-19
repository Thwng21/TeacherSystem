/** Kiểu dữ liệu phản hồi API cho Thời khóa biểu và Trò chơi học tập. */
import type { GameData, GameResult, GameTemplate } from '@teacheros/shared';
import type { TimetableStatus } from './api';

// ───────────────────────── Thời khóa biểu ─────────────────────────

export interface TimetableLesson {
  id: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  room: string | null;
  subject: string;
  status: TimetableStatus;
  note: string | null;
  seriesId: string | null;
  /** Màu ô do giáo viên chọn (#rrggbb); null = màu theo lớp */
  color: string | null;
  /** Màu chữ tên lớp; null = mặc định */
  labelColor: string | null;
  class: { id: string; name: string; gradeLevel: number; room: string | null };
  term: { id: string; name: string } | null;
  rescheduledFrom: { id: string; date: string; period: number } | null;
  rescheduledTo: { id: string; date: string; period: number } | null;
  curriculumLesson: { id: string; title: string } | null;
  lessonPlan: { id: string; title: string } | null;
}

export type CalendarEventType = 'PERSONAL' | 'MEETING' | 'OBSERVATION' | 'EXAM' | 'LEAVE' | 'OTHER';

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  title: string;
  description: string | null;
  location: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  /** Màu do giáo viên chọn (#RRGGBB); null = màu theo loại sự kiện */
  color: string | null;
  class: { id: string; name: string } | null;
}

export interface TimetableWeek {
  lessons: TimetableLesson[];
  events: CalendarEventItem[];
}

export interface StudentLesson {
  id: string;
  date: string;
  period: number;
  startTime: string;
  endTime: string;
  room: string | null;
  subject: string;
  status: TimetableStatus;
  class: { id: string; name: string };
  teacherName: string;
  curriculumLesson: { title: string } | null;
}

export interface CreateLessonResult {
  created: number;
  seriesId: string | null;
  skipped: { date: string; className: string }[];
}

// ───────────────────────── Trò chơi học tập ─────────────────────────

export type GameStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';

export interface GameListItem {
  id: string;
  title: string;
  description: string | null;
  template: GameTemplate;
  status: GameStatus;
  itemCount: number;
  classes: { id: string; name: string; dueAt: string | null }[];
  plays: number;
  players: number;
  updatedAt: string;
}

export interface GameDetail {
  id: string;
  title: string;
  description: string | null;
  template: GameTemplate;
  data: GameData;
  status: GameStatus;
  maxAttempts: number;
  showAnswers: boolean;
  /** studentIds rỗng = giao cả lớp; có phần tử = chỉ giao các em đó */
  classes: { id: string; name: string; gradeLevel: number; dueAt: string | null; allowLate: boolean; studentIds?: string[] }[];
  createdAt: string;
  updatedAt: string;
}

export interface GameResults {
  classes: {
    classId: string;
    className: string;
    dueAt: string | null;
    summary: { total: number; played: number; average: number | null };
    students: {
      studentId: string;
      studentNumber: number | null;
      studentCode: string;
      fullName: string;
      attempts: number;
      bestScore: number | null;
      lastPlayedAt: string | null;
      totalSeconds: number;
      late: boolean;
    }[];
  }[];
  items: { index: number; expected: string; seen: number; correctRate: number | null }[];
}

export interface StudentGameItem {
  id: string;
  title: string;
  description: string | null;
  template: GameTemplate;
  itemCount: number;
  className: string;
  dueAt: string | null;
  overdue: boolean;
  closed: boolean;
  maxAttempts: number;
  attempts: number;
  bestScore: number | null;
}

export interface StudentGameDetail {
  id: string;
  title: string;
  description: string | null;
  template: GameTemplate;
  data: GameData;
  className: string;
  dueAt: string | null;
  closed: boolean;
  maxAttempts: number;
  showAnswers: boolean;
  attempts: { attemptNo: number; autoScore: number; submittedAt: string; durationSeconds: number | null }[];
}

export type SubmitGameResponse = GameResult & { showAnswers: boolean };
