import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { Clean, cleanPeriods, covers, DAY, dmy, schoolOf, spansMeet, spanText, todayVN, toDay, toRange, vi, xlsx, YMD, ymdOf } from './office-common';
import { OfficeRangeQueryDto, sheet } from './office-records';

export const LEAVE_KINDS = { SICK: 'Ốm', PERSONAL: 'Việc riêng', DUTY: 'Đi công tác, tập huấn', MATERNITY: 'Thai sản', OTHER: 'Lý do khác' } as const;
type LeaveKind = keyof typeof LEAVE_KINDS;

export class CoverDayQueryDto {
  @IsOptional()
  @Matches(YMD, { message: 'Ngày không hợp lệ' })
  date?: string;
}

export class TeacherLeaveDto {
  @IsUUID()
  teacherId: string;

  @IsIn(Object.keys(LEAVE_KINDS), { message: 'Chọn lý do nghỉ' })
  kind: LeaveKind;

  @Matches(YMD, { message: 'Ngày bắt đầu không hợp lệ' })
  fromDate: string;

  @Matches(YMD, { message: 'Ngày kết thúc không hợp lệ' })
  toDate: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(15, { each: true })
  periods?: number[];

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class AssignCoverDto {
  /** Bỏ trống = lớp tự học */
  @IsOptional()
  @IsUUID()
  substituteId?: string | null;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(255)
  note?: string;

  /** Người dạy thay đang bận giờ đó mà vẫn xếp (gộp lớp, trông hai lớp) */
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export interface Candidate {
  id: string;
  name: string;
  phone: string | null;
  /** Lý do đang bận; null = rảnh */
  busy: string | null;
  sameSubject: boolean;
  knowsClass: boolean;
  /** Số tiết đã dạy thay trong tháng */
  covered: number;
  /** Tuần này có nhập thời khóa biểu; không có thì chưa chắc rảnh thật */
  planned: boolean;
}

/** Rảnh trước; rồi cùng môn, đã dạy lớp này, có lịch rõ ràng, dạy thay ít hơn */
export function rankCandidates(list: Candidate[]): Candidate[] {
  return [...list].sort(
    (a, b) => Number(!!a.busy) - Number(!!b.busy) || Number(b.sameSubject) - Number(a.sameSubject) || Number(b.planned) - Number(a.planned) || Number(b.knowsClass) - Number(a.knowsClass) || a.covered - b.covered || vi(a.name, b.name),
  );
}

const norm = (s: string) => s.normalize('NFC').trim().toLowerCase();
const isOff = (status: string) => status === 'CANCELLED' || status === 'RESCHEDULED';
const NAME = { select: { userId: true, user: { select: { profile: { select: { fullName: true, displayName: true, phone: true } } } } } } as const;
const nameOf = (t: { user: { profile: { fullName: string; displayName: string | null } | null } }) => t.user.profile?.displayName ?? t.user.profile?.fullName ?? '';
const LIVE = { deletedAt: null, user: { deletedAt: null, status: 'ACTIVE' } } satisfies Prisma.TeacherWhereInput;

@Injectable()
export class OfficeCoverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /** Một ngày: ai nghỉ, tiết nào cần người, ai dạy thay được */
  async day(user: AuthUser, ymd = todayVN()) {
    const schoolId = schoolOf(user);
    const date = toDay(ymd);
    const near = { gte: new Date(date.getTime() - 14 * DAY), lte: new Date(date.getTime() + 14 * DAY) };
    const month = { gte: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)), lte: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)) };
    const [leaves, entries, teachers] = await Promise.all([
      this.prisma.teacherLeave.findMany({ where: { schoolId, fromDate: { lte: date }, toDate: { gte: date }, teacher: LIVE }, include: { teacher: NAME }, orderBy: { createdAt: 'asc' } }),
      this.prisma.timetableEntry.findMany({
        where: { date, class: { schoolId, deletedAt: null } },
        orderBy: [{ startTime: 'asc' }, { class: { name: 'asc' } }],
        select: { id: true, teacherId: true, classId: true, period: true, startTime: true, endTime: true, subject: true, room: true, status: true, class: { select: { name: true } }, substitute: { select: { substituteId: true, note: true } } },
      }),
      this.prisma.teacher.findMany({ where: { schoolId, ...LIVE }, select: { id: true, ...NAME.select } }),
    ]);
    const [recent, counts] = await Promise.all([
      this.prisma.timetableEntry.findMany({ where: { date: near, class: { schoolId, deletedAt: null } }, distinct: ['teacherId', 'classId', 'subject'], select: { teacherId: true, classId: true, subject: true } }),
      this.prisma.lessonSubstitute.groupBy({ by: ['substituteId'], where: { schoolId, substituteId: { not: null }, timetableEntry: { date: month, status: { notIn: ['CANCELLED', 'RESCHEDULED'] } } }, _count: { _all: true } }),
    ]);
    const covered = new Map(counts.map((c) => [c.substituteId, c._count._all]));
    const people = new Map(teachers.map((t) => [t.id, { name: nameOf(t), phone: t.user.profile?.phone ?? null }]));
    const away = (teacherId: string, period: number) => leaves.some((l) => l.teacherId === teacherId && covers(l, date, period));
    const active = entries.filter((e) => !isOff(e.status));

    const lessons = entries
      .filter((e) => away(e.teacherId, e.period))
      .map((e) => {
        const off = isOff(e.status);
        const at = active.filter((x) => x.id !== e.id && x.startTime < e.endTime && e.startTime < x.endTime);
        const sub = e.substitute;
        const candidates = off
          ? []
          : teachers
              .filter((t) => t.id !== e.teacherId && !away(t.id, e.period))
              .map((t): Candidate => {
                const own = at.find((x) => x.teacherId === t.id);
                const other = at.find((x) => x.substitute?.substituteId === t.id && away(x.teacherId, x.period));
                const seen = recent.filter((r) => r.teacherId === t.id);
                return {
                  id: t.id,
                  ...people.get(t.id)!,
                  busy: own ? `đang dạy ${own.class.name}` : other ? `đang dạy thay ${other.class.name}` : null,
                  sameSubject: seen.some((r) => norm(r.subject) === norm(e.subject)),
                  knowsClass: seen.some((r) => r.classId === e.classId),
                  covered: covered.get(t.id) ?? 0,
                  planned: seen.length > 0,
                };
              });
        return {
          id: e.id,
          classId: e.classId,
          className: e.class.name,
          period: e.period,
          startTime: e.startTime,
          endTime: e.endTime,
          subject: e.subject,
          room: e.room,
          teacherId: e.teacherId,
          teacher: people.get(e.teacherId)?.name ?? '',
          off,
          cover: sub
            ? {
                substituteId: sub.substituteId,
                name: sub.substituteId ? (people.get(sub.substituteId)?.name ?? 'Giáo viên đã khóa tài khoản') : null,
                phone: sub.substituteId ? (people.get(sub.substituteId)?.phone ?? null) : null,
                note: sub.note,
                // Xếp xong thì người dạy thay lại nghỉ, hoặc lịch của họ đổi
                problem: !sub.substituteId ? null : !people.has(sub.substituteId) ? 'Tài khoản đã khóa' : away(sub.substituteId, e.period) ? 'Người dạy thay cũng nghỉ' : (candidates.find((c) => c.id === sub.substituteId)?.busy ?? null),
              }
            : null,
          candidates: rankCandidates(candidates),
        };
      });
    return {
      date: ymd,
      today: todayVN(),
      leaves: leaves.map((l) => ({ ...this.leaveView(l), lessons: lessons.filter((x) => x.teacherId === l.teacherId && covers(l, date, x.period)).length })),
      lessons,
      teachers: teachers.map((t) => ({ id: t.id, name: people.get(t.id)!.name })).sort((a, b) => vi(a.name, b.name)),
      periods: [...new Set(entries.map((e) => e.period))].sort((a, b) => a - b),
    };
  }

  private leaveView(l: { id: string; teacherId: string; kind: string; fromDate: Date; toDate: Date; periods: number[]; reason: string; teacher: Prisma.TeacherGetPayload<typeof NAME> }) {
    return { id: l.id, teacherId: l.teacherId, teacher: nameOf(l.teacher), phone: l.teacher.user.profile?.phone ?? null, kind: l.kind, fromDate: ymdOf(l.fromDate), toDate: ymdOf(l.toDate), periods: l.periods, reason: l.reason };
  }

  /** Các đợt nghỉ từ hôm nay trở đi và số tiết còn chưa xếp */
  async upcoming(user: AuthUser) {
    const schoolId = schoolOf(user);
    const today = toDay(todayVN());
    const leaves = await this.prisma.teacherLeave.findMany({ where: { schoolId, toDate: { gte: today }, teacher: LIVE }, orderBy: { fromDate: 'asc' }, take: 200, include: { teacher: NAME } });
    if (!leaves.length) return [];
    const entries = await this.prisma.timetableEntry.findMany({
      where: { teacherId: { in: leaves.map((l) => l.teacherId) }, date: { gte: today }, status: { notIn: ['CANCELLED', 'RESCHEDULED'] }, class: { schoolId, deletedAt: null } },
      orderBy: [{ date: 'asc' }],
      select: { teacherId: true, date: true, period: true, substitute: { select: { timetableEntryId: true } } },
    });
    return leaves.map((l) => {
      const mine = entries.filter((e) => e.teacherId === l.teacherId && covers(l, e.date, e.period));
      const open = mine.filter((e) => !e.substitute);
      return { ...this.leaveView(l), lessons: mine.length, open: open.length, openDays: [...new Set(open.map((e) => ymdOf(e.date)))].slice(0, 31) };
    });
  }

  private async checkLeave(schoolId: string, dto: TeacherLeaveDto, exceptId?: string) {
    const { from, to } = toRange(dto.fromDate, dto.toDate, 366);
    const span = { fromDate: from, toDate: to, periods: cleanPeriods(dto.periods) };
    const teacher = await this.prisma.teacher.findFirst({ where: { id: dto.teacherId, schoolId, ...LIVE }, select: { id: true } });
    if (!teacher) throw new NotFoundException('Không tìm thấy giáo viên trong trường');
    const others = await this.prisma.teacherLeave.findMany({ where: { teacherId: dto.teacherId, schoolId, fromDate: { lte: to }, toDate: { gte: from }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    const hit = others.find((o) => spansMeet(o, span));
    if (hit) throw new ConflictException(`Giáo viên này đã được ghi nghỉ ${spanText(hit.fromDate, hit.toDate, hit.periods)}. Sửa đợt nghỉ đó thay vì thêm mới.`);
    return { teacherId: dto.teacherId, kind: dto.kind, reason: dto.reason ?? '', ...span };
  }

  async createLeave(user: AuthUser, dto: TeacherLeaveDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const data = await this.checkLeave(schoolId, dto);
    const l = await this.prisma.teacherLeave.create({ data: { schoolId, ...data }, select: { id: true } });
    await this.audit.log({ actorId: user.id, action: 'office.teacher_leave', entityType: 'teacher', entityId: dto.teacherId, metadata: { from: dto.fromDate, to: dto.toDate }, ip: meta.ip });
    return l;
  }

  private async findLeave(schoolId: string, id: string) {
    const l = await this.prisma.teacherLeave.findFirst({ where: { id, schoolId } });
    if (!l) throw new NotFoundException('Không tìm thấy đợt nghỉ, có thể đã bị xóa');
    return l;
  }

  async updateLeave(user: AuthUser, id: string, dto: TeacherLeaveDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const old = await this.findLeave(schoolId, id);
    if (old.teacherId !== dto.teacherId) throw new BadRequestException('Không đổi giáo viên của đợt nghỉ. Xóa đợt này rồi ghi đợt mới.');
    const data = await this.checkLeave(schoolId, dto, id);
    await this.prisma.teacherLeave.update({ where: { id }, data });
    const released = await this.release(user, schoolId, old);
    await this.audit.log({ actorId: user.id, action: 'office.teacher_leave_update', entityType: 'teacher', entityId: dto.teacherId, metadata: { from: dto.fromDate, to: dto.toDate, released }, ip: meta.ip });
    return { released };
  }

  async deleteLeave(user: AuthUser, id: string, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const old = await this.findLeave(schoolId, id);
    await this.prisma.teacherLeave.delete({ where: { id } });
    const released = await this.release(user, schoolId, old);
    await this.audit.log({ actorId: user.id, action: 'office.teacher_leave_delete', entityType: 'teacher', entityId: old.teacherId, metadata: { released }, ip: meta.ip });
    return { released };
  }

  /** Giáo viên đi dạy lại sớm: bỏ người dạy thay ở các tiết không còn nằm trong đợt nghỉ nào, báo cho họ biết. */
  private async release(user: AuthUser, schoolId: string, old: { teacherId: string; fromDate: Date; toDate: Date }): Promise<number> {
    const [rows, leaves] = await Promise.all([
      this.prisma.lessonSubstitute.findMany({
        where: { schoolId, timetableEntry: { teacherId: old.teacherId, date: { gte: old.fromDate, lte: old.toDate } } },
        include: { substitute: { select: { userId: true } }, timetableEntry: { select: { date: true, period: true, startTime: true, subject: true, class: { select: { name: true } } } } },
      }),
      this.prisma.teacherLeave.findMany({ where: { teacherId: old.teacherId, schoolId } }),
    ]);
    const gone = rows.filter((r) => !leaves.some((l) => covers(l, r.timetableEntry.date, r.timetableEntry.period)));
    if (!gone.length) return 0;
    await this.prisma.lessonSubstitute.deleteMany({ where: { timetableEntryId: { in: gone.map((g) => g.timetableEntryId) } } });
    // Gom theo người, mỗi người một thông báo
    const byUser = new Map<string, string[]>();
    const today = todayVN();
    for (const g of gone) if (g.substitute && ymdOf(g.timetableEntry.date) >= today) byUser.set(g.substitute.userId, [...(byUser.get(g.substitute.userId) ?? []), this.lessonText(g.timetableEntry)]);
    for (const [userId, list] of byUser) await this.tell(user, userId, 'Không cần dạy thay nữa', `Giáo viên đã đi dạy lại. Thầy cô không phải dạy: ${list.join('; ')}.`);
    return gone.length;
  }

  private lessonText(e: { date: Date; period: number; startTime: string; subject: string; class: { name: string } }) {
    return `tiết ${e.period} (${e.startTime}) ngày ${dmy(ymdOf(e.date))}, lớp ${e.class.name}, môn ${e.subject}`;
  }

  private tell(user: AuthUser, userId: string, title: string, body: string, link?: string) {
    return this.notifications.notify({ type: 'TEACHER_ANNOUNCEMENT', title, body, link, senderId: user.id, userIds: [userId] });
  }

  private async entry(schoolId: string, id: string) {
    const e = await this.prisma.timetableEntry.findFirst({
      where: { id, class: { schoolId, deletedAt: null } },
      select: {
        id: true, teacherId: true, classId: true, date: true, period: true, startTime: true, endTime: true, subject: true, room: true, status: true,
        class: { select: { name: true } },
        teacher: NAME,
        substitute: { select: { substituteId: true, note: true, substitute: { select: { userId: true } } } },
      },
    });
    if (!e) throw new NotFoundException('Tiết này không còn trong thời khóa biểu. Tải lại trang.');
    return e;
  }

  async assign(user: AuthUser, entryId: string, dto: AssignCoverDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const e = await this.entry(schoolId, entryId);
    if (isOff(e.status)) throw new BadRequestException('Tiết này đã được giáo viên cho nghỉ, không cần dạy thay');
    const leaves = await this.prisma.teacherLeave.findMany({ where: { schoolId, fromDate: { lte: e.date }, toDate: { gte: e.date } } });
    const away = (teacherId: string, period: number) => leaves.some((l) => l.teacherId === teacherId && covers(l, e.date, period));
    if (!away(e.teacherId, e.period)) throw new BadRequestException('Giáo viên của tiết này không nghỉ. Tải lại trang.');

    const subId = dto.substituteId ?? null;
    let sub: { userId: string } | null = null;
    if (subId) {
      if (subId === e.teacherId) throw new BadRequestException('Không thể chọn chính giáo viên đang nghỉ');
      sub = await this.prisma.teacher.findFirst({ where: { id: subId, schoolId, ...LIVE }, select: { userId: true } });
      if (!sub) throw new NotFoundException('Không tìm thấy giáo viên trong trường');
      if (away(subId, e.period)) throw new ConflictException('Giáo viên này cũng nghỉ tiết đó');
      if (!dto.force) {
        const at = await this.prisma.timetableEntry.findMany({
          where: { date: e.date, id: { not: e.id }, startTime: { lt: e.endTime }, endTime: { gt: e.startTime }, status: { notIn: ['CANCELLED', 'RESCHEDULED'] }, OR: [{ teacherId: subId }, { substitute: { substituteId: subId } }] },
          select: { teacherId: true, period: true, class: { select: { name: true } } },
        });
        const hit = at.find((x) => x.teacherId === subId || away(x.teacherId, x.period));
        if (hit) throw new ConflictException(`Giáo viên này đang có tiết ở lớp ${hit.class.name} cùng giờ`);
      }
    }
    const data = { substituteId: subId, note: dto.note ?? '' };
    await this.prisma.lessonSubstitute.upsert({ where: { timetableEntryId: e.id }, create: { timetableEntryId: e.id, schoolId, ...data }, update: data });
    await this.audit.log({ actorId: user.id, action: 'office.cover_assign', entityType: 'timetable_entry', entityId: e.id, metadata: { substituteId: subId }, ip: meta.ip });

    if (ymdOf(e.date) >= todayVN()) {
      const before = e.substitute;
      if (before?.substitute && before.substituteId !== subId) await this.tell(user, before.substitute.userId, 'Không cần dạy thay nữa', `Đã đổi người khác: ${this.lessonText(e)}.`);
      if (sub && (before?.substituteId !== subId || before?.note !== data.note)) {
        await this.tell(user, sub.userId, `Dạy thay lớp ${e.class.name}`, `Nhờ thầy cô dạy thay ${nameOf(e.teacher)}: ${this.lessonText(e)}${e.room ? `, ${/^ph[oò]ng/i.test(e.room.normalize('NFC')) ? '' : 'phòng '}${e.room}` : ''}.${data.note ? ` Dặn dò: ${data.note}.` : ''} Tới giờ, bấm vào đây để điểm danh.`, `/teacher/attendance/${e.classId}?date=${ymdOf(e.date)}&entry=${e.id}`);
      }
    }
    return { ok: true };
  }

  async unassign(user: AuthUser, entryId: string, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const e = await this.entry(schoolId, entryId);
    await this.prisma.lessonSubstitute.deleteMany({ where: { timetableEntryId: e.id } });
    if (e.substitute?.substitute && ymdOf(e.date) >= todayVN()) await this.tell(user, e.substitute.substitute.userId, 'Không cần dạy thay nữa', `Đã bỏ phân công: ${this.lessonText(e)}.`);
    await this.audit.log({ actorId: user.id, action: 'office.cover_remove', entityType: 'timetable_entry', entityId: e.id, ip: meta.ip });
    return { ok: true };
  }

  /** Tổng hợp để tính tiết dạy thay: ai nghỉ bao nhiêu tiết, ai dạy thay bao nhiêu tiết */
  async summary(user: AuthUser, q: { from: string; to: string }) {
    const schoolId = schoolOf(user);
    const { from, to } = toRange(q.from, q.to, 370);
    const leaves = await this.prisma.teacherLeave.findMany({ where: { schoolId, fromDate: { lte: to }, toDate: { gte: from } } });
    const [entries, teachers] = await Promise.all([
      leaves.length
        ? this.prisma.timetableEntry.findMany({
            where: { date: { gte: from, lte: to }, teacherId: { in: [...new Set(leaves.map((l) => l.teacherId))] }, status: { notIn: ['CANCELLED', 'RESCHEDULED'] }, class: { schoolId, deletedAt: null } },
            orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
            select: { teacherId: true, date: true, period: true, subject: true, class: { select: { name: true } }, substitute: { select: { substituteId: true, note: true } } },
          })
        : [],
      this.prisma.teacher.findMany({ where: { schoolId }, select: { id: true, ...NAME.select } }),
    ]);
    const names = new Map(teachers.map((t) => [t.id, nameOf(t)]));
    const rows = new Map<string, { teacherId: string; name: string; missed: number; days: Set<string>; taught: number }>();
    const row = (id: string) => {
      const r = rows.get(id) ?? { teacherId: id, name: names.get(id) ?? '', missed: 0, days: new Set<string>(), taught: 0 };
      rows.set(id, r);
      return r;
    };
    const detail = entries
      .filter((e) => leaves.some((l) => l.teacherId === e.teacherId && covers(l, e.date, e.period)))
      .map((e) => {
        const off = row(e.teacherId);
        off.missed++;
        off.days.add(ymdOf(e.date));
        const subId = e.substitute?.substituteId;
        if (subId) row(subId).taught++;
        return { date: ymdOf(e.date), period: e.period, className: e.class.name, subject: e.subject, teacher: names.get(e.teacherId) ?? '', cover: subId ? (names.get(subId) ?? '') : e.substitute ? 'Tự học' : 'Chưa xếp', note: e.substitute?.note ?? '' };
      });
    return {
      teachers: [...rows.values()].map((r) => ({ ...r, days: r.days.size })).sort((a, b) => b.taught - a.taught || b.missed - a.missed || vi(a.name, b.name)),
      detail,
      open: detail.filter((d) => d.cover === 'Chưa xếp').length,
      self: detail.filter((d) => d.cover === 'Tự học').length,
    };
  }

  async summaryExcel(user: AuthUser, q: { from: string; to: string }) {
    const d = await this.summary(user, q);
    const wb = new ExcelJS.Workbook();
    const span = `từ ${dmy(q.from)} đến ${dmy(q.to)}`;
    sheet(wb, 'Tổng hợp', `Tổng hợp nghỉ và dạy thay ${span}`, ['STT', 'Giáo viên', 'Số tiết dạy thay', 'Số tiết nghỉ', 'Số ngày có tiết nghỉ'], [6, 32, 18, 14, 22], d.teachers.map((t, i) => [i + 1, t.name, t.taught, t.missed, t.days]));
    sheet(wb, 'Từng tiết', `Các tiết giáo viên nghỉ ${span}`, ['STT', 'Ngày', 'Tiết', 'Lớp', 'Môn', 'Giáo viên nghỉ', 'Người dạy thay', 'Ghi chú'], [6, 13, 8, 12, 20, 28, 28, 36], d.detail.map((x, i) => [i + 1, dmy(x.date), x.period, x.className, x.subject, x.teacher, x.cover, x.note]));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}

@ApiTags('Office')
@ApiBearerAuth()
@Roles('OFFICE')
@Controller('office/cover')
export class OfficeCoverController {
  constructor(private readonly cover: OfficeCoverService) {}

  @Get()
  @ApiOperation({ summary: 'Dạy thay trong ngày: giáo viên nghỉ, tiết cần người, người dạy được' })
  day(@CurrentUser() user: AuthUser, @Query() q: CoverDayQueryDto) {
    return this.cover.day(user, q.date);
  }

  @Get('upcoming')
  upcoming(@CurrentUser() user: AuthUser) {
    return this.cover.upcoming(user);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return this.cover.summary(user, q);
  }

  @Get('summary/export')
  async summaryExport(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return xlsx(await this.cover.summaryExcel(user, q), 'day-thay');
  }

  @Post('leaves')
  createLeave(@CurrentUser() user: AuthUser, @Body() dto: TeacherLeaveDto, @ReqMeta() meta: RequestMeta) {
    return this.cover.createLeave(user, dto, meta);
  }

  @Put('leaves/:id')
  updateLeave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TeacherLeaveDto, @ReqMeta() meta: RequestMeta) {
    return this.cover.updateLeave(user, id, dto, meta);
  }

  @Delete('leaves/:id')
  deleteLeave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.cover.deleteLeave(user, id, meta);
  }

  @Put('lessons/:id')
  assign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignCoverDto, @ReqMeta() meta: RequestMeta) {
    return this.cover.assign(user, id, dto, meta);
  }

  @Delete('lessons/:id')
  unassign(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.cover.unassign(user, id, meta);
  }
}
