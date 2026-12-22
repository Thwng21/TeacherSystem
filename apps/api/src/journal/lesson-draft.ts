/** Dựng nháp nhật ký từ những gì đã xảy ra trong tiết. Giáo viên luôn xem lại rồi mới lưu. */

export interface LessonFacts {
  attendance: { studentId: string; fullName: string; status: string }[];
  /** Điểm nề nếp giáo viên đã ghi trong tiết */
  conduct: { studentId: string; fullName: string; points: number; reason: string }[];
  oral: { studentId: string; fullName: string; score: number }[];
  /** Bài giao cho lớp trong tiết */
  given: { title: string; dueAt: Date | null }[];
}

export interface JournalDraft {
  observations: string;
  issues: string;
  homework: string;
  studentNotes: { studentId: string; fullName: string; note: string }[];
}

/** "Nguyễn Văn An" → "Văn An": đủ phân biệt các em trùng tên */
const short = (full: string) => full.trim().split(/\s+/).slice(-2).join(' ');
const num = (n: number) => String(n).replace('.', ',');
const dayMonth = (d: Date) => {
  const s = new Date(d.getTime() + 7 * 3600_000).toISOString();
  return `${s.slice(8, 10)}/${s.slice(5, 7)}`;
};
const names = (list: string[], max = 12) => {
  const uniq = [...new Set(list)];
  return uniq.length > max ? `${uniq.slice(0, max).join(', ')} và ${uniq.length - max} em khác` : uniq.join(', ');
};

export function draftJournal(f: LessonFacts): JournalDraft {
  const observations: string[] = [];
  if (f.oral.length) observations.push(`Kiểm tra bài cũ: ${names(f.oral.map((o) => `${short(o.fullName)} ${num(o.score)}`))}.`);
  const praise = f.conduct.filter((c) => c.points > 0).map((c) => short(c.fullName));
  // Cộng điểm cho gần hết lớp thì nêu tên không còn ý nghĩa
  if (praise.length) observations.push(`Tuyên dương: ${names(praise)}.`);

  const by = (status: string) => f.attendance.filter((a) => a.status === status).map((a) => short(a.fullName));
  const issues: string[] = [];
  if (by('UNEXCUSED_ABSENT').length) issues.push(`Vắng không phép: ${names(by('UNEXCUSED_ABSENT'))}.`);
  if (by('LATE').length) issues.push(`Đi muộn: ${names(by('LATE'))}.`);

  const notes = new Map<string, { fullName: string; parts: Set<string> }>();
  const add = (s: { studentId: string; fullName: string }, part: string) => {
    if (!notes.has(s.studentId)) notes.set(s.studentId, { fullName: s.fullName, parts: new Set() });
    notes.get(s.studentId)!.parts.add(part);
  };
  for (const c of f.conduct) if (c.points < 0) add(c, c.reason);
  for (const o of f.oral) if (o.score < 5) add(o, `Kiểm tra bài cũ ${num(o.score)} điểm`);

  return {
    observations: observations.join(' '),
    issues: issues.join(' '),
    homework: f.given.map((g) => `${g.title}${g.dueAt ? ` (hạn ${dayMonth(g.dueAt)})` : ''}`).join('; '),
    studentNotes: [...notes].map(([studentId, n]) => ({ studentId, fullName: n.fullName, note: [...n.parts].join('; ').slice(0, 500) })),
  };
}

/** Một ngày lớp có nhiều tiết: việc ghi lúc `at` thuộc tiết gần nhất đã bắt đầu (cho phép ghi sớm 10 phút). */
export function lessonAt(lessons: { id: string; start: Date }[], at: Date): string | null {
  const list = [...lessons].sort((a, b) => a.start.getTime() - b.start.getTime());
  return ([...list].reverse().find((l) => l.start.getTime() - 600_000 <= at.getTime()) ?? list[0])?.id ?? null;
}
