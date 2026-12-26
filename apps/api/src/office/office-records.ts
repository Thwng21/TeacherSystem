import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { type AuthUser, isAdmin, type RequestMeta } from '../common/types/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { readGuardians } from '../students/contact';

const YMD = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DAY = 86400_000;
const ymdOf = (d: Date) => d.toISOString().slice(0, 10);
const vi = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });

export class OfficeWeekQueryDto {
  @Matches(YMD, { message: 'Ngày không hợp lệ' })
  from: string;
}

export class OfficeRangeQueryDto {
  @Matches(YMD, { message: 'Ngày bắt đầu không hợp lệ' })
  from: string;

  @Matches(YMD, { message: 'Ngày kết thúc không hợp lệ' })
  to: string;

  @IsOptional()
  @IsUUID()
  classId?: string;
}

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.normalize('NFC').trim() : value);

export class OfficeAnnounceDto {
  @Transform(clean)
  @IsString()
  @MinLength(3, { message: 'Tiêu đề quá ngắn' })
  @MaxLength(150)
  title: string;

  @Transform(clean)
  @IsString()
  @MinLength(1, { message: 'Nhập nội dung thông báo' })
  @MaxLength(2000)
  body: string;

  @IsIn(['TEACHERS', 'CLASSES'])
  to: 'TEACHERS' | 'CLASSES';

  /** Giáo viên hoặc lớp nhận; để trống = tất cả giáo viên (gửi cho lớp thì phải chọn lớp) */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @IsUUID('all', { each: true })
  ids?: string[];
}

export class SheetDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @IsString()
  @MaxLength(300)
  title: string;

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  head: string[];

  @IsArray()
  @ArrayMaxSize(5000)
  @IsArray({ each: true })
  rows: unknown[][];
}

export class SheetsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(202)
  @ValidateNested({ each: true })
  @Type(() => SheetDto)
  sheets: SheetDto[];
}

/** Dựng Excel từ bảng đã xếp trên trang. Tên trang tính: Excel cấm vài ký tự, tối đa 31 chữ, không được trùng. */
export async function buildSheets(sheets: SheetDto[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  for (const s of sheets) {
    const base = s.name.replace(/[\\/*?:[\]]/g, '-').replace(/^'+|'+$/g, '').trim().slice(0, 27) || 'Trang';
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} ${i}`;
    used.add(name.toLowerCase());
    const rows = s.rows.map((r) => s.head.map((_, i) => (typeof r[i] === 'number' ? (r[i] as number) : typeof r[i] === 'string' ? (r[i] as string).slice(0, 500) : '')));
    sheet(wb, name, s.title, s.head, s.head.map((h, i) => Math.min(40, Math.max(h.length + 3, ...rows.map((r) => String(r[i]).length + 2)))), rows);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface Slot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  classId: string;
  teacherId: string;
  room: string | null;
  off: boolean;
}

export const overlaps = (a: Pick<Slot, 'date' | 'startTime' | 'endTime'>, b: Pick<Slot, 'date' | 'startTime' | 'endTime'>) => a.date === b.date && a.startTime < b.endTime && b.startTime < a.endTime;

/** Hai tiết cùng giờ: một lớp có hai giáo viên, hoặc hai lớp vào chung một phòng. Tiết nghỉ không tính. */
export function findClashes(slots: Slot[]): { kind: 'CLASS' | 'ROOM'; a: string; b: string }[] {
  const out: { kind: 'CLASS' | 'ROOM'; a: string; b: string }[] = [];
  const byDay = new Map<string, Slot[]>();
  for (const s of slots) if (!s.off) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s]);
  const room = (s: Slot) => s.room?.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase() || null;
  for (const day of byDay.values()) {
    for (let i = 0; i < day.length; i++) {
      for (let k = i + 1; k < day.length; k++) {
        const [a, b] = [day[i], day[k]];
        if (!overlaps(a, b)) continue;
        if (a.classId === b.classId) out.push({ kind: 'CLASS', a: a.id, b: b.id });
        else if (room(a) && room(a) === room(b)) out.push({ kind: 'ROOM', a: a.id, b: b.id });
      }
    }
  }
  return out;
}

@Injectable()
export class OfficeRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
  ) {}

  private school(user: AuthUser): string {
    if (!user.schoolId) throw new ForbiddenException('Tài khoản chưa gắn với trường nào');
    return user.schoolId;
  }

  private range(from: string, to: string) {
    const a = new Date(`${from}T00:00:00.000Z`);
    const b = new Date(`${to}T00:00:00.000Z`);
    if (ymdOf(a) !== from || ymdOf(b) !== to) throw new BadRequestException('Ngày không tồn tại');
    if (b < a) throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    if (b.getTime() - a.getTime() > 370 * DAY) throw new BadRequestException('Chọn tối đa một năm học');
    return { gte: a, lte: b };
  }

  // ───────────────────────── Thời khóa biểu ─────────────────────────

  async timetable(user: AuthUser, from: string) {
    const schoolId = this.school(user);
    const start = new Date(`${from}T00:00:00.000Z`);
    if (ymdOf(start) !== from) throw new BadRequestException('Ngày không tồn tại');
    const monday = new Date(start.getTime() - ((start.getUTCDay() + 6) % 7) * DAY);
    const sunday = new Date(monday.getTime() + 6 * DAY);
    const [rows, teachers, classes] = await Promise.all([
      this.prisma.timetableEntry.findMany({
        where: { date: { gte: monday, lte: sunday }, class: { schoolId, deletedAt: null } },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        select: { id: true, date: true, period: true, startTime: true, endTime: true, subject: true, room: true, status: true, classId: true, teacherId: true },
      }),
      this.prisma.teacher.findMany({
        where: { schoolId, deletedAt: null, user: { deletedAt: null, status: 'ACTIVE' } },
        select: { id: true, user: { select: { profile: { select: { fullName: true, displayName: true, phone: true } } } } },
      }),
      this.prisma.class.findMany({ where: { schoolId, deletedAt: null, academicYear: { isCurrent: true } }, select: { id: true, name: true } }),
    ]);
    const entries = rows.map(({ status, date, ...r }) => ({ ...r, date: ymdOf(date), off: status === 'CANCELLED' || status === 'RESCHEDULED' }));
    return {
      from: ymdOf(monday),
      entries,
      clashes: findClashes(entries),
      teachers: teachers.map((t) => ({ id: t.id, name: t.user.profile?.displayName ?? t.user.profile?.fullName ?? '', phone: t.user.profile?.phone ?? null })).sort((a, b) => vi(a.name, b.name)),
      classes: classes.sort((a, b) => vi(a.name, b.name)),
    };
  }

  // ───────────────────────── Chuyên cần ─────────────────────────

  async absences(user: AuthUser, q: OfficeRangeQueryDto) {
    const schoolId = this.school(user);
    const date = this.range(q.from, q.to);
    const session = { date, class: { schoolId, deletedAt: null }, ...(q.classId ? { classId: q.classId } : {}) };
    const [records, sessions] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: { status: { in: ['EXCUSED_ABSENT', 'UNEXCUSED_ABSENT', 'LATE'] }, student: { deletedAt: null }, session },
        select: {
          status: true,
          studentId: true,
          session: { select: { date: true, classId: true, class: { select: { name: true } } } },
          student: { select: { studentCode: true, user: { select: { profile: { select: { fullName: true } } } }, contact: { select: { guardians: true } } } },
        },
      }),
      this.prisma.attendanceSession.findMany({ where: session, select: { classId: true, class: { select: { name: true } }, _count: { select: { records: true } } } }),
    ]);
    const students = new Map<string, { studentId: string; studentCode: string; fullName: string; classId: string; className: string; excused: number; unexcused: number; late: number; days: Set<string>; guardian: { name: string; phone: string } | null }>();
    const classes = new Map<string, { classId: string; className: string; sessions: number; marked: number; absent: number }>();
    for (const s of sessions) {
      const c = classes.get(s.classId) ?? { classId: s.classId, className: s.class.name, sessions: 0, marked: 0, absent: 0 };
      if (s._count.records) c.sessions++;
      c.marked += s._count.records;
      classes.set(s.classId, c);
    }
    for (const r of records) {
      const key = `${r.session.classId}:${r.studentId}`;
      const g = readGuardians(r.student.contact?.guardians).find((x) => x.phone);
      const row = students.get(key) ?? {
        studentId: r.studentId,
        studentCode: r.student.studentCode,
        fullName: r.student.user.profile?.fullName ?? r.student.studentCode,
        classId: r.session.classId,
        className: r.session.class.name,
        excused: 0,
        unexcused: 0,
        late: 0,
        days: new Set<string>(),
        guardian: g ? { name: [g.relation, g.name].filter(Boolean).join(' '), phone: g.phone } : null,
      };
      if (r.status === 'LATE') row.late++;
      else {
        row[r.status === 'EXCUSED_ABSENT' ? 'excused' : 'unexcused']++;
        row.days.add(ymdOf(r.session.date));
        const c = classes.get(r.session.classId);
        if (c) c.absent++;
      }
      students.set(key, row);
    }
    return {
      students: [...students.values()]
        .map((s) => ({ ...s, days: s.days.size }))
        .sort((a, b) => b.unexcused - a.unexcused || b.excused - a.excused || b.late - a.late || vi(a.className, b.className) || vi(a.fullName, b.fullName)),
      classes: [...classes.values()].filter((c) => c.sessions).sort((a, b) => vi(a.className, b.className)),
    };
  }

  async absencesExcel(user: AuthUser, q: OfficeRangeQueryDto): Promise<Buffer> {
    const d = await this.absences(user, q);
    const wb = new ExcelJS.Workbook();
    const span = `từ ${q.from.split('-').reverse().join('/')} đến ${q.to.split('-').reverse().join('/')}`;
    sheet(wb, 'Theo học sinh', `Học sinh vắng, đi muộn ${span}`, ['STT', 'Mã học sinh', 'Họ và tên', 'Lớp', 'Tiết vắng không phép', 'Tiết vắng có phép', 'Số ngày vắng', 'Đi muộn', 'Phụ huynh', 'SĐT phụ huynh'], [6, 16, 30, 12, 20, 18, 14, 10, 28, 16], d.students.map((s, i) => [i + 1, s.studentCode, s.fullName, s.className, s.unexcused, s.excused, s.days, s.late, s.guardian?.name ?? '', s.guardian?.phone ?? '']));
    sheet(wb, 'Theo lớp', `Chuyên cần các lớp ${span}`, ['STT', 'Lớp', 'Số buổi điểm danh', 'Lượt vắng', 'Tỉ lệ đi học (%)'], [6, 16, 20, 14, 18], d.classes.map((c, i) => [i + 1, c.className, c.sessions, c.absent, c.marked ? Math.round((1 - c.absent / c.marked) * 1000) / 10 : '']));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ───────────────────────── Hồ sơ toàn trường ─────────────────────────

  private guardianOf(v: Prisma.JsonValue | undefined) {
    const g = readGuardians(v).find((x) => x.name);
    return g ? { relation: g.relation, name: g.name } : null;
  }

  private members(schoolId: string, classIds?: string[]) {
    return this.prisma.classMember.findMany({
      where: { status: 'ACTIVE', ...(classIds ? { classId: { in: classIds } } : {}), class: { schoolId, deletedAt: null, academicYear: { isCurrent: true } }, student: { deletedAt: null } },
      select: {
        class: { select: { id: true, name: true, gradeLevel: true, academicYear: { select: { name: true } } } },
        student: { select: { id: true, studentCode: true, dateOfBirth: true, gender: true, user: { select: { profile: { select: { fullName: true } } } }, contact: true } },
      },
    });
  }

  /** Học sinh đang học trong năm học hiện hành; em học nhiều lớp thì mỗi lớp một dòng. Giáo viên chỉ thấy lớp mình dạy. */
  async register(user: AuthUser) {
    const schoolId = this.school(user);
    const [school, rows] = await Promise.all([this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true, address: true } }), this.members(schoolId, isAdmin(user) ? undefined : ((await this.access.manageableClassIds(user)) ?? []))]);
    return {
      school,
      year: rows[0]?.class.academicYear.name ?? null,
      students: rows
        .map((r) => ({
          id: r.student.id,
          studentCode: r.student.studentCode,
          fullName: r.student.user.profile?.fullName ?? r.student.studentCode,
          classId: r.class.id,
          className: r.class.name,
          gradeLevel: r.class.gradeLevel,
          dateOfBirth: r.student.dateOfBirth ? ymdOf(r.student.dateOfBirth) : null,
          gender: r.student.gender,
          address: r.student.contact?.address ?? null,
          hasPhone: readGuardians(r.student.contact?.guardians).some((g) => g.phone),
          guardian: this.guardianOf(r.student.contact?.guardians),
        }))
        .sort((a, b) => a.gradeLevel - b.gradeLevel || vi(a.className, b.className) || vi(a.fullName, b.fullName)),
    };
  }

  async registerExcel(user: AuthUser, meta: RequestMeta): Promise<Buffer> {
    const schoolId = this.school(user);
    const rows = await this.members(schoolId);
    const wb = new ExcelJS.Workbook();
    const list = rows
      .map((r) => ({ c: r.class, s: r.student, name: r.student.user.profile?.fullName ?? '', g: readGuardians(r.student.contact?.guardians) }))
      .sort((a, b) => a.c.gradeLevel - b.c.gradeLevel || vi(a.c.name, b.c.name) || vi(a.name, b.name));
    sheet(
      wb,
      'Học sinh',
      `Danh sách học sinh toàn trường${rows[0] ? ` năm học ${rows[0].class.academicYear.name}` : ''}`,
      ['STT', 'Mã học sinh', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'Lớp', 'Địa chỉ', 'SĐT học sinh', 'Phụ huynh', 'SĐT phụ huynh'],
      [6, 16, 30, 13, 10, 12, 36, 15, 36, 26],
      list.map((x, i) => [i + 1, x.s.studentCode, x.name, x.s.dateOfBirth ? ymdOf(x.s.dateOfBirth).split('-').reverse().join('/') : '', x.s.gender ? { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }[x.s.gender] : '', x.c.name, x.s.contact?.address ?? '', x.s.contact?.phone ?? '', x.g.map((g) => (g.relation && g.name ? `${g.name} (${g.relation})` : g.name || g.relation)).join('; '), x.g.map((g) => g.phone).filter(Boolean).join('; ')]),
    );
    await this.audit.log({ actorId: user.id, action: 'office.export_register', entityType: 'school', entityId: schoolId, metadata: { count: list.length }, ip: meta.ip });
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ───────────────────────── Thông báo ─────────────────────────

  async announce(user: AuthUser, dto: OfficeAnnounceDto, meta: RequestMeta) {
    const schoolId = this.school(user);
    const ids = [...new Set(dto.ids ?? [])];
    let userIds: string[];
    if (dto.to === 'CLASSES') {
      if (!ids.length) throw new BadRequestException('Chọn ít nhất một lớp');
      if ((await this.prisma.class.count({ where: { id: { in: ids }, schoolId, deletedAt: null } })) !== ids.length) throw new ForbiddenException('Có lớp không thuộc trường này');
      userIds = await this.notifications.studentUserIds(ids);
    } else {
      const rows = await this.prisma.teacher.findMany({ where: { schoolId, deletedAt: null, user: { deletedAt: null, status: 'ACTIVE' }, ...(ids.length ? { id: { in: ids } } : {}) }, select: { userId: true } });
      if (ids.length && rows.length !== ids.length) throw new ForbiddenException('Có giáo viên không thuộc trường này');
      userIds = rows.map((r) => r.userId);
    }
    if (!userIds.length) throw new BadRequestException('Chưa có ai để nhận thông báo');
    const sent = await this.notifications.notify({ type: 'TEACHER_ANNOUNCEMENT', title: dto.title, body: dto.body, senderId: user.id, userIds });
    if (!sent) throw new BadRequestException('Không gửi được thông báo, thử lại sau');
    await this.audit.log({ actorId: user.id, action: 'office.announce', entityType: 'school', entityId: schoolId, metadata: { to: dto.to, count: sent }, ip: meta.ip });
    return { sent };
  }
}

export function sheet(wb: ExcelJS.Workbook, name: string, title: string, head: string[], widths: number[], rows: (string | number)[][]) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3 }] });
  ws.mergeCells(1, 1, 1, head.length);
  ws.getCell(1, 1).value = title;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.addRow([]);
  const border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } } as const;
  const h = ws.addRow(head);
  h.font = { bold: true };
  h.eachCell((c) => {
    c.border = border;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  });
  for (const r of rows) ws.addRow(r).eachCell({ includeEmpty: true }, (c) => (c.border = border));
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
}
