import { Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin } from '../common/types/auth-user';
import { nowTimeInTimezone, todayInTimezone } from '../common/utils/text';
import { PrismaService } from '../prisma/prisma.service';

export interface DashboardTask {
  kind: 'class_empty' | 'accounts_pending' | 'no_academic_year' | 'no_classes' | 'inactive_accounts';
  severity: 'info' | 'warning';
  title: string;
  detail: string;
  href: string;
}

const lessonSelect = {
  id: true,
  date: true,
  period: true,
  startTime: true,
  endTime: true,
  room: true,
  subject: true,
  status: true,
  class: { select: { id: true, name: true } },
  curriculumLesson: { select: { title: true } },
  lessonPlan: { select: { id: true, title: true } },
} as const;

/**
 * Mọi số liệu ở đây được truy vấn trực tiếp từ PostgreSQL. Phân hệ chưa triển khai
 * (thời khóa biểu — Phase 2) trả về danh sách rỗng thật, không có dữ liệu minh họa.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  private async schoolTimezone(schoolId: string | null): Promise<string> {
    if (!schoolId) return 'Asia/Ho_Chi_Minh';
    const s = await this.prisma.school.findUnique({ where: { id: schoolId }, select: { timezone: true } });
    return s?.timezone ?? 'Asia/Ho_Chi_Minh';
  }

  async teacher(user: AuthUser) {
    const tz = await this.schoolTimezone(user.schoolId);
    const today = todayInTimezone(tz);
    const nowTime = nowTimeInTimezone(tz);

    const academicYear = user.schoolId
      ? await this.prisma.academicYear.findFirst({
          where: { schoolId: user.schoolId, isCurrent: true },
          include: { terms: { orderBy: { order: 'asc' } } },
        })
      : null;
    const currentTerm = academicYear?.terms.find((t) => t.startDate <= today && t.endDate >= today) ?? null;

    const classIds = await this.access.manageableClassIds(user);
    const classes = await this.prisma.class.findMany({
      where: {
        deletedAt: null,
        id: classIds ? { in: classIds } : undefined,
        academicYearId: academicYear?.id,
      },
      orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        gradeLevel: true,
        room: true,
        members: {
          where: { status: 'ACTIVE', student: { deletedAt: null } },
          select: { student: { select: { user: { select: { lastLoginAt: true, status: true } } } } },
        },
      },
    });
    const classSummaries = classes.map((c) => ({
      id: c.id,
      name: c.name,
      gradeLevel: c.gradeLevel,
      room: c.room,
      studentCount: c.members.length,
      neverLoggedIn: c.members.filter((m) => !m.student.user.lastLoginAt && m.student.user.status === 'ACTIVE').length,
      inactive: c.members.filter((m) => m.student.user.status !== 'ACTIVE').length,
    }));

    const todayLessons = user.teacherId
      ? await this.prisma.timetableEntry.findMany({
          where: { teacherId: user.teacherId, date: today, status: { not: 'RESCHEDULED' } },
          orderBy: { period: 'asc' },
          select: lessonSelect,
        })
      : [];
    const upcoming = todayLessons.find((l) => l.endTime > nowTime && l.status !== 'CANCELLED');
    const nextLesson =
      upcoming ??
      (user.teacherId
        ? await this.prisma.timetableEntry.findFirst({
            where: { teacherId: user.teacherId, date: { gt: today }, status: { in: ['SCHEDULED', 'MAKEUP'] } },
            orderBy: [{ date: 'asc' }, { period: 'asc' }],
            select: lessonSelect,
          })
        : null);

    const tasks: DashboardTask[] = [];
    if (!academicYear) {
      tasks.push({
        kind: 'no_academic_year',
        severity: 'warning',
        title: 'Chưa có năm học hiện hành',
        detail: isAdmin(user) ? 'Tạo năm học và đặt làm năm hiện hành để bắt đầu.' : 'Liên hệ quản trị để thiết lập năm học.',
        href: isAdmin(user) ? '/admin/academic-years' : '/teacher',
      });
    } else if (classSummaries.length === 0) {
      tasks.push({ kind: 'no_classes', severity: 'info', title: 'Chưa có lớp nào', detail: `Tạo lớp đầu tiên cho năm học ${academicYear.name}.`, href: '/teacher/classes' });
    }
    for (const c of classSummaries) {
      if (c.studentCount === 0) {
        tasks.push({ kind: 'class_empty', severity: 'info', title: `Lớp ${c.name} chưa có học sinh`, detail: 'Nhập danh sách từ Excel hoặc thêm từng học sinh.', href: `/teacher/classes/${c.id}` });
      } else if (c.neverLoggedIn > 0) {
        tasks.push({
          kind: 'accounts_pending',
          severity: 'warning',
          title: `${c.neverLoggedIn} học sinh lớp ${c.name} chưa đăng nhập lần đầu`,
          detail: 'Phát phiếu tài khoản hoặc cấp lại mật khẩu tạm.',
          href: `/teacher/classes/${c.id}`,
        });
      }
    }

    const recentActivity = await this.prisma.auditLog.findMany({
      where: { actorId: user.id, action: { notIn: ['auth.login'] } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, action: true, entityType: true, entityId: true, metadata: true, createdAt: true },
    });

    return {
      today: today.toISOString().slice(0, 10),
      timezone: tz,
      academicYear: academicYear ? { id: academicYear.id, name: academicYear.name } : null,
      currentTerm: currentTerm ? { id: currentTerm.id, name: currentTerm.name } : null,
      totals: {
        classes: classSummaries.length,
        students: classSummaries.reduce((s, c) => s + c.studentCount, 0),
        accountsPendingFirstLogin: classSummaries.reduce((s, c) => s + c.neverLoggedIn, 0),
        inactiveAccounts: classSummaries.reduce((s, c) => s + c.inactive, 0),
        lessonsToday: todayLessons.filter((l) => l.status !== 'CANCELLED').length,
      },
      classes: classSummaries,
      todayLessons,
      nextLesson,
      tasks,
      recentActivity,
    };
  }

  async student(user: AuthUser) {
    if (!user.studentId) throw new NotFoundException('Tài khoản không gắn với học sinh');
    const tz = await this.schoolTimezone(user.schoolId);
    const today = todayInTimezone(tz);
    const memberships = await this.prisma.classMember.findMany({
      where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } },
      include: {
        class: {
          include: {
            academicYear: { select: { name: true } },
            teachers: {
              where: { unassignedAt: null },
              include: { teacher: { include: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } } },
            },
          },
        },
      },
    });
    const classIds = memberships.map((m) => m.classId);
    // Học sinh chỉ thấy lịch của lớp mình; không thấy giáo án nội bộ (chỉ tiêu đề bài học).
    const todayLessons = classIds.length
      ? await this.prisma.timetableEntry.findMany({
          where: { classId: { in: classIds }, date: today, status: { notIn: ['RESCHEDULED'] } },
          orderBy: { period: 'asc' },
          select: {
            id: true,
            period: true,
            startTime: true,
            endTime: true,
            room: true,
            subject: true,
            status: true,
            class: { select: { id: true, name: true } },
            curriculumLesson: { select: { title: true } },
          },
        })
      : [];
    const { feed, todo } = await this.studentFeed(user.studentId, classIds);
    return {
      today: today.toISOString().slice(0, 10),
      feed,
      todo,
      classes: memberships.map((m) => ({
        id: m.class.id,
        name: m.class.name,
        gradeLevel: m.class.gradeLevel,
        academicYear: m.class.academicYear.name,
        room: m.class.room,
        teachers: m.class.teachers.map((t) => ({
          role: t.role,
          subject: t.subject,
          name: t.teacher.user.profile?.displayName ?? t.teacher.user.profile?.fullName ?? '',
        })),
      })),
      todayLessons,
    };
  }

  /**
   * Những gì mới nhất thầy cô giao cho lớp em: bài tập / kiểm tra trực tuyến, bài thực hành, trò chơi,
   * tài liệu trong Kho học liệu, và điểm vừa được trả. Kèm danh sách việc còn phải làm (sắp theo hạn).
   * Bài kiểm tra trên giấy không có việc làm trực tuyến → chỉ xuất hiện khi thầy cô trả điểm.
   */
  private async studentFeed(studentId: string, classIds: string[]) {
    if (!classIds.length) return { feed: [], todo: [] };
    const now = new Date();
    const since = new Date(now.getTime() - 45 * 86_400_000);
    const teacherName = { select: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } } as const;
    const nameOf = (t: { user: { profile: { fullName: string; displayName: string | null } | null } } | null | undefined) => t?.user.profile?.displayName || t?.user.profile?.fullName || null;

    const [acs, shares, grades] = await Promise.all([
      this.prisma.assignmentClass.findMany({
        where: {
          classId: { in: classIds },
          assignment: { deletedAt: null, status: { in: ['PUBLISHED', 'CLOSED'] }, type: { not: 'PAPER' } },
          OR: [{ openAt: null }, { openAt: { lte: now } }],
          // Bài giao riêng cho một số em: em khác không thấy
          AND: [{ OR: [{ studentIds: { isEmpty: true } }, { studentIds: { has: studentId } }] }],
        },
        include: {
          class: { select: { name: true } },
          assignment: { select: { id: true, title: true, type: true, gameTemplate: true, practiceId: true, status: true, teacher: teacherName } },
          submissions: { where: { studentId }, select: { status: true, submittedAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
      this.prisma.resourceShare.findMany({
        where: { classId: { in: classIds }, resource: { deletedAt: null }, sharedAt: { gte: since } },
        include: { class: { select: { name: true } }, resource: { select: { id: true, title: true, type: true, owner: { select: { profile: { select: { fullName: true, displayName: true } } } } } } },
        orderBy: { sharedAt: 'desc' },
        take: 20,
      }),
      this.prisma.grade.findMany({
        where: { status: 'PUBLISHED', publishedAt: { gte: since }, submission: { studentId, assignment: { deletedAt: null } } },
        include: { submission: { select: { assignment: { select: { id: true, title: true, type: true, practiceId: true, teacher: teacherName } }, assignmentClass: { select: { class: { select: { name: true } } } } } } },
        orderBy: { publishedAt: 'desc' },
        take: 15,
      }),
    ]);

    type Kind = 'assignment' | 'practice' | 'game' | 'library' | 'lesson' | 'grade';
    interface FeedItem {
      id: string;
      kind: Kind;
      title: string;
      className: string;
      teacher: string | null;
      at: Date;
      dueAt: Date | null;
      href: string;
      state: 'todo' | 'done' | 'overdue' | 'closed' | null;
      score?: number | null;
      maxScore?: number;
      hasComment?: boolean;
    }
    const assigned: FeedItem[] = [];
    for (const ac of acs) {
      const a = ac.assignment;
      const kind: Kind = a.gameTemplate ? 'game' : a.type === 'SCRATCH' ? 'practice' : 'assignment';
      if (kind === 'practice' && !a.practiceId) continue;
      const done = ac.submissions.some((s) => s.status !== 'IN_PROGRESS' || !!s.submittedAt);
      const closed = a.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate);
      const overdue = !!ac.dueAt && ac.dueAt < now;
      assigned.push({
        id: `a-${ac.id}`,
        kind,
        title: a.title,
        className: ac.class.name,
        teacher: nameOf(a.teacher),
        at: ac.openAt && ac.openAt > ac.createdAt ? ac.openAt : ac.createdAt,
        dueAt: ac.dueAt,
        href: kind === 'game' ? `/student/games/${a.id}` : kind === 'practice' ? `/student/scratch/${a.practiceId}` : `/student/assignments/${a.id}`,
        state: done ? 'done' : closed ? 'closed' : overdue ? 'overdue' : 'todo',
      });
    }
    const feed: FeedItem[] = [
      ...assigned.filter((x) => x.at >= since),
      ...shares.map((s) => ({
        id: `r-${s.resourceId}-${s.classId}`,
        kind: (s.resource.type === 'LESSON' ? 'lesson' : 'library') as Kind,
        title: s.resource.title,
        className: s.class.name,
        teacher: s.resource.owner.profile?.displayName || s.resource.owner.profile?.fullName || null,
        at: s.sharedAt,
        dueAt: null,
        href: `/student/library/${s.resourceId}`,
        state: null,
      })),
      ...grades.map((g) => {
        const a = g.submission.assignment;
        return {
          id: `g-${g.id}`,
          kind: 'grade' as Kind,
          title: a.title,
          className: g.submission.assignmentClass.class.name,
          teacher: nameOf(a.teacher),
          at: g.publishedAt ?? g.updatedAt,
          dueAt: null,
          href: a.type === 'SCRATCH' && a.practiceId ? `/student/scratch/${a.practiceId}` : a.type === 'QUIZ' || a.type === 'EXERCISE' ? `/student/assignments/${a.id}` : '/student/grades',
          state: null,
          score: g.score === null ? null : Number(g.score),
          maxScore: Number(g.maxScore),
          hasComment: !!g.comment?.trim(),
        };
      }),
    ]
      // một tài liệu giao cho nhiều lớp của em chỉ hiện một lần
      .filter((x, i, all) => x.kind === 'grade' || x.kind === 'assignment' || all.findIndex((y) => y.kind === x.kind && y.href === x.href) === i)
      .sort((p, q) => q.at.getTime() - p.at.getTime())
      .slice(0, 15);

    const todo = assigned
      .filter((x) => x.state === 'todo' || (x.state === 'overdue' && x.kind !== 'game'))
      .sort((p, q) => (p.dueAt?.getTime() ?? Infinity) - (q.dueAt?.getTime() ?? Infinity) || q.at.getTime() - p.at.getTime())
      .slice(0, 8);
    return { feed, todo };
  }
}
