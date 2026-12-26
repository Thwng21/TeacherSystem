import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { AccessService } from '../common/access/access.service';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { settingsOf, type NoticeKind } from '@teacheros/shared';
import { PushService, quietNow } from '../push/push.module';
import type { AnnounceDto, NotificationQueryDto } from './notifications.dto';

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body?: string | null;
  /** Đường dẫn NỘI BỘ của web (bắt đầu bằng "/"); giá trị khác bị bỏ qua. */
  link?: string | null;
  senderId?: string | null;
  userIds: string[];
  /** Khóa chống trùng: người đã nhận thông báo cùng khóa sẽ không nhận lại. */
  key?: string;
  data?: Record<string, unknown>;
}

const TZ = 'Asia/Ho_Chi_Minh';
/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDate(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Chỉ chấp nhận đường dẫn nội bộ: "/abc", không "//host", không "javascript:", không ký tự điều khiển. */
export function safeLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const s = link.trim();
  if (!/^\/(?!\/)[\w\-./?=&%#~+,:@]*$/.test(s) || s.includes('\\')) return null;
  return s.slice(0, 255);
}

/** Loại thông báo giáo viên tắt được trong Cài đặt; null = luôn nhận. */
export function noticeKind(type: NotificationType, key?: string): NoticeKind | null {
  if (type === 'LESSON_UPCOMING') return 'LESSONS';
  if (type === 'GRADING_PENDING') return 'GRADING';
  if (type === 'SYSTEM' && key?.startsWith('ask:')) return 'QUESTIONS';
  if (type === 'SYSTEM' && key?.startsWith('share:')) return 'SHARES';
  return null;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  /** Lần cuối sinh nhắc việc cho mỗi người dùng (giới hạn 5 phút/lần). */
  private readonly reminded = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly push: PushService,
  ) {}

  private timer: NodeJS.Timeout | null = null;

  /**
   * Nhắc việc vốn chỉ sinh khi người dùng mở trang. Người đã bật thông báo trên máy cần được nhắc cả khi
   * không mở trang, nên 15 phút quét một lần — chỉ những người đã bật.
   */
  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.remindSubscribers(), 15 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async remindSubscribers(): Promise<void> {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()));
    if (hour < 6 || hour >= 21) return; // không làm phiền ban đêm
    try {
      const users = await this.prisma.user.findMany({
        where: { status: 'ACTIVE', deletedAt: null, pushSubscriptions: { some: {} } },
        select: { id: true, profile: { select: { preferences: true } }, teacher: { select: { id: true, deletedAt: true } }, student: { select: { id: true, deletedAt: true } } },
      });
      for (const u of users) {
        // Để dành tới khi hết giờ yên lặng, không thì nhắc việc đã tạo mà máy không báo
        if (quietNow(u.profile?.preferences)) continue;
        await this.ensureReminders({ id: u.id, teacherId: u.teacher && !u.teacher.deletedAt ? u.teacher.id : null, studentId: u.student && !u.student.deletedAt ? u.student.id : null });
      }
    } catch (err) {
      this.logger.warn(`Không quét được nhắc việc: ${(err as Error).message}`);
    }
  }

  // ───────────────────────── Gửi ─────────────────────────

  /** Tạo thông báo cho nhiều người. Không bao giờ ném lỗi làm hỏng nghiệp vụ gọi nó. */
  async notify(input: NotifyInput): Promise<number> {
    try {
      let userIds = [...new Set(input.userIds)];
      const kind = noticeKind(input.type, input.key);
      if (kind && userIds.length) {
        const profiles = await this.prisma.profile.findMany({ where: { userId: { in: userIds } }, select: { userId: true, preferences: true } });
        const off = new Set(profiles.filter((p) => settingsOf(p.preferences).muted.includes(kind)).map((p) => p.userId));
        userIds = userIds.filter((u) => !off.has(u));
      }
      if (input.key && userIds.length) {
        const already = await this.prisma.notificationRecipient.findMany({
          where: { userId: { in: userIds }, notification: { data: { path: ['key'], equals: input.key } } },
          select: { userId: true },
        });
        const skip = new Set(already.map((r) => r.userId));
        userIds = userIds.filter((u) => !skip.has(u));
      }
      if (!userIds.length) return 0;
      await this.prisma.notification.create({
        data: {
          type: input.type,
          title: input.title.slice(0, 200),
          body: input.body?.slice(0, 2000) ?? null,
          link: safeLink(input.link),
          senderId: input.senderId ?? null,
          data: { ...(input.data ?? {}), ...(input.key ? { key: input.key } : {}) } as Prisma.InputJsonValue,
          recipients: { createMany: { data: userIds.map((userId) => ({ userId })) } },
        },
      });
      // Không chờ: máy chủ thông báo của trình duyệt có thể chậm
      void this.push.send(userIds, { title: input.title, body: input.body, link: safeLink(input.link) });
      return userIds.length;
    } catch (err) {
      this.logger.error(`Không tạo được thông báo ${input.type}: ${(err as Error).message}`);
      return 0;
    }
  }

  /** userId của học sinh đang học các lớp. */
  async studentUserIds(classIds: string[]): Promise<string[]> {
    if (!classIds.length) return [];
    const rows = await this.prisma.classMember.findMany({
      where: { classId: { in: classIds }, status: 'ACTIVE', student: { deletedAt: null, user: { status: 'ACTIVE' } } },
      select: { student: { select: { userId: true } } },
    });
    return [...new Set(rows.map((r) => r.student.userId))];
  }

  /** Thông báo cho học sinh các lớp. */
  async notifyClasses(classIds: string[], input: Omit<NotifyInput, 'userIds'>): Promise<number> {
    return this.notify({ ...input, userIds: await this.studentUserIds(classIds) });
  }

  // ───────────────────────── Đọc ─────────────────────────

  async list(user: AuthUser, q: NotificationQueryDto) {
    await this.ensureReminders(user);
    const take = Math.min(q.limit ?? 30, 100);
    const where: Prisma.NotificationRecipientWhereInput = { userId: user.id, ...(q.unread ? { readAt: null } : {}) };
    const rows = await this.prisma.notificationRecipient.findMany({
      where,
      include: { notification: { include: { sender: { select: { profile: { select: { displayName: true, fullName: true } } } } } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const more = rows.length > take;
    const items = rows.slice(0, take).map((r) => ({
      id: r.id,
      type: r.notification.type,
      title: r.notification.title,
      body: r.notification.body,
      link: r.notification.link,
      sender: r.notification.sender?.profile?.displayName || r.notification.sender?.profile?.fullName || null,
      createdAt: r.notification.createdAt,
      readAt: r.readAt,
    }));
    return { items, nextCursor: more ? items[items.length - 1].id : null, unread: await this.unreadCount(user, false) };
  }

  async unreadCount(user: AuthUser, remind = true): Promise<number> {
    if (remind) await this.ensureReminders(user);
    return this.prisma.notificationRecipient.count({ where: { userId: user.id, readAt: null } });
  }

  async markRead(user: AuthUser, id: string) {
    const r = await this.prisma.notificationRecipient.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    if (!r.count && !(await this.prisma.notificationRecipient.count({ where: { id, userId: user.id } }))) throw new NotFoundException('Không tìm thấy thông báo');
    return { unread: await this.unreadCount(user, false) };
  }

  async markAllRead(user: AuthUser) {
    await this.prisma.notificationRecipient.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return { unread: 0 };
  }

  async dismiss(user: AuthUser, id: string) {
    const r = await this.prisma.notificationRecipient.deleteMany({ where: { id, userId: user.id } });
    if (!r.count) throw new NotFoundException('Không tìm thấy thông báo');
    return { unread: await this.unreadCount(user, false) };
  }

  // ───────────────────────── Giáo viên: thông báo cho lớp ─────────────────────────

  async announce(user: AuthUser, dto: AnnounceDto, meta: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới gửi thông báo cho lớp');
    const classIds = [...new Set(dto.classIds)];
    for (const id of classIds) await this.access.assertCanManageClass(user, id);
    const userIds = await this.studentUserIds(classIds);
    const n = await this.notify({
      type: 'TEACHER_ANNOUNCEMENT',
      title: dto.title.trim(),
      body: dto.body?.trim() || null,
      link: dto.link,
      senderId: user.id,
      userIds,
      data: { classIds },
    });
    await this.audit.log({ actorId: user.id, action: 'notification.announce', entityType: 'notification', metadata: { classes: classIds.length, recipients: n }, ip: meta.ip });
    return { recipients: n };
  }

  async sent(user: AuthUser) {
    const items = await this.prisma.notification.findMany({
      where: { senderId: user.id, type: 'TEACHER_ANNOUNCEMENT' },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { _count: { select: { recipients: true } } },
    });
    const read = await this.prisma.notificationRecipient.groupBy({
      by: ['notificationId'],
      where: { notificationId: { in: items.map((i) => i.id) }, readAt: { not: null } },
      _count: { _all: true },
    });
    const readMap = new Map(read.map((r) => [r.notificationId, r._count._all]));
    const classIds = [...new Set(items.flatMap((i) => ((i.data as { classIds?: string[] })?.classIds ?? []).filter((x) => typeof x === 'string')))];
    const classes = await this.prisma.class.findMany({ where: { id: { in: classIds } }, select: { id: true, name: true } });
    const names = new Map(classes.map((c) => [c.id, c.name]));
    return items.map((i) => ({
      id: i.id,
      title: i.title,
      body: i.body,
      link: i.link,
      createdAt: i.createdAt,
      classes: ((i.data as { classIds?: string[] })?.classIds ?? []).map((id) => names.get(id)).filter(Boolean) as string[],
      recipients: i._count.recipients,
      read: readMap.get(i.id) ?? 0,
    }));
  }

  async retract(user: AuthUser, id: string, meta: RequestMeta) {
    const r = await this.prisma.notification.deleteMany({ where: { id, senderId: user.id, type: 'TEACHER_ANNOUNCEMENT' } });
    if (!r.count) throw new NotFoundException('Không tìm thấy thông báo');
    await this.audit.log({ actorId: user.id, action: 'notification.retract', entityType: 'notification', entityId: id, ip: meta.ip });
  }

  // ───────────────────────── Nhắc việc tự động ─────────────────────────

  /**
   * Sinh nhắc việc khi người dùng mở thông báo (không cần tiến trình chạy nền):
   *  - Học sinh: bài sắp đến hạn trong 24 giờ mà chưa nộp.
   *  - Giáo viên: lịch dạy hôm nay; bài nộp đang chờ chấm.
   * Mỗi nhắc việc có khóa riêng nên không lặp lại.
   */
  async ensureReminders(user: Pick<AuthUser, 'id' | 'teacherId' | 'studentId'>): Promise<void> {
    const last = this.reminded.get(user.id) ?? 0;
    if (Date.now() - last < 5 * 60_000) return;
    this.reminded.set(user.id, Date.now());
    if (this.reminded.size > 5000) this.reminded.clear();
    try {
      if (user.studentId) await this.studentReminders(user);
      if (user.teacherId) await this.teacherReminders(user);
    } catch (err) {
      this.logger.warn(`Không sinh được nhắc việc: ${(err as Error).message}`);
    }
  }

  private async studentReminders(user: Pick<AuthUser, 'id' | 'studentId'>) {
    const now = new Date();
    const soon = new Date(now.getTime() + 24 * 3600_000);
    const classIds = (
      await this.prisma.classMember.findMany({ where: { studentId: user.studentId!, status: 'ACTIVE', class: { deletedAt: null } }, select: { classId: true } })
    ).map((m) => m.classId);
    if (!classIds.length) return;
    const acs = await this.prisma.assignmentClass.findMany({
      where: {
        classId: { in: classIds },
        dueAt: { gt: now, lte: soon },
        OR: [{ openAt: null }, { openAt: { lte: now } }],
        AND: [{ OR: [{ studentIds: { isEmpty: true } }, { studentIds: { has: user.studentId! } }] }],
        assignment: { deletedAt: null, status: 'PUBLISHED', type: { not: 'PAPER' } },
      },
      include: { assignment: { select: { id: true, title: true, type: true, gameTemplate: true, practiceId: true } } },
    });
    for (const ac of acs) {
      const done = await this.prisma.submission.count({ where: { assignmentClassId: ac.id, studentId: user.studentId!, status: { not: 'IN_PROGRESS' } } });
      if (done) continue;
      const a = ac.assignment;
      const link = a.gameTemplate ? `/student/games/${a.id}` : a.type === 'SCRATCH' && a.practiceId ? `/student/scratch/${a.practiceId}` : `/student/assignments/${a.id}`;
      const due = ac.dueAt!.toLocaleString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
      await this.notify({
        type: 'ASSIGNMENT_DUE_SOON',
        title: `Sắp hết hạn: ${a.title}`,
        body: `Hạn nộp ${due}. Em nhớ hoàn thành nhé!`,
        link,
        userIds: [user.id],
        key: `due:${ac.id}`,
      });
    }
  }

  private async teacherReminders(user: Pick<AuthUser, 'id' | 'teacherId'>) {
    const today = vnDate();
    const day = new Date(`${today}T00:00:00Z`);
    const lessons = await this.prisma.timetableEntry.findMany({
      where: { teacherId: user.teacherId!, date: day, status: { in: ['SCHEDULED', 'MAKEUP'] } },
      include: { class: { select: { name: true } } },
      orderBy: { period: 'asc' },
    });
    if (lessons.length) {
      await this.notify({
        type: 'LESSON_UPCOMING',
        title: `Hôm nay có ${lessons.length} tiết dạy`,
        body: lessons.map((l) => `Tiết ${l.period} (${l.startTime}) – ${l.class.name}${l.room ? `, ${/^ph[oò]ng/i.test(l.room.normalize('NFC')) ? '' : 'phòng '}${l.room}` : ''}`).join('\n'),
        link: '/teacher/schedule',
        userIds: [user.id],
        key: `today:${today}`,
      });
    }
    const pending = await this.prisma.submission.count({
      where: {
        status: 'SUBMITTED',
        grade: null,
        assignment: { teacherId: user.teacherId!, deletedAt: null, gameTemplate: null },
      },
    });
    if (pending) {
      await this.notify({
        type: 'GRADING_PENDING',
        title: `${pending} bài nộp đang chờ chấm`,
        body: 'Bài tự luận hoặc bài thực hành học sinh đã nộp nhưng chưa có điểm.',
        link: '/teacher/assignments',
        userIds: [user.id],
        key: `pending:${today}`,
      });
    }
  }
}
