/**
 * Chơi trực tiếp (thi đấu cả lớp cùng lúc): kiểu dữ liệu và luật xếp hạng dùng chung web ↔ api.
 *  - Giáo viên mở phòng cho một lớp → học sinh vào phòng chờ → giáo viên bấm bắt đầu.
 *  - Mỗi lần học sinh trả lời, trình duyệt gửi toàn bộ bài làm hiện tại; MÁY CHỦ tự chấm lại (gradeGame).
 *  - Hết giờ (hoặc cả phòng đã xong) → bảng vinh danh; kết quả ghi thành một lượt chơi của mỗi em.
 */
import type { GameTemplate } from './games';

export const LIVE_STATUSES = ['LOBBY', 'RUNNING', 'ENDED'] as const;
export type LiveStatus = (typeof LIVE_STATUSES)[number];

/** Thời lượng một trận (giây). */
export const LIVE_MIN_SECONDS = 30;
export const LIVE_MAX_SECONDS = 3600;
export const LIVE_DEFAULT_SECONDS = 300;
export const LIVE_DURATIONS = [60, 120, 180, 300, 420, 600, 900, 1200] as const;
/** Đếm ngược trước khi vào trận (giây). */
export const LIVE_COUNTDOWN_SECONDS = 3;

/** Thẻ ghi nhớ là tự luyện, không có đúng/sai để thi đấu. */
export const LIVE_TEMPLATES = ['QUIZ', 'TRUE_FALSE', 'MATCHING', 'MEMORY', 'SCRAMBLE', 'FILL_BLANK', 'ORDERING', 'BALLOONS', 'RAIN', 'WHACK', 'SPOT', 'TYPE_ANSWER', 'SORT', 'WORD_GUESS', 'SENTENCE'] as const;
export const isLiveTemplate = (t: string): boolean => (LIVE_TEMPLATES as readonly string[]).includes(t);

/**
 * Các mẫu "từng lượt": câu đã trả lời thì khóa lại (không gửi đè để đổi đáp án).
 * Mẫu nộp cả bài (Nối cặp, Điền chỗ trống) vẫn cho sửa đến lúc nộp.
 */
const LOCKED_TEMPLATES = ['QUIZ', 'TRUE_FALSE', 'SCRAMBLE', 'ORDERING', 'BALLOONS', 'RAIN', 'WHACK', 'SPOT', 'TYPE_ANSWER', 'SORT', 'SENTENCE'];

const filled = (v: unknown): boolean => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);

/** Ghép bài làm mới vào bài cũ theo luật khóa câu của từng mẫu. */
export function mergeLiveAnswers(template: GameTemplate, prev: unknown, next: unknown): unknown {
  if (!Array.isArray(next)) return next;
  if (!Array.isArray(prev)) return next;
  if (template === 'WORD_GUESS') {
    // Chữ đã đoán chỉ được nối thêm, không xoá đi đoán lại
    return next.map((v, i) => {
      const p = typeof prev[i] === 'string' ? (prev[i] as string) : '';
      const n = typeof v === 'string' ? v : '';
      return n.startsWith(p) ? n : p;
    });
  }
  if (!LOCKED_TEMPLATES.includes(template)) return next;
  const len = Math.max(prev.length, next.length);
  return Array.from({ length: len }, (_, i) => (filled(prev[i]) ? prev[i] : next[i]));
}

/** Số câu đã làm (để hiện tiến độ). */
export function countAnswered(answers: unknown): number {
  if (Array.isArray(answers)) return answers.filter((v) => (Array.isArray(v) ? v.some(filled) : filled(v))).length;
  if (answers && typeof answers === 'object' && 'matched' in answers) return Number((answers as { matched: unknown }).matched) || 0;
  return 0;
}

export interface LivePlayer {
  studentId: string;
  fullName: string;
  studentNumber: number | null;
  /** Câu đúng hiện tại / tổng số câu */
  correct: number;
  total: number;
  answered: number;
  /** Điểm thang 10 (máy chủ chấm) */
  score: number;
  /** Số giây kể từ lúc bắt đầu đến khi đạt số câu đúng hiện tại (dùng để phân hạng khi bằng điểm) */
  reachedSec: number | null;
  /** Đã làm xong toàn bộ */
  finished: boolean;
  online: boolean;
  rank: number;
}

export interface LiveState {
  id: string;
  gameId: string;
  title: string;
  template: GameTemplate;
  classId: string;
  className: string;
  status: LiveStatus;
  durationSeconds: number;
  /** ISO: lúc trận đấu bắt đầu thật (sau đếm ngược) */
  startsAt: string | null;
  endsAt: string | null;
  /** Đồng hồ máy chủ lúc gửi, để trình duyệt bù lệch giờ */
  serverNow: string;
  itemCount: number;
  /** Sĩ số lớp (số em có thể vào phòng) */
  rosterSize: number;
  players: LivePlayer[];
  /** Ghi kết quả vào sổ lượt chơi thành công chưa */
  saved: boolean;
}

/** Sự kiện trên luồng NDJSON. `me` = dòng của chính học sinh đang xem. */
export type LiveEvent = { t: 'state'; state: LiveState; me?: LivePlayer | null } | { t: 'ping' } | { t: 'gone' };

/** Phiên trực tiếp đang mở mà học sinh vào được (GET /student/live). */
export interface LiveSessionSummary {
  id: string;
  gameId: string;
  title: string;
  template: GameTemplate;
  className: string;
  status: LiveStatus;
  players: number;
  endsAt: string | null;
}

/**
 * Xếp hạng: nhiều câu đúng hơn trước; bằng nhau thì ai đạt số câu đó sớm hơn đứng trên;
 * vẫn bằng thì theo số thứ tự / tên. Hạng bằng nhau khi đúng và thời gian đều bằng nhau.
 */
export function rankPlayers<T extends Omit<LivePlayer, 'rank'>>(players: T[]): (T & { rank: number })[] {
  const t = (p: T) => (p.correct > 0 ? (p.reachedSec ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER);
  const sorted = [...players].sort(
    (a, b) => b.correct - a.correct || t(a) - t(b) || b.answered - a.answered || (a.studentNumber ?? 999) - (b.studentNumber ?? 999) || a.fullName.localeCompare(b.fullName, 'vi'),
  );
  let rank = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.correct !== p.correct || t(prev) !== t(p)) rank = i + 1;
    return { ...p, rank };
  });
}
