import type { Prisma, PrismaClient } from '@prisma/client';

/**
 * Giao bài / trò chơi cho từng học sinh: AssignmentClass.studentIds rỗng = cả lớp,
 * có phần tử = chỉ những học sinh đó thấy và làm bài.
 */

/** Điều kiện AssignmentClass mà học sinh này được giao (dùng trong where). */
export function targetsStudent(studentId: string): Prisma.AssignmentClassWhereInput {
  return { OR: [{ studentIds: { isEmpty: true } }, { studentIds: { has: studentId } }] };
}

/** Học sinh có nằm trong đối tượng được giao của lớp không. */
export function isTargeted(ac: { studentIds: string[] }, studentId: string): boolean {
  return !ac.studentIds.length || ac.studentIds.includes(studentId);
}

/**
 * Chia danh sách học sinh được chọn theo từng lớp: lớp có học sinh được chọn → chỉ giao các em đó;
 * lớp không có em nào được chọn → giao cả lớp. Học sinh không thuộc lớp nào đã chọn → lỗi.
 */
export async function splitTargets(
  prisma: Pick<PrismaClient, 'classMember'>,
  classIds: string[],
  studentIds: string[] | undefined,
): Promise<{ byClass: Map<string, string[]>; unknown: string[] }> {
  const byClass = new Map<string, string[]>(classIds.map((id) => [id, []]));
  const want = [...new Set(studentIds ?? [])];
  if (!want.length) return { byClass, unknown: [] };
  const members = await prisma.classMember.findMany({
    where: { classId: { in: classIds }, studentId: { in: want }, status: 'ACTIVE', student: { deletedAt: null } },
    select: { classId: true, studentId: true },
  });
  for (const m of members) byClass.get(m.classId)?.push(m.studentId);
  const found = new Set(members.map((m) => m.studentId));
  return { byClass, unknown: want.filter((id) => !found.has(id)) };
}

/**
 * Đổi người nhận của một lớp đã giao (rỗng = cả lớp). Trả về userId của các em MỚI được giao
 * (để gửi thông báo); lỗi nếu có em không thuộc lớp.
 */
export async function setClassTargets(
  prisma: Pick<PrismaClient, 'classMember' | 'assignmentClass'>,
  ac: { id: string; classId: string; studentIds: string[] },
  studentIds: string[],
): Promise<{ newUserIds: string[]; unknown: string[] }> {
  const { byClass, unknown } = await splitTargets(prisma, [ac.classId], studentIds);
  if (unknown.length) return { newUserIds: [], unknown };
  const next = byClass.get(ac.classId) ?? [];
  await prisma.assignmentClass.update({ where: { id: ac.id }, data: { studentIds: next } });
  // Em mới nhận bài: trước đây giao riêng mà em không có trong danh sách
  const before = ac.studentIds;
  if (!before.length) return { newUserIds: [], unknown: [] };
  const added = next.length ? next.filter((id) => !before.includes(id)) : null;
  const rows = await prisma.classMember.findMany({
    where: { classId: ac.classId, status: 'ACTIVE', student: { deletedAt: null, user: { status: 'ACTIVE' } }, ...(added ? { studentId: { in: added } } : { studentId: { notIn: before } }) },
    select: { student: { select: { userId: true } } },
  });
  return { newUserIds: [...new Set(rows.map((r) => r.student.userId))], unknown: [] };
}

/** userId của các học sinh được giao (cả lớp hoặc từng em) — để gửi thông báo. */
export async function targetUserIds(prisma: Pick<PrismaClient, 'classMember'>, byClass: Map<string, string[]>): Promise<string[]> {
  const whole = [...byClass].filter(([, ids]) => !ids.length).map(([id]) => id);
  const some = [...byClass.values()].flat();
  const rows = await prisma.classMember.findMany({
    where: {
      status: 'ACTIVE',
      student: { deletedAt: null, user: { status: 'ACTIVE' } },
      OR: [...(whole.length ? [{ classId: { in: whole } }] : []), ...(some.length ? [{ studentId: { in: some } }] : [])],
    },
    select: { student: { select: { userId: true } } },
  });
  return [...new Set(rows.map((r) => r.student.userId))];
}
