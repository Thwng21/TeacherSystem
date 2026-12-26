/**
 * Hàng chờ "Em cần giúp" của các tiết đang diễn ra. Giữ trong bộ nhớ máy chủ vì chỉ có ý nghĩa trong tiết:
 * máy chủ khởi động lại thì hàng chờ trống và học sinh bấm lại được.
 */
export interface HelpWindow {
  id: string;
  /** Mốc thời gian (ms) */
  start: number;
  end: number;
}

interface Room {
  end: number;
  open: boolean;
  hands: Map<string, { at: number; note: string }>;
}

const MIN = 60_000;
/** Được gọi từ 5 phút trước tới 10 phút sau tiết */
export const HELP_BEFORE = 5 * MIN;
export const HELP_AFTER = 10 * MIN;

/** Tiết đang diễn ra; hai tiết liền nhau thì lấy tiết đã bắt đầu gần nhất. */
export function activeLesson<T extends HelpWindow>(list: T[], now: number): T | null {
  const near = list.filter((l) => l.start - HELP_BEFORE <= now && now <= l.end + HELP_AFTER).sort((a, b) => b.start - a.start);
  return near.find((l) => l.start <= now) ?? near.at(-1) ?? null;
}

export class HelpQueue {
  private rooms = new Map<string, Room>();

  private room(l: HelpWindow, now: number): Room {
    for (const [id, r] of this.rooms) if (r.end + 60 * MIN < now) this.rooms.delete(id);
    let r = this.rooms.get(l.id);
    if (!r) this.rooms.set(l.id, (r = { end: l.end, open: true, hands: new Map() }));
    return r;
  }

  raise(l: HelpWindow, studentId: string, note: string, now = Date.now()): boolean {
    const r = this.room(l, now);
    if (!r.open) return false;
    // Bấm lại chỉ đổi lời nhắn, giữ nguyên thứ tự chờ
    r.hands.set(studentId, { at: r.hands.get(studentId)?.at ?? now, note });
    return true;
  }

  lower(entryId: string, studentId: string): void {
    this.rooms.get(entryId)?.hands.delete(studentId);
  }

  setOpen(l: HelpWindow, open: boolean, now = Date.now()): void {
    const r = this.room(l, now);
    r.open = open;
    if (!open) r.hands.clear();
  }

  /** Tiết chưa bật tắt lần nào thì theo cài đặt chung của giáo viên */
  isOpen(entryId: string, byDefault = true): boolean {
    return this.rooms.get(entryId)?.open ?? byDefault;
  }

  list(entryId: string, now = Date.now()): { studentId: string; note: string; waited: number }[] {
    return [...(this.rooms.get(entryId)?.hands ?? [])]
      .sort((a, b) => a[1].at - b[1].at)
      .map(([studentId, h]) => ({ studentId, note: h.note, waited: Math.max(0, Math.round((now - h.at) / 1000)) }));
  }
}
