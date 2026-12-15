import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { bellOf, MAX_PERIODS, normalizeBellSchedule, validateBellSchedule, type BellSchedule } from '@teacheros/shared';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { BulkDeleteLessonsDto, BulkUpdateLessonsDto, CreateEventDto, CreateLessonDto, MoveLessonDto, RangeQueryDto, UpdateEventDto, UpdateLessonDto } from './dto/timetable.dto';

const MAX_RANGE_DAYS = 62;
const MAX_OCCURRENCES = 60;
const DAY = 86_400_000;

const toDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const lessonInclude = {
  class: { select: { id: true, name: true, gradeLevel: true, room: true } },
  term: { select: { id: true, name: true } },
  rescheduledFrom: { select: { id: true, date: true, period: true } },
  rescheduledTo: { select: { id: true, date: true, period: true } },
  curriculumLesson: { select: { id: true, title: true } },
  lessonPlan: { select: { id: true, title: true } },
} satisfies Prisma.TimetableEntryInclude;

/**
 * Thời khóa biểu cá nhân của giáo viên.
 *  - Mỗi tiết là một bản ghi có ngày cụ thể; lịch lặp hằng tuần sinh nhiều bản ghi chung seriesId.
 *  - Một giáo viên không thể có hai tiết cùng ngày, cùng tiết (unique teacherId+date+period).
 *  - Đổi tiết giữ lịch sử: tiết gốc → RESCHEDULED, tiết mới trỏ về tiết gốc qua rescheduledFromId.
 */
@Injectable()
export class TimetableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private requireTeacher(user: AuthUser): string {
    if (!user.teacherId) throw new ForbiddenException('Chỉ tài khoản giáo viên mới có thời khóa biểu');
    return user.teacherId;
  }

  private checkRange(q: RangeQueryDto): { from: Date; to: Date } {
    const from = toDate(q.from);
    const to = toDate(q.to);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new BadRequestException('Ngày không hợp lệ');
    if (to < from) throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    if ((to.getTime() - from.getTime()) / DAY > MAX_RANGE_DAYS) throw new BadRequestException(`Chỉ xem tối đa ${MAX_RANGE_DAYS} ngày một lần`);
    return { from, to };
  }

  /** Khung giờ của giáo viên, lưu trong preferences của hồ sơ (chưa đặt → giờ chuông THCS/THPT mặc định). */
  async bellSchedule(user: AuthUser): Promise<BellSchedule> {
    const p = await this.prisma.profile.findUnique({ where: { userId: user.id }, select: { preferences: true } });
    const prefs = (p?.preferences ?? {}) as Record<string, unknown>;
    return normalizeBellSchedule(prefs.bellSchedule);
  }

  async saveBellSchedule(user: AuthUser, body: unknown): Promise<BellSchedule> {
    this.requireTeacher(user);
    const errors = validateBellSchedule(body);
    if (errors.length) throw new BadRequestException(errors.join('; '));
    const schedule = normalizeBellSchedule(body);
    const p = await this.prisma.profile.findUnique({ where: { userId: user.id }, select: { preferences: true } });
    if (!p) throw new NotFoundException('Không tìm thấy hồ sơ');
    const prefs = { ...((p.preferences ?? {}) as Record<string, unknown>), bellSchedule: schedule };
    await this.prisma.profile.update({ where: { userId: user.id }, data: { preferences: prefs as unknown as Prisma.InputJsonValue } });
    return schedule;
  }

  private checkTimes(start: string, end: string): void {
    if (end <= start) throw new BadRequestException('Giờ kết thúc phải sau giờ bắt đầu');
  }

  /** Học kỳ chứa ngày dạy (để thống kê theo học kỳ). */
  private async termFor(schoolId: string, date: Date) {
    return this.prisma.term.findFirst({
      where: { academicYear: { schoolId }, startDate: { lte: date }, endDate: { gte: date } },
      select: { id: true, endDate: true },
    });
  }

  private async getOwned(user: AuthUser, id: string) {
    const entry = await this.prisma.timetableEntry.findUnique({ where: { id }, include: { class: { select: { name: true } } } });
    if (!entry) throw new NotFoundException('Không tìm thấy tiết dạy');
    if (entry.teacherId !== user.teacherId && !isAdmin(user)) throw new NotFoundException('Không tìm thấy tiết dạy');
    return entry;
  }

  private async slotTaken(teacherId: string, date: Date, period: number, exceptId?: string) {
    return this.prisma.timetableEntry.findFirst({
      where: { teacherId, date, period, id: exceptId ? { not: exceptId } : undefined },
      select: { id: true, status: true, class: { select: { name: true } } },
    });
  }

  private conflictMessage(date: Date, period: number, className: string, status: string): string {
    const d = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(date);
    const note = status === 'CANCELLED' ? ' (tiết đã nghỉ — xóa tiết đó nếu muốn dùng lại ô này)' : status === 'RESCHEDULED' ? ' (tiết đã được đổi đi — xóa nếu muốn dùng lại ô này)' : '';
    return `Trùng lịch: ${d}, tiết ${period} thầy/cô đã có lớp ${className}${note}`;
  }

  // ───────────────────────── Đọc ─────────────────────────

  async week(user: AuthUser, q: RangeQueryDto) {
    const { from, to } = this.checkRange(q);
    if (!user.teacherId) return { lessons: [], events: [] };
    const [lessons, events] = await Promise.all([
      this.prisma.timetableEntry.findMany({
        where: { teacherId: user.teacherId, date: { gte: from, lte: to } },
        orderBy: [{ date: 'asc' }, { period: 'asc' }],
        include: lessonInclude,
      }),
      this.prisma.calendarEvent.findMany({
        where: { ownerId: user.id, startAt: { lt: new Date(to.getTime() + DAY) }, endAt: { gte: new Date(from.getTime() - DAY / 3) } },
        orderBy: { startAt: 'asc' },
        include: { class: { select: { id: true, name: true } } },
      }),
    ]);
    return { lessons, events };
  }

  /** Thống kê nhanh trong khoảng: số tiết theo trạng thái và theo lớp. */
  async stats(user: AuthUser, q: RangeQueryDto) {
    const { from, to } = this.checkRange(q);
    if (!user.teacherId) return { byStatus: {}, byClass: [] };
    const rows = await this.prisma.timetableEntry.groupBy({
      by: ['status', 'classId'],
      where: { teacherId: user.teacherId, date: { gte: from, lte: to } },
      _count: { _all: true },
    });
    const byStatus: Record<string, number> = {};
    const perClass = new Map<string, number>();
    for (const r of rows) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + r._count._all;
      if (r.status !== 'RESCHEDULED' && r.status !== 'CANCELLED') perClass.set(r.classId, (perClass.get(r.classId) ?? 0) + r._count._all);
    }
    const classes = await this.prisma.class.findMany({ where: { id: { in: [...perClass.keys()] } }, select: { id: true, name: true } });
    return { byStatus, byClass: classes.map((c) => ({ ...c, lessons: perClass.get(c.id) ?? 0 })) };
  }

  /** Lịch học của học sinh: các tiết của lớp mình (không kèm ghi chú nội bộ của giáo viên). */
  async studentWeek(user: AuthUser, q: RangeQueryDto) {
    const { from, to } = this.checkRange(q);
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const memberships = await this.prisma.classMember.findMany({
      where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } },
      select: { classId: true },
    });
    const lessons = await this.prisma.timetableEntry.findMany({
      where: { classId: { in: memberships.map((m) => m.classId) }, date: { gte: from, lte: to }, status: { not: 'RESCHEDULED' } },
      orderBy: [{ date: 'asc' }, { period: 'asc' }],
      select: {
        id: true,
        date: true,
        period: true,
        startTime: true,
        endTime: true,
        room: true,
        subject: true,
        status: true,
        class: { select: { id: true, name: true } },
        teacher: { select: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } },
        curriculumLesson: { select: { title: true } },
      },
    });
    return {
      lessons: lessons.map(({ teacher, ...l }) => ({ ...l, teacherName: teacher.user.profile?.displayName ?? teacher.user.profile?.fullName ?? '' })),
    };
  }

  // ───────────────────────── Ghi ─────────────────────────

  async create(user: AuthUser, dto: CreateLessonDto, meta: RequestMeta) {
    const teacherId = this.requireTeacher(user);
    this.checkTimes(dto.startTime, dto.endTime);
    const klass = await this.access.assertCanManageClass(user, dto.classId);
    const start = toDate(dto.date);
    if (Number.isNaN(start.getTime())) throw new BadRequestException('Ngày dạy không hợp lệ');

    // Danh sách ngày cần tạo
    const dates: Date[] = [start];
    if (dto.repeatWeekly) {
      let until: Date | null = dto.repeatUntil ? toDate(dto.repeatUntil) : null;
      if (!until) {
        const classTerm = klass.termId ? await this.prisma.term.findUnique({ where: { id: klass.termId }, select: { endDate: true } }) : null;
        const term = classTerm ?? (await this.termFor(klass.schoolId, start));
        until = term?.endDate ?? klass.academicYear.endDate ?? new Date(start.getTime() + 15 * 7 * DAY);
      }
      if (until < start) throw new BadRequestException('Ngày kết thúc lặp phải sau ngày bắt đầu');
      for (let d = new Date(start.getTime() + 7 * DAY); d <= until; d = new Date(d.getTime() + 7 * DAY)) {
        dates.push(d);
        if (dates.length >= MAX_OCCURRENCES) break;
      }
    }

    const taken = await this.prisma.timetableEntry.findMany({
      where: { teacherId, period: dto.period, date: { in: dates } },
      select: { date: true, status: true, class: { select: { name: true } } },
    });
    const takenMap = new Map(taken.map((t) => [ymd(t.date), t]));
    if (dates.length === 1 && takenMap.size) {
      const t = taken[0];
      throw new ConflictException(this.conflictMessage(start, dto.period, t.class.name, t.status));
    }
    const free = dates.filter((d) => !takenMap.has(ymd(d)));
    if (!free.length) throw new ConflictException('Tất cả các tuần đã chọn đều trùng lịch với tiết khác');

    const seriesId = dates.length > 1 ? randomUUID() : null;
    const terms = await this.prisma.term.findMany({
      where: { academicYear: { schoolId: klass.schoolId } },
      select: { id: true, startDate: true, endDate: true },
    });
    const termOf = (d: Date) => terms.find((t) => t.startDate <= d && t.endDate >= d)?.id ?? null;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.timetableEntry.createMany({
        data: free.map((d) => ({
          teacherId,
          classId: klass.id,
          termId: termOf(d),
          seriesId,
          subject: dto.subject ?? 'Tin học',
          room: dto.room ?? klass.room ?? null,
          date: d,
          period: dto.period,
          startTime: dto.startTime,
          endTime: dto.endTime,
          status: dto.status ?? 'SCHEDULED',
          note: dto.note ?? null,
        })),
        skipDuplicates: true,
      });
      await this.audit.log(
        { actorId: user.id, action: 'timetable.create', entityType: 'class', entityId: klass.id, metadata: { count: free.length, period: dto.period, repeat: !!dto.repeatWeekly }, ip: meta.ip },
        tx,
      );
      return free.length;
    });

    return {
      created: result,
      seriesId,
      skipped: taken.map((t) => ({ date: ymd(t.date), className: t.class.name })),
    };
  }

  async update(user: AuthUser, id: string, dto: UpdateLessonDto, meta: RequestMeta) {
    const entry = await this.getOwned(user, id);
    const scope = dto.scope ?? 'ONE';
    const startTime = dto.startTime ?? entry.startTime;
    const endTime = dto.endTime ?? entry.endTime;
    this.checkTimes(startTime, endTime);
    if (dto.classId && dto.classId !== entry.classId) await this.access.assertCanManageClass(user, dto.classId);

    const common: Prisma.TimetableEntryUpdateManyMutationInput & { classId?: string } = {
      startTime: dto.startTime,
      endTime: dto.endTime,
      subject: dto.subject,
      room: dto.room === undefined ? undefined : dto.room?.trim() || null,
      note: dto.note === undefined ? undefined : dto.note?.trim() || null,
      color: dto.color === undefined ? undefined : dto.color?.toLowerCase() ?? null,
      labelColor: dto.labelColor === undefined ? undefined : dto.labelColor?.toLowerCase() ?? null,
    };

    if (scope === 'FOLLOWING' && entry.seriesId) {
      if (dto.date || dto.period) throw new BadRequestException('Đổi ngày/tiết chỉ áp dụng cho từng tiết');
      const res = await this.prisma.timetableEntry.updateMany({
        where: { seriesId: entry.seriesId, date: { gte: entry.date }, status: { in: ['SCHEDULED', 'MAKEUP'] } },
        data: { ...common, classId: dto.classId },
      });
      // Trạng thái chỉ đổi cho chính tiết được chọn
      if (dto.status) await this.prisma.timetableEntry.update({ where: { id }, data: { status: dto.status } });
      await this.audit.log({ actorId: user.id, action: 'timetable.update_series', entityType: 'timetable', entityId: id, metadata: { count: res.count }, ip: meta.ip });
      return { updated: res.count };
    }

    // Liên kết bài dạy / giáo án: chỉ của chính giáo viên
    if (dto.curriculumLessonId) {
      const ok = await this.prisma.curriculumLesson.findFirst({
        where: { id: dto.curriculumLessonId, unit: { curriculum: { ownerTeacherId: entry.teacherId, deletedAt: null } } },
        select: { id: true },
      });
      if (!ok) throw new BadRequestException('Bài học không thuộc phân phối chương trình của thầy cô');
    }
    if (dto.lessonPlanId) {
      const ok = await this.prisma.lessonPlan.findFirst({ where: { id: dto.lessonPlanId, teacherId: entry.teacherId, deletedAt: null }, select: { id: true } });
      if (!ok) throw new BadRequestException('Không tìm thấy giáo án');
    }

    const date = dto.date ? toDate(dto.date) : entry.date;
    const period = dto.period ?? entry.period;
    if (dto.date || dto.period) {
      const clash = await this.slotTaken(entry.teacherId, date, period, id);
      if (clash) throw new ConflictException(this.conflictMessage(date, period, clash.class.name, clash.status));
    }
    const termId = dto.date ? (await this.termFor((await this.prisma.class.findUniqueOrThrow({ where: { id: entry.classId } })).schoolId, date))?.id ?? null : undefined;
    const updated = await this.prisma.timetableEntry.update({
      where: { id },
      data: {
        ...common,
        classId: dto.classId,
        status: dto.status,
        date: dto.date ? date : undefined,
        period: dto.period,
        termId,
        curriculumLessonId: dto.curriculumLessonId,
        lessonPlanId: dto.lessonPlanId,
      },
      include: lessonInclude,
    });
    await this.audit.log({ actorId: user.id, action: 'timetable.update', entityType: 'timetable', entityId: id, metadata: { fields: Object.keys(dto) }, ip: meta.ip });
    return updated;
  }

  /** Đổi tiết: giữ tiết gốc (RESCHEDULED) và tạo tiết mới liên kết. */
  async reschedule(user: AuthUser, id: string, dto: Pick<CreateLessonDto, 'date' | 'period' | 'startTime' | 'endTime' | 'room' | 'note'>, meta: RequestMeta) {
    const entry = await this.getOwned(user, id);
    if (entry.status === 'RESCHEDULED') throw new BadRequestException('Tiết này đã được đổi trước đó');
    if (entry.status === 'TAUGHT') throw new BadRequestException('Tiết đã dạy không thể đổi');
    this.checkTimes(dto.startTime, dto.endTime);
    const date = toDate(dto.date);
    const clash = await this.slotTaken(entry.teacherId, date, dto.period);
    if (clash) throw new ConflictException(this.conflictMessage(date, dto.period, clash.class.name, clash.status));
    const klass = await this.prisma.class.findUniqueOrThrow({ where: { id: entry.classId }, select: { schoolId: true } });
    const term = await this.termFor(klass.schoolId, date);
    return this.prisma.$transaction(async (tx) => {
      await tx.timetableEntry.update({ where: { id }, data: { status: 'RESCHEDULED' } });
      const created = await tx.timetableEntry.create({
        data: {
          teacherId: entry.teacherId,
          classId: entry.classId,
          termId: term?.id ?? null,
          subject: entry.subject,
          room: dto.room ?? entry.room,
          note: dto.note ?? entry.note,
          date,
          period: dto.period,
          startTime: dto.startTime,
          endTime: dto.endTime,
          status: 'SCHEDULED',
          curriculumLessonId: entry.curriculumLessonId,
          color: entry.color,
          labelColor: entry.labelColor,
          lessonPlanId: entry.lessonPlanId,
          rescheduledFromId: entry.id,
        },
        include: lessonInclude,
      });
      await this.audit.log({ actorId: user.id, action: 'timetable.reschedule', entityType: 'timetable', entityId: id, metadata: { to: created.id }, ip: meta.ip }, tx);
      return created;
    });
  }

  async remove(user: AuthUser, id: string, scope: 'ONE' | 'FOLLOWING' | 'SERIES' = 'ONE', meta: RequestMeta) {
    const entry = await this.getOwned(user, id);
    let where: Prisma.TimetableEntryWhereInput = { id };
    if (entry.seriesId && scope === 'FOLLOWING') where = { seriesId: entry.seriesId, date: { gte: entry.date }, status: { not: 'TAUGHT' } };
    if (entry.seriesId && scope === 'SERIES') where = { seriesId: entry.seriesId, status: { not: 'TAUGHT' } };
    // Tiết đã dạy (có lịch sử) chỉ xóa khi chọn đúng tiết đó.
    const res = await this.prisma.$transaction(async (tx) => {
      // Gỡ liên kết đổi tiết để không vướng khóa ngoại
      const ids = (await tx.timetableEntry.findMany({ where, select: { id: true } })).map((r) => r.id);
      await tx.timetableEntry.updateMany({ where: { rescheduledFromId: { in: ids } }, data: { rescheduledFromId: null } });
      const r = await tx.timetableEntry.deleteMany({ where: { id: { in: ids } } });
      await this.audit.log({ actorId: user.id, action: 'timetable.delete', entityType: 'timetable', entityId: id, metadata: { scope, count: r.count }, ip: meta.ip }, tx);
      return r.count;
    });
    return { deleted: res };
  }

  // ───────────────────────── Thao tác hàng loạt ─────────────────────────

  /** Chỉ giữ các tiết thuộc chính giáo viên này (id lạ / của người khác bị bỏ qua). */
  private async ownedIds(user: AuthUser, ids: string[]) {
    const teacherId = this.requireTeacher(user);
    const rows = await this.prisma.timetableEntry.findMany({
      where: { id: { in: [...new Set(ids)] }, teacherId },
      select: { id: true, status: true, startTime: true, endTime: true },
    });
    if (!rows.length) throw new NotFoundException('Không tìm thấy tiết nào trong các tiết đã chọn');
    return rows;
  }

  /** Sửa nhiều tiết: màu ô, màu tên lớp, trạng thái, giờ, phòng, ghi chú, môn. Trường không gửi = giữ nguyên. */
  async bulkUpdate(user: AuthUser, dto: BulkUpdateLessonsDto, meta: RequestMeta) {
    const rows = await this.ownedIds(user, dto.ids);
    if (dto.startTime || dto.endTime) {
      for (const r of rows) this.checkTimes(dto.startTime ?? r.startTime, dto.endTime ?? r.endTime);
    }
    const data: Prisma.TimetableEntryUpdateManyMutationInput = {
      startTime: dto.startTime,
      endTime: dto.endTime,
      subject: dto.subject,
      room: dto.room === undefined ? undefined : dto.room?.trim() || null,
      note: dto.note === undefined ? undefined : dto.note?.trim() || null,
      color: dto.color === undefined ? undefined : dto.color?.toLowerCase() ?? null,
      labelColor: dto.labelColor === undefined ? undefined : dto.labelColor?.toLowerCase() ?? null,
    };
    const ids = rows.map((r) => r.id);
    // Tiết "đã đổi đi" giữ nguyên trạng thái để không gãy liên kết đổi tiết
    const statusIds = dto.status ? rows.filter((r) => r.status !== 'RESCHEDULED').map((r) => r.id) : [];
    const skippedStatus = dto.status ? rows.length - statusIds.length : 0;
    const updated = await this.prisma.$transaction(async (tx) => {
      const hasData = Object.values(data).some((v) => v !== undefined);
      const r = hasData ? await tx.timetableEntry.updateMany({ where: { id: { in: ids } }, data }) : { count: 0 };
      if (dto.status && statusIds.length) await tx.timetableEntry.updateMany({ where: { id: { in: statusIds } }, data: { status: dto.status } });
      const fields = Object.keys(dto).filter((k) => k !== 'ids');
      await this.audit.log({ actorId: user.id, action: 'timetable.bulk_update', entityType: 'timetable', entityId: null, metadata: { count: ids.length, fields }, ip: meta.ip }, tx);
      return Math.max(r.count, statusIds.length);
    });
    return { updated, skipped: dto.ids.length - rows.length, skippedStatus };
  }

  /** Xoá nhiều tiết đã chọn (kể cả tiết đã dạy — vì thầy cô chọn đích danh). */
  async bulkRemove(user: AuthUser, dto: BulkDeleteLessonsDto, meta: RequestMeta) {
    const ids = (await this.ownedIds(user, dto.ids)).map((r) => r.id);
    const deleted = await this.prisma.$transaction(async (tx) => {
      await tx.timetableEntry.updateMany({ where: { rescheduledFromId: { in: ids } }, data: { rescheduledFromId: null } });
      const r = await tx.timetableEntry.deleteMany({ where: { id: { in: ids } } });
      await this.audit.log({ actorId: user.id, action: 'timetable.bulk_delete', entityType: 'timetable', entityId: null, metadata: { count: r.count }, ip: meta.ip }, tx);
      return r.count;
    });
    return { deleted };
  }

  // ───────────────────────── Sự kiện cá nhân ─────────────────────────

  async createEvent(user: AuthUser, dto: CreateEventDto, meta: RequestMeta) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (endAt <= startAt) throw new BadRequestException('Thời gian kết thúc phải sau thời gian bắt đầu');
    if (dto.classId) await this.access.assertCanManageClass(user, dto.classId);
    const ev = await this.prisma.calendarEvent.create({
      data: {
        ownerId: user.id,
        type: dto.type,
        title: dto.title,
        description: dto.description,
        location: dto.location,
        classId: dto.classId,
        startAt,
        endAt,
        allDay: dto.allDay ?? false,
        color: dto.color ?? null,
      },
      include: { class: { select: { id: true, name: true } } },
    });
    await this.audit.log({ actorId: user.id, action: 'calendar.create', entityType: 'calendar_event', entityId: ev.id, metadata: { type: dto.type }, ip: meta.ip });
    return ev;
  }

  /**
   * Kéo thả tiết sang ô khác.
   *  - ONE: chỉ tiết này; ô đích đã có tiết khác → swap=true để đổi chỗ hai tiết, nếu không báo trùng.
   *  - FOLLOWING: tiết này và các tuần sau cùng chuỗi lặp (dịch trong cùng tuần, cùng tiết mới).
   * Giờ học lấy theo giờ chuông của tiết mới. Tiết đã dạy / đã đổi không kéo được.
   */
  async move(user: AuthUser, id: string, dto: MoveLessonDto, meta: RequestMeta) {
    const entry = await this.getOwned(user, id);
    if (entry.status === 'TAUGHT' || entry.status === 'RESCHEDULED') {
      throw new BadRequestException('Tiết đã dạy hoặc đã đổi không chuyển được. Hãy hoàn tác trạng thái trước.');
    }
    const target = toDate(dto.date);
    // Giờ theo khung giờ riêng của giáo viên (giảng viên, buổi tối…); tiết ngoài khung → giữ giờ hiện tại của tiết
    const bell = bellOf(await this.bellSchedule(user), dto.period) ?? (dto.period >= 1 && dto.period <= MAX_PERIODS ? { start: entry.startTime, end: entry.endTime } : undefined);
    if (!bell) throw new BadRequestException('Tiết không hợp lệ');
    if (ymd(target) === ymd(entry.date) && dto.period === entry.period) return { moved: 0 };
    const school = (await this.prisma.class.findUniqueOrThrow({ where: { id: entry.classId }, select: { schoolId: true } })).schoolId;
    const scope = dto.scope ?? 'ONE';

    if (scope === 'FOLLOWING' && entry.seriesId) {
      const delta = Math.round((target.getTime() - entry.date.getTime()) / DAY);
      if (Math.abs(delta) > 6) throw new BadRequestException('Chuyển cả chuỗi chỉ trong cùng một tuần (đổi thứ hoặc đổi tiết)');
      const members = await this.prisma.timetableEntry.findMany({
        where: { seriesId: entry.seriesId, date: { gte: entry.date }, status: { in: ['SCHEDULED', 'MAKEUP', 'CANCELLED'] } },
        orderBy: { date: 'asc' },
      });
      const ids = members.map((m) => m.id);
      const plans = members.map((m) => ({ m, date: new Date(m.date.getTime() + delta * DAY) }));
      const clashes = await this.prisma.timetableEntry.findMany({
        where: { teacherId: entry.teacherId, period: dto.period, date: { in: plans.map((p) => p.date) }, id: { notIn: ids } },
        select: { date: true, class: { select: { name: true } } },
      });
      if (clashes.length) {
        const list = clashes.map((c) => `${ymd(c.date).split('-').reverse().slice(0, 2).join('/')} (lớp ${c.class.name})`).join(', ');
        throw new ConflictException(`Không chuyển được cả chuỗi vì trùng tiết ${dto.period} vào: ${list}. Hãy chuyển riêng tiết này hoặc xử lý các tiết trùng trước.`);
      }
      await this.prisma.$transaction(async (tx) => {
        for (const p of plans) {
          const term = await this.termFor(school, p.date);
          await tx.timetableEntry.update({
            where: { id: p.m.id },
            data: { date: p.date, period: dto.period, startTime: bell.start, endTime: bell.end, termId: term?.id ?? null },
          });
        }
      });
      await this.audit.log({ actorId: user.id, action: 'timetable.move_series', entityType: 'timetable', entityId: id, metadata: { count: plans.length, delta, period: dto.period }, ip: meta.ip });
      return { moved: plans.length };
    }

    const other = await this.prisma.timetableEntry.findFirst({
      where: { teacherId: entry.teacherId, date: target, period: dto.period, id: { not: id } },
      include: { class: { select: { name: true } } },
    });
    if (other && !dto.swap) throw new ConflictException(this.conflictMessage(target, dto.period, other.class.name, other.status));
    if (other && (other.status === 'TAUGHT' || other.status === 'RESCHEDULED')) {
      throw new ConflictException(`Không đổi chỗ được: tiết của lớp ${other.class.name} ở ô đích đã dạy hoặc đã đổi`);
    }
    const termTarget = await this.termFor(school, target);
    await this.prisma.$transaction(async (tx) => {
      if (other) {
        // Đổi chỗ: tạm đưa tiết này ra ô trống (tiết 0) để không vi phạm ràng buộc trùng
        await tx.timetableEntry.update({ where: { id }, data: { period: 0 } });
        const termOrig = await this.termFor(school, entry.date);
        await tx.timetableEntry.update({
          where: { id: other.id },
          data: { date: entry.date, period: entry.period, startTime: entry.startTime, endTime: entry.endTime, termId: termOrig?.id ?? null },
        });
      }
      await tx.timetableEntry.update({
        where: { id },
        data: { date: target, period: dto.period, startTime: bell.start, endTime: bell.end, termId: termTarget?.id ?? null },
      });
    });
    await this.audit.log({
      actorId: user.id,
      action: other ? 'timetable.swap' : 'timetable.move',
      entityType: 'timetable',
      entityId: id,
      metadata: { to: dto.date, period: dto.period, swappedWith: other?.id ?? null },
      ip: meta.ip,
    });
    return { moved: other ? 2 : 1 };
  }

  async updateEvent(user: AuthUser, id: string, dto: UpdateEventDto) {
    const ev = await this.prisma.calendarEvent.findUnique({ where: { id } });
    if (!ev || ev.ownerId !== user.id) throw new NotFoundException('Không tìm thấy sự kiện');
    const startAt = dto.startAt ? new Date(dto.startAt) : ev.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : ev.endAt;
    if (endAt <= startAt) throw new BadRequestException('Thời gian kết thúc phải sau thời gian bắt đầu');
    if (dto.classId) await this.access.assertCanManageClass(user, dto.classId);
    return this.prisma.calendarEvent.update({
      where: { id },
      data: {
        type: dto.type,
        title: dto.title,
        description: dto.description,
        location: dto.location,
        classId: dto.classId,
        startAt,
        endAt,
        allDay: dto.allDay,
        color: dto.color,
      },
      include: { class: { select: { id: true, name: true } } },
    });
  }

  async removeEvent(user: AuthUser, id: string) {
    const ev = await this.prisma.calendarEvent.findUnique({ where: { id } });
    if (!ev || ev.ownerId !== user.id) throw new NotFoundException('Không tìm thấy sự kiện');
    await this.prisma.calendarEvent.delete({ where: { id } });
  }
}
