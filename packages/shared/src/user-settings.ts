import { CONDUCT_MAX_POINTS, CONDUCT_PRESETS } from './conduct';

/** Cài đặt cá nhân, lưu trong Profile.preferences.settings. Dữ liệu cũ hoặc sai được đưa về mặc định khi đọc. */

export const START_PAGES = [
  { href: '/teacher', label: 'Tổng quan' },
  { href: '/teacher/lesson', label: 'Vào tiết' },
  { href: '/teacher/schedule', label: 'Thời khóa biểu' },
  { href: '/teacher/classes', label: 'Lớp học' },
  { href: '/teacher/assignments', label: 'Bài tập và kiểm tra' },
] as const;

export const NOTICE_KINDS = ['LESSONS', 'GRADING', 'QUESTIONS', 'SHARES'] as const;
/** Loại thông báo gửi cho giáo viên, tắt được từng loại */
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export interface PointReason {
  reason: string;
  points: number;
}

export interface QuietHours {
  on: boolean;
  /** HH:mm; from muộn hơn to nghĩa là qua đêm */
  from: string;
  to: string;
}

export interface UserSettings {
  startPage: string;
  /** Mục menu đã ẩn (đường dẫn) */
  hiddenNav: string[];
  /** Lý do cộng, trừ điểm bấm nhanh, theo thứ tự hiện ra */
  reasons: PointReason[];
  /** Học sinh có nút "Cần giúp" khi vào tiết mới hay không */
  helpOpen: boolean;
  muted: NoticeKind[];
  quiet: QuietHours;
  /** Hiện số điện thoại giáo viên trên trang phụ huynh */
  phoneToParents: boolean;
}

export const REASONS_MAX = 30;
export const REASON_LENGTH = 120;
/** Trang chủ và Cài đặt luôn hiện, nếu không sẽ không còn đường bật lại */
export const NAV_ALWAYS = ['/teacher', '/teacher/settings'];

export const defaultReasons = (): PointReason[] => CONDUCT_PRESETS.map(({ reason, points }) => ({ reason, points }));
export const sameReason = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function normalizeReasons(v: unknown): PointReason[] {
  if (!Array.isArray(v)) return defaultReasons();
  const out: PointReason[] = [];
  for (const x of v) {
    const r = obj(x);
    const reason = typeof r.reason === 'string' ? r.reason.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, REASON_LENGTH) : '';
    const points = Math.round(Number(r.points));
    if (!reason || !points || Math.abs(points) > CONDUCT_MAX_POINTS || out.some((o) => sameReason(o.reason, reason))) continue;
    out.push({ reason, points });
    if (out.length === REASONS_MAX) break;
  }
  return out.length ? out : defaultReasons();
}

export function normalizeSettings(raw: unknown): UserSettings {
  const s = obj(raw);
  const q = obj(s.quiet);
  return {
    startPage: START_PAGES.some((p) => p.href === s.startPage) ? (s.startPage as string) : '/teacher',
    hiddenNav: Array.isArray(s.hiddenNav)
      ? [...new Set(s.hiddenNav.filter((h): h is string => typeof h === 'string' && /^\/teacher\/[a-z-]{1,40}$/.test(h) && !NAV_ALWAYS.includes(h)))].slice(0, 40)
      : [],
    reasons: normalizeReasons(s.reasons),
    helpOpen: s.helpOpen !== false,
    muted: Array.isArray(s.muted) ? NOTICE_KINDS.filter((k) => (s.muted as unknown[]).includes(k)) : [],
    quiet: {
      on: q.on === true,
      from: typeof q.from === 'string' && HM.test(q.from) ? q.from : '21:00',
      to: typeof q.to === 'string' && HM.test(q.to) ? q.to : '06:00',
    },
    phoneToParents: s.phoneToParents === true,
  };
}

/** Đọc cài đặt từ Profile.preferences */
export const settingsOf = (preferences: unknown): UserSettings => normalizeSettings(obj(preferences).settings);

/** hm: giờ hiện tại dạng HH:mm. Đúng mốc kết thúc thì hết giờ yên lặng; hai mốc trùng nhau coi như không đặt. */
export function inQuiet(q: QuietHours, hm: string): boolean {
  if (!q.on || q.from === q.to) return false;
  return q.from < q.to ? hm >= q.from && hm < q.to : hm >= q.from || hm < q.to;
}
