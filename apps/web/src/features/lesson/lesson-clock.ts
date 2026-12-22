interface Slot {
  date: string;
  startTime: string;
  endTime: string;
}

export const slotTime = (l: Slot) => ({ start: new Date(`${l.date}T${l.startTime}:00+07:00`).getTime(), end: new Date(`${l.date}T${l.endTime}:00+07:00`).getTime() });

/** Đồng hồ của tiết theo giờ Việt Nam. null = không phải tiết sắp hay đang diễn ra. */
export function lessonClock(l: Slot, now: Date): { text: string; progress: number | null } | null {
  const { start, end } = slotTime(l);
  const t = now.getTime();
  const min = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));
  if (t < start) return start - t <= 90 * 60_000 ? { text: `Vào lớp sau ${min(start - t)} phút`, progress: null } : null;
  if (t < end) return { text: `Còn ${min(end - t)} phút`, progress: (t - start) / (end - start) };
  return t - end < 12 * 3600_000 ? { text: 'Đã hết giờ', progress: null } : null;
}

/** Từ 5 phút trước tới 10 phút sau tiết: học sinh gọi giúp được (khớp help-queue.ts ở máy chủ). */
export function helpLive(l: Slot, now: Date): boolean {
  const { start, end } = slotTime(l);
  return start - 5 * 60_000 <= now.getTime() && now.getTime() <= end + 10 * 60_000;
}

/** Tiết nên mở ngay: đang diễn ra, hoặc sắp vào trong 15 phút. */
export function currentLesson<T extends Slot>(list: T[], now: Date): T | null {
  const t = now.getTime();
  return list.find((l) => slotTime(l).start <= t && t < slotTime(l).end) ?? list.find((l) => slotTime(l).start - t > 0 && slotTime(l).start - t <= 15 * 60_000) ?? null;
}

/** Hoạt động chưa tích xong → việc cho tiết sau. Chưa tích gì thì không đoán. */
export function remainingSteps(activities: { title: string }[], done: string[]): string {
  if (!done.length) return '';
  const left = activities.filter((_, i) => !done.includes(String(i))).map((a) => a.title);
  return left.length ? `Dạy tiếp: ${left.join('; ')}.` : '';
}
