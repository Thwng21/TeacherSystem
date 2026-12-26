import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService, type Tx } from '../prisma/prisma.service';
import { readGuardians } from '../students/contact';
import { Clean, cleanPeriods, covers, dmy, schoolOf, spansMeet, spanText, todayVN, toDay, toRange, vi, xlsx, YMD, ymdOf } from './office-common';
import { OfficeRangeQueryDto, sheet } from './office-records';

export class StudentLeaveDto {
  @IsUUID()
  studentId: string;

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

  @Clean()
  @IsString()
  @MinLength(1, { message: 'Nhập lý do nghỉ' })
  @MaxLength(200)
  reason: string;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(120)
  reportedBy?: string;
}

export const MOVE_KINDS = { OUT: 'Chuyển trường', DROP: 'Thôi học', IN: 'Chuyển đến' } as const;

export class StudentMoveDto {
  @IsUUID()
  studentId: string;

  @IsIn(Object.keys(MOVE_KINDS), { message: 'Chọn loại' })
  kind: keyof typeof MOVE_KINDS;

  @Matches(YMD, { message: 'Ngày không hợp lệ' })
  date: string;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(200)
  place?: string;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class CollectionItemDto {
  @IsOptional()
  @Matches(/^[a-z0-9]{1,12}$/)
  id?: string;

  @Clean()
  @IsString()
  @MinLength(1, { message: 'Tên giấy tờ không được để trống' })
  @MaxLength(60)
  name: string;
}

export class CollectionDto {
  @Clean()
  @IsString()
  @MinLength(2, { message: 'Đặt tên cho đợt thu' })
  @MaxLength(150)
  title: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Thêm ít nhất một loại giấy tờ' })
  @ArrayMaxSize(15, { message: 'Tối đa 15 loại giấy tờ mỗi đợt' })
  @ValidateNested({ each: true })
  @Type(() => CollectionItemDto)
  items: CollectionItemDto[];

  @IsArray()
  @ArrayMinSize(1, { message: 'Chọn ít nhất một lớp' })
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  classIds: string[];

  @IsOptional()
  @ValidateIf((o: CollectionDto) => !!o.dueDate)
  @Matches(YMD, { message: 'Hạn nộp không hợp lệ' })
  dueDate?: string | null;
}

export class MarkDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3000)
  @IsUUID('all', { each: true })
  studentIds: string[];

  @Matches(/^[a-z0-9]{1,12}$/)
  itemId: string;

  @IsIn(['DONE', 'EXEMPT', 'NONE'])
  state: 'DONE' | 'EXEMPT' | 'NONE';
}

export class RemindDto {
  @IsOptional()
  @IsUUID()
  classId?: string;
}

export class CloseDto {
  @IsIn(['close', 'open'])
  action: 'close' | 'open';
}

interface Item {
  id: string;
  name: string;
}

const STUDENT = {
  select: {
    id: true,
    studentCode: true,
    dateOfBirth: true,
    user: { select: { id: true, status: true, profile: { select: { fullName: true } } } },
    contact: { select: { guardians: true } },
    memberships: { where: { status: 'ACTIVE' as const, class: { deletedAt: null, academicYear: { isCurrent: true } } }, select: { class: { select: { id: true, name: true } } } },
  },
};
type StudentRow = Prisma.StudentGetPayload<typeof STUDENT>;
const fullName = (s: { studentCode: string; user: { profile: { fullName: string } | null } }) => s.user.profile?.fullName ?? s.studentCode;
const classesOf = (s: StudentRow) => s.memberships.map((m) => m.class.name).sort(vi).join(', ');
const phoneOf = (v: Prisma.JsonValue | undefined) => {
  const g = readGuardians(v).find((x) => x.phone);
  return g ? { name: [g.relation, g.name].filter(Boolean).join(' '), phone: g.phone } : null;
};

/** Món nào em còn thiếu: chưa nộp và không được miễn */
export const missingItems = (items: Item[], done: Record<string, string> | undefined) => items.filter((i) => !done?.[i.id]);

@Injectable()
export class OfficeStudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  private async student(schoolId: string, id: string): Promise<StudentRow> {
    const s = await this.prisma.student.findFirst({ where: { id, schoolId, deletedAt: null }, ...STUDENT });
    if (!s) throw new NotFoundException('Không tìm thấy học sinh trong trường');
    return s;
  }

  // ───────────────────────── Đơn xin nghỉ ─────────────────────────

  async leaves(user: AuthUser, q: { from: string; to: string; classId?: string }) {
    const schoolId = schoolOf(user);
    const { from, to } = toRange(q.from, q.to, 370);
    const rows = await this.prisma.studentLeave.findMany({
      where: { schoolId, fromDate: { lte: to }, toDate: { gte: from }, student: { deletedAt: null, ...(q.classId ? { memberships: { some: { classId: q.classId, status: 'ACTIVE' } } } : {}) } },
      orderBy: [{ fromDate: 'desc' }, { createdAt: 'desc' }],
      take: 1000,
      include: { student: STUDENT },
    });
    const records = rows.length
      ? await this.prisma.attendanceRecord.findMany({
          where: {
            studentId: { in: [...new Set(rows.map((r) => r.studentId))] },
            session: { date: { gte: new Date(Math.min(...rows.map((r) => r.fromDate.getTime()))), lte: new Date(Math.max(...rows.map((r) => r.toDate.getTime()))) } },
          },
          select: { studentId: true, status: true, session: { select: { date: true, timetableEntry: { select: { period: true } } } } },
        })
      : [];
    const today = todayVN();
    return {
      today,
      items: rows.map((r) => {
        const mine = records.filter((x) => x.studentId === r.studentId && covers(r, x.session.date, x.session.timetableEntry?.period ?? null) && (!r.periods.length || x.session.timetableEntry));
        return {
          id: r.id,
          studentId: r.studentId,
          studentCode: r.student.studentCode,
          fullName: fullName(r.student),
          className: classesOf(r.student),
          fromDate: ymdOf(r.fromDate),
          toDate: ymdOf(r.toDate),
          periods: r.periods,
          reason: r.reason,
          reportedBy: r.reportedBy,
          guardian: phoneOf(r.student.contact?.guardians),
          /** Giáo viên lỡ ghi không phép dù đã có đơn */
          unexcused: mine.filter((x) => x.status === 'UNEXCUSED_ABSENT').length,
          /** Có đơn nhưng em vẫn đi học */
          present: mine.filter((x) => x.status === 'PRESENT' || x.status === 'LATE').length,
        };
      }),
    };
  }

  private async leaveData(schoolId: string, dto: StudentLeaveDto, exceptId?: string) {
    const { from, to } = toRange(dto.fromDate, dto.toDate, 366);
    const s = await this.student(schoolId, dto.studentId);
    const span = { fromDate: from, toDate: to, periods: cleanPeriods(dto.periods) };
    const others = await this.prisma.studentLeave.findMany({ where: { studentId: s.id, fromDate: { lte: to }, toDate: { gte: from }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    const hit = others.find((o) => spansMeet(o, span));
    if (hit) throw new ConflictException(`Em ${fullName(s)} đã có đơn nghỉ ${spanText(hit.fromDate, hit.toDate, hit.periods)}. Sửa đơn đó thay vì thêm mới.`);
    return { student: s, data: { studentId: s.id, reason: dto.reason, reportedBy: dto.reportedBy ?? '', ...span } };
  }

  async createLeave(user: AuthUser, dto: StudentLeaveDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const { student, data } = await this.leaveData(schoolId, dto);
    if (!student.memberships.length) throw new BadRequestException('Em này không học lớp nào trong năm học hiện hành');
    const l = await this.prisma.studentLeave.create({ data: { schoolId, ...data } });
    const told = await this.tellMarked(user, student, l);
    await this.audit.log({ actorId: user.id, action: 'office.student_leave', entityType: 'student', entityId: student.id, metadata: { from: dto.fromDate, to: dto.toDate }, ip: meta.ip });
    return { id: l.id, told };
  }

  /** Đơn tới sau khi giáo viên đã ghi không phép: báo giáo viên đó, vì chỉ giáo viên mới sửa điểm danh. */
  private async tellMarked(user: AuthUser, s: StudentRow, l: { id: string; fromDate: Date; toDate: Date; periods: number[]; reason: string }): Promise<number> {
    const rows = await this.prisma.attendanceRecord.findMany({
      where: { studentId: s.id, status: 'UNEXCUSED_ABSENT', session: { date: { gte: l.fromDate, lte: l.toDate } } },
      select: { session: { select: { date: true, class: { select: { name: true } }, timetableEntry: { select: { period: true } }, teacher: { select: { userId: true } } } } },
    });
    const byUser = new Map<string, string[]>();
    for (const { session: x } of rows) {
      if (!covers(l, x.date, x.timetableEntry?.period ?? null) || (l.periods.length && !x.timetableEntry)) continue;
      byUser.set(x.teacher.userId, [...(byUser.get(x.teacher.userId) ?? []), `${x.timetableEntry ? `tiết ${x.timetableEntry.period} ` : ''}ngày ${dmy(ymdOf(x.date))} lớp ${x.class.name}`]);
    }
    for (const [userId, at] of byUser) {
      await this.notifications.notify({
        type: 'TEACHER_ANNOUNCEMENT',
        title: `Em ${fullName(s)} đã có đơn xin nghỉ`,
        body: `Lý do: ${l.reason}. Thầy cô đang ghi vắng không phép ở ${at.slice(0, 10).join('; ')}${at.length > 10 ? '…' : ''}. Nếu đồng ý thì sửa thành có phép ở trang Điểm danh.`,
        link: '/teacher/attendance',
        senderId: user.id,
        userIds: [userId],
      });
    }
    return byUser.size;
  }

  private async findLeave(user: AuthUser, id: string) {
    const l = await this.prisma.studentLeave.findFirst({ where: { id, schoolId: schoolOf(user) } });
    if (!l) throw new NotFoundException('Không tìm thấy đơn, có thể đã bị xóa');
    return l;
  }

  async updateLeave(user: AuthUser, id: string, dto: StudentLeaveDto, meta: RequestMeta) {
    const old = await this.findLeave(user, id);
    if (old.studentId !== dto.studentId) throw new BadRequestException('Không đổi học sinh của đơn. Xóa đơn này rồi ghi đơn mới.');
    const { student, data } = await this.leaveData(old.schoolId, dto, id);
    await this.prisma.studentLeave.update({ where: { id }, data });
    // Chỉ báo lại giáo viên khi đơn đổi ngày hoặc đổi tiết
    const moved = old.fromDate.getTime() !== data.fromDate.getTime() || old.toDate.getTime() !== data.toDate.getTime() || old.periods.join() !== data.periods.join();
    const told = moved ? await this.tellMarked(user, student, { id, ...data }) : 0;
    await this.audit.log({ actorId: user.id, action: 'office.student_leave_update', entityType: 'student', entityId: old.studentId, metadata: { from: dto.fromDate, to: dto.toDate }, ip: meta.ip });
    return { id, told };
  }

  async deleteLeave(user: AuthUser, id: string, meta: RequestMeta) {
    const old = await this.findLeave(user, id);
    await this.prisma.studentLeave.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, action: 'office.student_leave_delete', entityType: 'student', entityId: old.studentId, metadata: { from: ymdOf(old.fromDate), to: ymdOf(old.toDate) }, ip: meta.ip });
    return { ok: true };
  }

  async leavesExcel(user: AuthUser, q: { from: string; to: string; classId?: string }) {
    const { items } = await this.leaves(user, q);
    const wb = new ExcelJS.Workbook();
    sheet(
      wb,
      'Đơn xin nghỉ',
      `Học sinh xin nghỉ từ ${dmy(q.from)} đến ${dmy(q.to)}`,
      ['STT', 'Mã học sinh', 'Họ và tên', 'Lớp', 'Từ ngày', 'Đến ngày', 'Tiết', 'Lý do', 'Người báo', 'SĐT phụ huynh'],
      [6, 16, 30, 14, 13, 13, 12, 40, 26, 16],
      [...items].reverse().map((x, i) => [i + 1, x.studentCode, x.fullName, x.className, dmy(x.fromDate), dmy(x.toDate), x.periods.length ? x.periods.join(', ') : 'Cả ngày', x.reason, x.reportedBy, x.guardian?.phone ?? '']),
    );
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ───────────────────────── Chuyển đi, thôi học, chuyển đến ─────────────────────────

  async moves(user: AuthUser, q: { from: string; to: string }) {
    const schoolId = schoolOf(user);
    const { from, to } = toRange(q.from, q.to, 370);
    const rows = await this.prisma.studentMove.findMany({ where: { schoolId, date: { gte: from, lte: to }, student: { deletedAt: null } }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 2000, include: { student: STUDENT } });
    return rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      studentCode: r.student.studentCode,
      fullName: fullName(r.student),
      dateOfBirth: r.student.dateOfBirth && ymdOf(r.student.dateOfBirth),
      kind: r.kind,
      date: ymdOf(r.date),
      place: r.place,
      reason: r.reason,
      className: r.className,
      returnedOn: r.returnedOn && ymdOf(r.returnedOn),
    }));
  }

  private moveDay(ymd: string) {
    if (ymd > todayVN()) throw new BadRequestException('Chỉ ghi khi việc chuyển đã xảy ra, không ghi trước ngày sau hôm nay');
    return toDay(ymd);
  }

  async createMove(user: AuthUser, dto: StudentMoveDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const s = await this.student(schoolId, dto.studentId);
    const date = this.moveDay(dto.date);
    if (dto.kind !== 'DROP' && !dto.place) throw new BadRequestException(dto.kind === 'OUT' ? 'Nhập trường chuyển đến' : 'Nhập trường cũ của em');
    if (!s.memberships.length) throw new BadRequestException(dto.kind === 'IN' ? 'Thêm em vào lớp trước, rồi ghi sổ chuyển đến' : 'Em này không còn học lớp nào trong năm học hiện hành');
    const base = { schoolId, studentId: s.id, kind: dto.kind, date, place: dto.place ?? '', reason: dto.reason ?? '', className: classesOf(s).slice(0, 200) };
    const id = await this.prisma.$transaction(async (tx) => {
      if (dto.kind === 'IN') {
        const dup = await tx.studentMove.findFirst({ where: { studentId: s.id, kind: 'IN', date } });
        if (dup) throw new ConflictException('Em này đã được ghi chuyển đến trong ngày đó');
        return (await tx.studentMove.create({ data: base })).id;
      }
      const members = await tx.classMember.findMany({ where: { studentId: s.id, status: 'ACTIVE', class: { schoolId, academicYear: { isCurrent: true } } }, select: { id: true } });
      if (!members.length) throw new ConflictException('Em này vừa được ghi rời trường');
      const memberIds = members.map((m) => m.id);
      // Lần rời trường trước chưa ghi nhận lại, nhưng em đã có lớp: em đã quay lại
      await tx.studentMove.updateMany({ where: { studentId: s.id, kind: { in: ['OUT', 'DROP'] }, returnedOn: null }, data: { returnedOn: date } });
      await tx.classMember.updateMany({ where: { id: { in: memberIds } }, data: { status: 'LEFT', leftAt: date } });
      if (s.user.status === 'ACTIVE') {
        await tx.user.update({ where: { id: s.user.id }, data: { status: 'INACTIVE' } });
        await tx.refreshToken.updateMany({ where: { userId: s.user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      return (await tx.studentMove.create({ data: { ...base, memberIds, wasActive: s.user.status === 'ACTIVE' } })).id;
    });
    await this.audit.log({ actorId: user.id, action: 'office.student_move', entityType: 'student', entityId: s.id, metadata: { kind: dto.kind, date: dto.date, classes: base.className }, ip: meta.ip });
    return { id };
  }

  private async findMove(user: AuthUser, id: string) {
    const m = await this.prisma.studentMove.findFirst({ where: { id, schoolId: schoolOf(user) }, include: { student: { select: { userId: true } } } });
    if (!m) throw new NotFoundException('Không tìm thấy dòng này trong sổ, có thể đã bị xóa');
    return m;
  }

  async updateMove(user: AuthUser, id: string, dto: StudentMoveDto, meta: RequestMeta) {
    const m = await this.findMove(user, id);
    if (m.studentId !== dto.studentId) throw new BadRequestException('Không đổi học sinh. Xóa dòng này rồi ghi lại.');
    if ((m.kind === 'IN') !== (dto.kind === 'IN')) throw new BadRequestException('Không đổi giữa chuyển đến và rời trường. Xóa dòng này rồi ghi lại.');
    if (dto.kind !== 'DROP' && !dto.place) throw new BadRequestException('Nhập tên trường');
    const date = this.moveDay(dto.date);
    if (m.returnedOn && date > m.returnedOn) throw new BadRequestException('Ngày rời trường phải trước ngày em quay lại');
    await this.prisma.$transaction([
      this.prisma.studentMove.update({ where: { id }, data: { kind: dto.kind, date, place: dto.place ?? '', reason: dto.reason ?? '' } }),
      this.prisma.classMember.updateMany({ where: { id: { in: m.memberIds }, status: 'LEFT' }, data: { leftAt: date } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'office.student_move_update', entityType: 'student', entityId: m.studentId, metadata: { date: dto.date }, ip: meta.ip });
    return { ok: true };
  }

  /** Mở lại đúng các lớp đã đóng. Lớp đã xóa, lớp năm học cũ, lớp em đã được thêm lại thì bỏ qua. */
  private async reopen(tx: Tx, m: { studentId: string; memberIds: string[]; wasActive: boolean; student: { userId: string } }): Promise<string[]> {
    const rows = await tx.classMember.findMany({ where: { id: { in: m.memberIds }, status: 'LEFT', class: { deletedAt: null, academicYear: { isCurrent: true } } }, select: { id: true, classId: true, class: { select: { name: true } } } });
    const now = new Set((await tx.classMember.findMany({ where: { studentId: m.studentId, status: 'ACTIVE' }, select: { classId: true } })).map((x) => x.classId));
    const back = rows.filter((r) => !now.has(r.classId));
    if (back.length) await tx.classMember.updateMany({ where: { id: { in: back.map((b) => b.id) } }, data: { status: 'ACTIVE', leftAt: null } });
    if (m.wasActive) await tx.user.update({ where: { id: m.student.userId }, data: { status: 'ACTIVE' } });
    return back.map((b) => b.class.name);
  }

  /** Em quay lại học: giữ dòng trong sổ, ghi ngày quay lại */
  async returned(user: AuthUser, id: string, meta: RequestMeta) {
    const m = await this.findMove(user, id);
    if (m.kind === 'IN') throw new BadRequestException('Dòng này là chuyển đến');
    if (m.returnedOn) throw new ConflictException('Em này đã được ghi quay lại');
    const classes = await this.prisma.$transaction(async (tx) => {
      const names = await this.reopen(tx, m);
      await tx.studentMove.update({ where: { id }, data: { returnedOn: toDay(todayVN()) } });
      return names;
    });
    await this.audit.log({ actorId: user.id, action: 'office.student_return', entityType: 'student', entityId: m.studentId, metadata: { classes }, ip: meta.ip });
    return { classes };
  }

  /** Ghi nhầm: xóa dòng, và nếu em còn đang tính là rời trường thì đưa về lớp cũ */
  async deleteMove(user: AuthUser, id: string, meta: RequestMeta) {
    const m = await this.findMove(user, id);
    const classes = await this.prisma.$transaction(async (tx) => {
      const names = m.kind !== 'IN' && !m.returnedOn ? await this.reopen(tx, m) : [];
      await tx.studentMove.delete({ where: { id } });
      return names;
    });
    await this.audit.log({ actorId: user.id, action: 'office.student_move_delete', entityType: 'student', entityId: m.studentId, metadata: { kind: m.kind, classes }, ip: meta.ip });
    return { classes };
  }

  async movesExcel(user: AuthUser, q: { from: string; to: string }) {
    const rows = (await this.moves(user, q)).reverse();
    const wb = new ExcelJS.Workbook();
    for (const [name, kinds, place] of [
      ['Rời trường', ['OUT', 'DROP'], 'Trường chuyển đến'],
      ['Chuyển đến', ['IN'], 'Trường cũ'],
    ] as const) {
      const list = rows.filter((r) => (kinds as readonly string[]).includes(r.kind));
      sheet(
        wb,
        name,
        `Học sinh ${name.toLowerCase()} từ ${dmy(q.from)} đến ${dmy(q.to)}`,
        ['STT', 'Mã học sinh', 'Họ và tên', 'Ngày sinh', 'Lớp', 'Ngày', 'Loại', place, 'Lý do', 'Ngày quay lại'],
        [6, 16, 30, 13, 14, 13, 16, 36, 36, 14],
        list.map((x, i) => [i + 1, x.studentCode, x.fullName, x.dateOfBirth ? dmy(x.dateOfBirth) : '', x.className, dmy(x.date), MOVE_KINDS[x.kind as keyof typeof MOVE_KINDS] ?? '', x.place, x.reason, x.returnedOn ? dmy(x.returnedOn) : '']),
      );
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ───────────────────────── Thu hồ sơ ─────────────────────────

  private roster(schoolId: string, classIds: string[]) {
    return this.prisma.classMember.findMany({
      where: { classId: { in: classIds }, status: 'ACTIVE', class: { schoolId, deletedAt: null }, student: { deletedAt: null } },
      orderBy: [{ studentNumber: 'asc' }],
      select: { classId: true, class: { select: { name: true, gradeLevel: true } }, student: { select: { id: true, studentCode: true, userId: true, user: { select: { status: true, profile: { select: { fullName: true } } } }, contact: { select: { guardians: true } } } } },
    });
  }

  private async load(user: AuthUser, id: string) {
    const c = await this.prisma.officeCollection.findFirst({ where: { id, schoolId: schoolOf(user) } });
    if (!c) throw new NotFoundException('Không tìm thấy đợt thu, có thể đã bị xóa');
    return { ...c, items: c.items as unknown as Item[] };
  }

  async collections(user: AuthUser) {
    const schoolId = schoolOf(user);
    const list = await this.prisma.officeCollection.findMany({ where: { schoolId }, orderBy: [{ createdAt: 'desc' }], take: 100, include: { marks: { select: { studentId: true, itemId: true } } } });
    const members = list.length
      ? await this.prisma.classMember.findMany({ where: { classId: { in: [...new Set(list.flatMap((c) => c.classIds))] }, status: 'ACTIVE', class: { schoolId, deletedAt: null }, student: { deletedAt: null } }, select: { classId: true, studentId: true } })
      : [];
    return list.map((c) => {
      const items = c.items as unknown as Item[];
      const ids = new Set(members.filter((m) => c.classIds.includes(m.classId)).map((m) => m.studentId));
      const n = new Map<string, number>();
      for (const m of c.marks) if (ids.has(m.studentId) && items.some((i) => i.id === m.itemId)) n.set(m.studentId, (n.get(m.studentId) ?? 0) + 1);
      return { id: c.id, title: c.title, items, classIds: c.classIds, dueDate: c.dueDate && ymdOf(c.dueDate), closed: !!c.closedAt, students: ids.size, complete: [...n.values()].filter((x) => x >= items.length).length };
    });
  }

  async collection(user: AuthUser, id: string) {
    const c = await this.load(user, id);
    const [members, marks] = await Promise.all([this.roster(c.schoolId, c.classIds), this.prisma.officeCollectionMark.findMany({ where: { collectionId: id }, select: { studentId: true, itemId: true, state: true } })]);
    const state = new Map<string, Record<string, string>>();
    for (const m of marks) state.set(m.studentId, { ...state.get(m.studentId), [m.itemId]: m.state });
    // Em học hai lớp trong đợt thì chỉ tính một lần
    const seen = new Set<string>();
    return {
      id: c.id,
      title: c.title,
      items: c.items,
      classIds: c.classIds,
      dueDate: c.dueDate && ymdOf(c.dueDate),
      closed: !!c.closedAt,
      today: todayVN(),
      students: members
        .sort((a, b) => a.class.gradeLevel - b.class.gradeLevel || vi(a.class.name, b.class.name))
        .filter((m) => !seen.has(m.student.id) && seen.add(m.student.id))
        .map((m) => ({ id: m.student.id, studentCode: m.student.studentCode, fullName: fullName(m.student), classId: m.classId, className: m.class.name, guardian: phoneOf(m.student.contact?.guardians), marks: state.get(m.student.id) ?? {} })),
    };
  }

  private async collectionData(schoolId: string, dto: CollectionDto, old: Item[] = []) {
    const classIds = [...new Set(dto.classIds)];
    if ((await this.prisma.class.count({ where: { id: { in: classIds }, schoolId, deletedAt: null } })) !== classIds.length) throw new BadRequestException('Có lớp không còn trong trường. Tải lại trang.');
    const names = dto.items.map((i) => i.name.toLowerCase());
    if (new Set(names).size !== names.length) throw new BadRequestException('Có hai loại giấy tờ trùng tên');
    const used = new Set<string>();
    const items = dto.items.map((i): Item => {
      const keep = i.id && !used.has(i.id) && old.some((o) => o.id === i.id);
      const id = keep ? i.id! : `n${randomBytes(4).toString('hex')}`;
      used.add(id);
      return { id, name: i.name };
    });
    return { title: dto.title, items: items as unknown as Prisma.InputJsonValue, classIds, dueDate: dto.dueDate ? toDay(dto.dueDate) : null };
  }

  async createCollection(user: AuthUser, dto: CollectionDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const c = await this.prisma.officeCollection.create({ data: { schoolId, ...(await this.collectionData(schoolId, dto)) }, select: { id: true } });
    await this.audit.log({ actorId: user.id, action: 'office.collection_create', entityType: 'office_collection', entityId: c.id, ip: meta.ip });
    return c;
  }

  async updateCollection(user: AuthUser, id: string, dto: CollectionDto, meta: RequestMeta) {
    const c = await this.load(user, id);
    const data = await this.collectionData(c.schoolId, dto, c.items);
    const kept = (data.items as unknown as Item[]).map((i) => i.id);
    await this.prisma.$transaction([this.prisma.officeCollection.update({ where: { id }, data }), this.prisma.officeCollectionMark.deleteMany({ where: { collectionId: id, itemId: { notIn: kept } } })]);
    await this.audit.log({ actorId: user.id, action: 'office.collection_update', entityType: 'office_collection', entityId: id, ip: meta.ip });
    return { id };
  }

  async closeCollection(user: AuthUser, id: string, action: CloseDto['action']) {
    await this.load(user, id);
    await this.prisma.officeCollection.update({ where: { id }, data: { closedAt: action === 'close' ? new Date() : null } });
    return { ok: true };
  }

  async deleteCollection(user: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.load(user, id);
    await this.prisma.officeCollection.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, action: 'office.collection_delete', entityType: 'office_collection', entityId: id, metadata: { title: c.title }, ip: meta.ip });
    return { ok: true };
  }

  async mark(user: AuthUser, id: string, dto: MarkDto) {
    const c = await this.load(user, id);
    if (c.closedAt) throw new BadRequestException('Đợt thu đã khóa. Mở lại rồi mới sửa được.');
    if (!c.items.some((i) => i.id === dto.itemId)) throw new BadRequestException('Loại giấy tờ này đã bị bỏ khỏi đợt thu. Tải lại trang.');
    const ids = [...new Set(dto.studentIds)];
    const ok = await this.prisma.classMember.findMany({ where: { classId: { in: c.classIds }, studentId: { in: ids }, status: 'ACTIVE' }, distinct: ['studentId'], select: { studentId: true } });
    if (ok.length !== ids.length) throw new BadRequestException('Có em không còn học các lớp của đợt thu này. Tải lại trang.');
    const where = { collectionId: id, itemId: dto.itemId, studentId: { in: ids } };
    const state = dto.state;
    await this.prisma.$transaction([
      this.prisma.officeCollectionMark.deleteMany({ where }),
      ...(state === 'NONE' ? [] : [this.prisma.officeCollectionMark.createMany({ data: ids.map((studentId) => ({ collectionId: id, itemId: dto.itemId, studentId, state })), skipDuplicates: true })]),
    ]);
    return { ok: true };
  }

  /** Nhắc các em còn thiếu, mỗi em thấy đúng món mình thiếu */
  async remind(user: AuthUser, id: string, dto: RemindDto, meta: RequestMeta) {
    const c = await this.load(user, id);
    if (c.closedAt) throw new BadRequestException('Đợt thu đã khóa');
    const d = await this.collection(user, id);
    const members = await this.roster(c.schoolId, dto.classId ? c.classIds.filter((x) => x === dto.classId) : c.classIds);
    const users = new Map(members.filter((m) => m.student.user.status === 'ACTIVE').map((m) => [m.student.id, m.student.userId]));
    const groups = new Map<string, string[]>();
    for (const s of d.students) {
      const uid = users.get(s.id);
      const miss = missingItems(c.items, s.marks);
      if (uid && miss.length) groups.set(miss.map((i) => i.name).join(', '), [...(groups.get(miss.map((i) => i.name).join(', ')) ?? []), uid]);
    }
    let sent = 0;
    for (const [names, userIds] of groups)
      sent += await this.notifications.notify({ type: 'TEACHER_ANNOUNCEMENT', title: `Còn thiếu: ${c.title}`, body: `Em chưa nộp: ${names}.${c.dueDate ? ` Hạn nộp ${dmy(ymdOf(c.dueDate))}.` : ''} Em nộp cho văn phòng hoặc giáo viên chủ nhiệm.`, senderId: user.id, userIds });
    if (!sent) throw new BadRequestException('Không có em nào còn thiếu để nhắc');
    await this.audit.log({ actorId: user.id, action: 'office.collection_remind', entityType: 'office_collection', entityId: id, metadata: { count: sent }, ip: meta.ip });
    return { sent };
  }

  async collectionExcel(user: AuthUser, id: string) {
    const d = await this.collection(user, id);
    const wb = new ExcelJS.Workbook();
    const cell = (v: string | undefined) => (v === 'DONE' ? 'x' : v === 'EXEMPT' ? 'Miễn' : '');
    const head = ['STT', 'Mã học sinh', 'Họ và tên', 'Lớp', ...d.items.map((i) => i.name), 'Còn thiếu', 'SĐT phụ huynh'];
    const widths = [6, 16, 30, 12, ...d.items.map((i) => Math.min(24, Math.max(10, i.name.length + 2))), 40, 16];
    const lines = (list: typeof d.students) => list.map((s, i) => [i + 1, s.studentCode, s.fullName, s.className, ...d.items.map((x) => cell(s.marks[x.id])), missingItems(d.items, s.marks).map((x) => x.name).join(', '), s.guardian?.phone ?? '']);
    sheet(wb, 'Tất cả', d.title, head, widths, lines(d.students));
    sheet(wb, 'Còn thiếu', `${d.title}: các em còn thiếu`, head, widths, lines(d.students.filter((s) => missingItems(d.items, s.marks).length)));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}

@ApiTags('Office')
@ApiBearerAuth()
@Roles('OFFICE')
@Controller('office')
export class OfficeStudentsController {
  constructor(private readonly svc: OfficeStudentsService) {}

  @Get('student-leaves')
  @ApiOperation({ summary: 'Đơn xin nghỉ học trong khoảng ngày' })
  leaves(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return this.svc.leaves(user, q);
  }

  @Get('student-leaves/export')
  async leavesExport(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return xlsx(await this.svc.leavesExcel(user, q), 'don-xin-nghi');
  }

  @Post('student-leaves')
  createLeave(@CurrentUser() user: AuthUser, @Body() dto: StudentLeaveDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.createLeave(user, dto, meta);
  }

  @Put('student-leaves/:id')
  updateLeave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StudentLeaveDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.updateLeave(user, id, dto, meta);
  }

  @Delete('student-leaves/:id')
  deleteLeave(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.deleteLeave(user, id, meta);
  }

  @Get('moves')
  @ApiOperation({ summary: 'Sổ học sinh chuyển đi, thôi học, chuyển đến' })
  moves(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return this.svc.moves(user, q);
  }

  @Get('moves/export')
  async movesExport(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return xlsx(await this.svc.movesExcel(user, q), 'chuyen-di-chuyen-den');
  }

  @Post('moves')
  createMove(@CurrentUser() user: AuthUser, @Body() dto: StudentMoveDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.createMove(user, dto, meta);
  }

  @Put('moves/:id')
  updateMove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StudentMoveDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.updateMove(user, id, dto, meta);
  }

  @Post('moves/:id/return')
  @HttpCode(200)
  returned(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.returned(user, id, meta);
  }

  @Delete('moves/:id')
  deleteMove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.deleteMove(user, id, meta);
  }

  @Get('collections')
  @ApiOperation({ summary: 'Các đợt thu hồ sơ' })
  collections(@CurrentUser() user: AuthUser) {
    return this.svc.collections(user);
  }

  @Get('collections/:id')
  collection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.collection(user, id);
  }

  @Get('collections/:id/export')
  async collectionExport(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return xlsx(await this.svc.collectionExcel(user, id), 'thu-ho-so');
  }

  @Post('collections')
  createCollection(@CurrentUser() user: AuthUser, @Body() dto: CollectionDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.createCollection(user, dto, meta);
  }

  @Put('collections/:id')
  updateCollection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CollectionDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.updateCollection(user, id, dto, meta);
  }

  @Post('collections/:id/marks')
  @HttpCode(200)
  mark(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkDto) {
    return this.svc.mark(user, id, dto);
  }

  @Post('collections/:id/remind')
  @HttpCode(200)
  remind(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RemindDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.remind(user, id, dto, meta);
  }

  @Post('collections/:id/state')
  @HttpCode(200)
  close(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseDto) {
    return this.svc.closeCollection(user, id, dto.action);
  }

  @Delete('collections/:id')
  deleteCollection(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.svc.deleteCollection(user, id, meta);
  }
}
