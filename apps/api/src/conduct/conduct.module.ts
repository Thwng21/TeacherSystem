import { randomUUID } from 'node:crypto';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import ExcelJS from 'exceljs';
import { badgeProgress, conductTotals, CONDUCT_MAX_POINTS, mondayOf, rankBy, type ConductEntry } from '@teacheros/shared';
import { xlsxFile } from '../assignments/assignments.controller';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { NotificationsService, vnDate } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (s: string) => {
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || ymd(d) !== s) throw new BadRequestException('Ngày không hợp lệ');
  return d;
};
const addDays = (s: string, n: number) => ymd(new Date(toDate(s).getTime() + n * DAY));
const dm = (s: string) => `${s.slice(8)}/${s.slice(5, 7)}`;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export class AddConductDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(80)
  @IsUUID(undefined, { each: true })
  studentIds: string[];

  @Type(() => Number)
  @IsInt()
  @Min(-CONDUCT_MAX_POINTS)
  @Max(CONDUCT_MAX_POINTS)
  points: number;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @Matches(YMD)
  date?: string;
}

export class WeekQueryDto {
  @IsOptional()
  @Matches(YMD)
  week?: string;
}

export class SendWeekDto extends WeekQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

/** Điểm cộng / nề nếp: ghi nhận theo lớp, huy hiệu tính tự động, tổng kết theo tuần. */
@Injectable()
export class ConductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async roster(classId: string) {
    const ms = await this.prisma.classMember.findMany({
      where: { classId, status: 'ACTIVE', student: { deletedAt: null } },
      orderBy: { studentNumber: 'asc' },
      select: { studentNumber: true, student: { select: { id: true, studentCode: true, gender: true, userId: true, user: { select: { status: true, profile: { select: { fullName: true } } } } } } },
    });
    return ms.map((m) => ({
      id: m.student.id,
      number: m.studentNumber,
      code: m.student.studentCode,
      gender: m.student.gender,
      fullName: m.student.user.profile?.fullName ?? m.student.studentCode,
      userId: m.student.user.status === 'ACTIVE' ? m.student.userId : null,
    }));
  }

  /** Điểm của cả lớp (toàn bộ thời gian học lớp này) và 60 bản ghi gần nhất. */
  async overview(user: AuthUser, classId: string) {
    const klass = await this.access.assertCanManageClass(user, classId);
    const [students, records] = await Promise.all([
      this.roster(classId),
      this.prisma.conductRecord.findMany({ where: { classId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], include: { teacher: { select: { user: { select: { profile: { select: { fullName: true } } } } } } } }),
    ]);
    const today = vnDate();
    const monday = mondayOf(today);
    const by = new Map<string, ConductEntry[]>();
    for (const r of records) {
      const list = by.get(r.studentId) ?? [];
      list.push({ points: r.points, reason: r.reason, date: ymd(r.date) });
      by.set(r.studentId, list);
    }
    const rows = students.map(({ userId: _u, ...s }) => {
      const list = by.get(s.id) ?? [];
      return {
        ...s,
        ...conductTotals(list),
        today: conductTotals(list.filter((e) => e.date === today)).total,
        week: conductTotals(list.filter((e) => e.date >= monday && e.date <= addDays(monday, 6))).total,
        badges: badgeProgress(list)
          .filter((b) => b.earned)
          .map((b) => b.key),
      };
    });
    const ranks = rankBy(rows, (r) => r.total);
    const names = new Map(students.map((s) => [s.id, s.fullName]));
    // Gộp các em được ghi cùng một lần bấm
    const batches = new Map<string, { batchId: string; date: string; createdAt: Date; points: number; reason: string; note: string | null; teacher: string; mine: boolean; students: string[] }>();
    for (const r of records) {
      const name = names.get(r.studentId);
      const b = batches.get(r.batchId);
      if (b) {
        if (name) b.students.push(name);
        continue;
      }
      if (batches.size >= 60) continue;
      batches.set(r.batchId, {
        batchId: r.batchId,
        date: ymd(r.date),
        createdAt: r.createdAt,
        points: r.points,
        reason: r.reason,
        note: r.note,
        teacher: r.teacher.user.profile?.fullName ?? '',
        mine: r.teacherId === user.teacherId,
        students: name ? [name] : [],
      });
    }
    // Lý do thầy cô tự đặt, dùng lại được
    const custom = new Map<string, number>();
    for (const r of records) if (r.teacherId === user.teacherId && !custom.has(r.reason)) custom.set(r.reason, r.points);
    return {
      class: { id: klass.id, name: klass.name },
      students: rows.map((r) => ({ ...r, rank: r.plusCount + r.minusCount ? ranks.get(r)! : null })),
      recent: [...batches.values()].filter((b) => b.students.length),
      reasons: [...custom].slice(0, 30).map(([reason, points]) => ({ reason, points })),
    };
  }

  async add(user: AuthUser, classId: string, dto: AddConductDto, m: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới ghi điểm nề nếp');
    await this.access.assertCanManageClass(user, classId);
    const reason = dto.reason.trim();
    if (!dto.points) throw new BadRequestException('Số điểm phải khác 0');
    if (!reason) throw new BadRequestException('Hãy ghi lý do');
    const today = vnDate();
    const date = dto.date ?? today;
    toDate(date);
    if (date > today) throw new BadRequestException('Không ghi điểm cho ngày chưa tới');
    const ids = [...new Set(dto.studentIds)];
    const members = await this.prisma.classMember.count({ where: { classId, studentId: { in: ids }, status: 'ACTIVE', student: { deletedAt: null } } });
    if (members !== ids.length) throw new BadRequestException('Có học sinh không thuộc lớp này');
    const batchId = randomUUID();
    await this.prisma.conductRecord.createMany({
      data: ids.map((studentId) => ({ classId, studentId, teacherId: user.teacherId!, points: dto.points, reason, note: dto.note?.trim() || null, date: toDate(date), batchId })),
    });
    await this.audit.log({ actorId: user.id, action: 'conduct.add', entityType: 'class', entityId: classId, metadata: { students: ids.length, points: dto.points }, ip: m.ip });
    return { batchId, count: ids.length };
  }

  /** Hoàn tác cả lần bấm; chỉ người ghi mới xóa được. */
  async undo(user: AuthUser, batchId: string, m: RequestMeta) {
    const r = await this.prisma.conductRecord.findFirst({ where: { batchId, teacherId: user.teacherId ?? undefined } });
    if (!r || !user.teacherId) throw new NotFoundException('Không tìm thấy lần ghi điểm này');
    await this.access.assertCanManageClass(user, r.classId);
    const { count } = await this.prisma.conductRecord.deleteMany({ where: { batchId, teacherId: user.teacherId } });
    await this.audit.log({ actorId: user.id, action: 'conduct.undo', entityType: 'class', entityId: r.classId, metadata: { count }, ip: m.ip });
    return { count };
  }

  /** Sổ điểm nề nếp của một em trong lớp. */
  async student(user: AuthUser, studentId: string) {
    await this.access.assertCanManageStudent(user, studentId);
    const classIds = await this.access.manageableClassIds(user);
    return this.book(studentId, classIds);
  }

  async mine(user: AuthUser) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({ where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } }, select: { classId: true } });
    return this.book(user.studentId, ms.map((x) => x.classId));
  }

  async book(studentId: string, classIds: string[] | null) {
    const records = await this.prisma.conductRecord.findMany({
      where: { studentId, ...(classIds ? { classId: { in: classIds } } : {}) },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: { class: { select: { name: true } } },
    });
    const list = records.map((r) => ({ id: r.id, date: ymd(r.date), points: r.points, reason: r.reason, note: r.note, className: r.class.name }));
    const weeks = new Map<string, ConductEntry[]>();
    for (const e of list) weeks.set(mondayOf(e.date), [...(weeks.get(mondayOf(e.date)) ?? []), e]);
    const monday = mondayOf(vnDate());
    return {
      ...conductTotals(list),
      badges: badgeProgress(list),
      weeks: Array.from({ length: 8 }, (_, i) => addDays(monday, -7 * (7 - i))).map((w) => ({ week: w, ...conductTotals(weeks.get(w) ?? []) })),
      records: list.slice(0, 200),
    };
  }

  // ───────────────────────── Tổng kết tuần ─────────────────────────

  async week(user: AuthUser, classId: string, week?: string) {
    const klass = await this.access.assertCanManageClass(user, classId);
    const from = mondayOf(week ? ymd(toDate(week)) : vnDate());
    const to = addDays(from, 6);
    const range = { gte: toDate(from), lte: toDate(to) };
    const [students, records, attendance] = await Promise.all([
      this.roster(classId),
      this.prisma.conductRecord.findMany({ where: { classId, date: range } }),
      this.prisma.attendanceRecord.findMany({ where: { session: { classId, date: range } }, select: { studentId: true, status: true } }),
    ]);
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const rows = students.map((s) => {
      const list = records.filter((r) => r.studentId === s.id).map((r) => ({ points: r.points, reason: r.reason, date: ymd(r.date) }));
      const att = attendance.filter((a) => a.studentId === s.id);
      const reasons = new Map<string, number>();
      for (const e of list) reasons.set(e.reason, (reasons.get(e.reason) ?? 0) + e.points);
      return {
        ...s,
        ...conductTotals(list),
        days: days.map((d) => conductTotals(list.filter((e) => e.date === d)).total),
        late: att.filter((a) => a.status === 'LATE').length,
        absent: att.filter((a) => a.status === 'EXCUSED_ABSENT' || a.status === 'UNEXCUSED_ABSENT').length,
        reasons: [...reasons].map(([reason, points]) => ({ reason, points })).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
      };
    });
    const ranks = rankBy(rows, (r) => r.total);
    return {
      class: { id: klass.id, name: klass.name },
      from,
      to,
      days,
      current: from === mondayOf(vnDate()),
      totals: conductTotals(records.map((r) => ({ points: r.points, reason: r.reason, date: ymd(r.date) }))),
      rows: rows.map((r) => ({ ...r, rank: ranks.get(r)! })),
    };
  }

  /** Gửi cho từng em kết quả tuần của chính em (không lộ điểm của bạn khác). Gửi lại cùng tuần sẽ không trùng. */
  async sendWeek(user: AuthUser, classId: string, dto: SendWeekDto, m: RequestMeta) {
    const w = await this.week(user, classId, dto.week);
    let sent = 0;
    for (const r of w.rows) {
      if (!r.userId) continue;
      const lines = [
        `Tổng điểm: ${signed(r.total)} (cộng ${r.plus}, trừ ${r.minus})`,
        ...r.reasons.slice(0, 5).map((x) => `${x.reason}: ${signed(x.points)}`),
        ...(r.absent ? [`Vắng ${r.absent} buổi`] : []),
        ...(r.late ? [`Đi muộn ${r.late} buổi`] : []),
        ...(dto.message?.trim() ? [dto.message.trim()] : []),
      ];
      sent += await this.notifications.notify({
        type: 'SYSTEM',
        title: `Tổng kết tuần ${dm(w.from)} – ${dm(w.to)} lớp ${w.class.name}`,
        body: lines.join('\n'),
        link: '/student/conduct',
        senderId: user.id,
        userIds: [r.userId],
        key: `conduct-week:${classId}:${w.from}`,
      });
    }
    await this.audit.log({ actorId: user.id, action: 'conduct.send_week', entityType: 'class', entityId: classId, metadata: { week: w.from, sent }, ip: m.ip });
    return { sent, already: w.rows.filter((r) => r.userId).length - sent };
  }

  async exportWeek(user: AuthUser, classId: string, week?: string) {
    const w = await this.week(user, classId, week);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TeacherOS';
    const ws = wb.addWorksheet('Tổng kết tuần');
    ws.mergeCells('A1:P1');
    ws.getCell('A1').value = `TỔNG KẾT NỀ NẾP — LỚP ${w.class.name.toUpperCase()} — TUẦN ${dm(w.from)} – ${dm(w.to)}/${w.to.slice(0, 4)}`;
    ws.getCell('A1').font = { bold: true, size: 14 };
    ws.addRow([]);
    const head = ws.addRow(['STT', 'Mã HS', 'Họ và tên', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN', 'Cộng', 'Trừ', 'Tổng', 'Hạng', 'Vắng', 'Muộn', 'Chi tiết']);
    head.font = { bold: true };
    head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE6D6' } }));
    w.rows.forEach((r, i) => {
      const row = ws.addRow([r.number ?? i + 1, r.code, r.fullName, ...r.days.map((d) => d || ''), r.plus, r.minus, r.total, r.rank, r.absent || '', r.late || '', r.reasons.map((x) => `${x.reason} (${signed(x.points)})`).join('; ')]);
      row.alignment = { wrapText: true, vertical: 'top' };
    });
    [6, 14, 28, 6, 6, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 8, 50].forEach((v, i) => (ws.getColumn(i + 1).width = v));
    return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `Ne_nep_${w.class.name}_${w.from}.xlsx` };
  }
}

@ApiTags('Conduct')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('conduct')
export class ConductController {
  constructor(private readonly conduct: ConductService) {}

  @Get('classes/:classId')
  @ApiOperation({ summary: 'Điểm nề nếp của lớp' })
  overview(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.conduct.overview(user, classId);
  }

  @Post('classes/:classId')
  @ApiOperation({ summary: 'Cộng / trừ điểm cho một hoặc nhiều em' })
  add(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: AddConductDto, @ReqMeta() m: RequestMeta) {
    return this.conduct.add(user, classId, dto, m);
  }

  @Get('classes/:classId/week')
  week(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: WeekQueryDto) {
    return this.conduct.week(user, classId, q.week);
  }

  @Get('classes/:classId/week/export')
  async export(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: WeekQueryDto) {
    const f = await this.conduct.exportWeek(user, classId, q.week);
    return xlsxFile(f.buffer, f.filename);
  }

  @Post('classes/:classId/week/send')
  @HttpCode(200)
  @ApiOperation({ summary: 'Gửi tổng kết tuần cho từng học sinh' })
  send(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SendWeekDto, @ReqMeta() m: RequestMeta) {
    return this.conduct.sendWeek(user, classId, dto, m);
  }

  @Get('students/:studentId')
  student(@CurrentUser() user: AuthUser, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.conduct.student(user, studentId);
  }

  @Delete('batches/:batchId')
  undo(@CurrentUser() user: AuthUser, @Param('batchId', ParseUUIDPipe) batchId: string, @ReqMeta() m: RequestMeta) {
    return this.conduct.undo(user, batchId, m);
  }
}

@ApiTags('Conduct')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/conduct')
export class StudentConductController {
  constructor(private readonly conduct: ConductService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.conduct.mine(user);
  }
}

@Module({ controllers: [ConductController, StudentConductController], providers: [ConductService], exports: [ConductService] })
export class ConductModule {}
