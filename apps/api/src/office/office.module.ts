import { Body, ConflictException, Controller, ForbiddenException, Get, Injectable, Module, HttpCode, NotFoundException, Post, Query, UploadedFile, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import type { AttendanceSessionStatus } from '@prisma/client';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@teacheros/shared';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthModule } from '../auth/auth.module';
import { PasswordService } from '../auth/password.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { readGuardians } from '../students/contact';
import { buildNameTemplate, parseNameList } from './name-list';
import { covers, xlsx } from './office-common';
import { OfficeCoverController, OfficeCoverService } from './office-cover';
import { OfficeDocumentsController, OfficeDocumentsService } from './office-documents';
import { OfficeStudentsController, OfficeStudentsService } from './office-students';
import { OfficeAnnounceDto, OfficeRangeQueryDto, OfficeRecordsService, OfficeWeekQueryDto, SheetsDto, buildSheets } from './office-records';

export class CreateOfficeStaffDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value))
  @IsString()
  @MinLength(2, { message: 'Họ tên quá ngắn' })
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  password: string;

  @ApiProperty()
  @IsUUID()
  schoolId: string;
}

export class OfficeDayQueryDto {
  @IsOptional()
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, { message: 'Ngày không hợp lệ' })
  date?: string;
}

/** Ngày và giờ hiện tại ở Việt Nam */
export function vnNow(now = Date.now()): { date: string; time: string } {
  const s = new Date(now + 7 * 3600_000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

export type LessonState = 'OFF' | 'UPCOMING' | 'MISSING' | 'OPEN' | 'DONE';

/** Tiết này đã điểm danh chưa: nghỉ / chưa tới giờ / tới giờ mà chưa điểm danh / đang điểm danh / đã có điểm danh. */
export function lessonState(off: boolean, date: string, startTime: string, session: { status: AttendanceSessionStatus; marked: number } | undefined, now: { date: string; time: string }): LessonState {
  if (off) return 'OFF';
  if (session && (session.marked > 0 || session.status === 'FINALIZED')) return session.status === 'OPEN' ? 'OPEN' : 'DONE';
  const started = date < now.date || (date === now.date && startTime <= now.time);
  return started ? 'MISSING' : 'UPCOMING';
}

@Injectable()
export class OfficeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  /** Cả trường trong một ngày: từng tiết đã điểm danh chưa, em nào vắng, số gọi cho phụ huynh. */
  async day(user: AuthUser, date?: string) {
    if (!user.schoolId) throw new ForbiddenException('Tài khoản giáo vụ chưa gắn với trường nào');
    const now = vnNow();
    const ymd = date ?? now.date;
    const on = new Date(`${ymd}T00:00:00.000Z`);
    if (Number.isNaN(on.getTime()) || on.toISOString().slice(0, 10) !== ymd) throw new NotFoundException('Ngày không tồn tại');
    const klass = { schoolId: user.schoolId, deletedAt: null };
    const person = { select: { user: { select: { profile: { select: { fullName: true, displayName: true, phone: true } } } } } } as const;

    const [entries, sessions, leaves] = await Promise.all([
      this.prisma.timetableEntry.findMany({
        where: { date: on, class: klass },
        orderBy: [{ startTime: 'asc' }, { class: { name: 'asc' } }],
        take: 1000,
        select: { id: true, classId: true, teacherId: true, period: true, startTime: true, endTime: true, subject: true, room: true, status: true, class: { select: { name: true } }, teacher: person, substitute: { select: { substitute: person } } },
      }),
      this.prisma.attendanceSession.findMany({
        where: { date: on, class: klass },
        select: {
          classId: true,
          teacherId: true,
          timetableEntryId: true,
          status: true,
          class: { select: { name: true } },
          timetableEntry: { select: { period: true } },
          _count: { select: { records: true } },
          records: {
            where: { status: { in: ['EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'] }, student: { deletedAt: null } },
            select: {
              status: true,
              note: true,
              student: { select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } }, contact: { select: { guardians: true } } } },
            },
          },
        },
      }),
      this.prisma.studentLeave.findMany({
        where: { schoolId: user.schoolId, fromDate: { lte: on }, toDate: { gte: on }, student: { deletedAt: null } },
        select: { studentId: true, fromDate: true, toDate: true, periods: true, reason: true },
      }),
    ]);

    const lessons = entries.map((e) => {
      // Điểm danh theo tiết; hoặc giáo viên điểm danh cả buổi, không gắn tiết nào
      const s = sessions.find((x) => x.timetableEntryId === e.id) ?? sessions.find((x) => !x.timetableEntryId && x.classId === e.classId && x.teacherId === e.teacherId);
      const profile = e.teacher.user.profile;
      return {
        id: e.id,
        classId: e.classId,
        className: e.class.name,
        period: e.period,
        startTime: e.startTime,
        endTime: e.endTime,
        subject: e.subject,
        room: e.room,
        teacher: profile?.displayName ?? profile?.fullName ?? '',
        // Đang có người dạy thay thì gọi người dạy thay
        teacherPhone: (e.substitute ? e.substitute.substitute?.user.profile?.phone : profile?.phone) ?? null,
        /** Người dạy thay; '' = lớp tự học; null = giáo viên dạy bình thường */
        cover: e.substitute ? (e.substitute.substitute?.user.profile?.displayName ?? e.substitute.substitute?.user.profile?.fullName ?? '') : null,
        state: lessonState(e.status === 'CANCELLED' || e.status === 'RESCHEDULED', ymd, e.startTime, s && { status: s.status, marked: s._count.records }, now),
      };
    });

    const absent = new Map<string, { studentId: string; studentCode: string; fullName: string; classId: string; className: string; periods: number[]; unexcused: boolean; note: string | null; leave: string | null; guardians: ReturnType<typeof readGuardians> }>();
    for (const s of sessions) {
      for (const r of s.records) {
        const key = `${s.classId}:${r.student.id}`;
        const row = absent.get(key) ?? {
          studentId: r.student.id,
          studentCode: r.student.studentCode,
          fullName: r.student.user.profile?.fullName ?? r.student.studentCode,
          classId: s.classId,
          className: s.class.name,
          periods: [],
          unexcused: false,
          note: null,
          leave: null,
          guardians: readGuardians(r.student.contact?.guardians),
        };
        if (s.timetableEntry) row.periods.push(s.timetableEntry.period);
        row.unexcused ||= r.status === 'UNEXCUSED_ABSENT';
        row.note ??= r.note;
        row.leave ??= leaves.find((l) => l.studentId === r.student.id && covers(l, on, s.timetableEntry?.period ?? null))?.reason ?? null;
        absent.set(key, row);
      }
    }
    const absences = [...absent.values()]
      .map((a) => ({ ...a, periods: [...new Set(a.periods)].sort((x, y) => x - y) }))
      .sort((a, b) => Number(b.unexcused) - Number(a.unexcused) || a.className.localeCompare(b.className, 'vi', { numeric: true }) || a.fullName.localeCompare(b.fullName, 'vi'));
    return { date: ymd, today: now.date, lessons, absences, leaves: new Set(leaves.map((l) => l.studentId)).size };
  }

  /** Quản trị tạo tài khoản giáo vụ. Luôn là tài khoản riêng, không gộp vào tài khoản giáo viên. */
  async createStaff(actor: AuthUser, dto: CreateOfficeStaffDto, meta: RequestMeta) {
    const school = await this.prisma.school.findFirst({ where: { id: dto.schoolId, deletedAt: null }, select: { id: true } });
    if (!school) throw new NotFoundException('Không tìm thấy trường');
    const exists = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' } }, select: { id: true } });
    if (exists) throw new ConflictException('Email đã được sử dụng');
    const passwordHash = await this.passwords.hash(dto.password);
    const role = await this.prisma.role.upsert({
      where: { code: 'OFFICE' },
      update: {},
      create: { code: 'OFFICE', name: 'Giáo vụ', description: 'Theo dõi điểm danh và quản lý hồ sơ học sinh trong trường' },
    });
    return this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          mustChangePassword: true,
          profile: { create: { fullName: dto.fullName, title: 'Giáo vụ' } },
          roles: { create: { roleId: role.id } },
          officeStaff: { create: { schoolId: school.id } },
        },
        select: { id: true, email: true },
      });
      await this.audit.log({ actorId: actor.id, action: 'user.create_office', entityType: 'user', entityId: u.id, metadata: { roles: ['OFFICE'] }, ip: meta.ip }, tx);
      return u;
    });
  }
}

@ApiTags('Office')
@ApiBearerAuth()
@Controller('office')
export class OfficeController {
  constructor(
    private readonly office: OfficeService,
    private readonly records: OfficeRecordsService,
  ) {}

  @Get('day')
  @Roles('OFFICE')
  @ApiOperation({ summary: 'Giáo vụ: điểm danh và học sinh vắng của cả trường trong một ngày' })
  day(@CurrentUser() user: AuthUser, @Query() q: OfficeDayQueryDto) {
    return this.office.day(user, q.date);
  }

  @Get('timetable')
  @Roles('OFFICE')
  @ApiOperation({ summary: 'Thời khóa biểu cả trường trong tuần, kèm các tiết bị trùng' })
  timetable(@CurrentUser() user: AuthUser, @Query() q: OfficeWeekQueryDto) {
    return this.records.timetable(user, q.from);
  }

  @Get('absences')
  @Roles('OFFICE')
  @ApiOperation({ summary: 'Tổng hợp vắng, đi muộn theo học sinh và theo lớp' })
  absences(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return this.records.absences(user, q);
  }

  @Get('absences/export')
  @Roles('OFFICE')
  async absencesExport(@CurrentUser() user: AuthUser, @Query() q: OfficeRangeQueryDto) {
    return xlsx(await this.records.absencesExcel(user, q), 'chuyen-can');
  }

  @Get('register')
  @Roles('OFFICE', 'TEACHER')
  @ApiOperation({ summary: 'Học sinh năm học hiện hành để làm giấy tờ (giáo vụ: toàn trường, giáo viên: lớp mình)' })
  register(@CurrentUser() user: AuthUser) {
    return this.records.register(user);
  }

  @Get('register/export')
  @Roles('OFFICE')
  async registerExport(@CurrentUser() user: AuthUser, @ReqMeta() meta: RequestMeta) {
    return xlsx(await this.records.registerExcel(user, meta), 'hoc-sinh-toan-truong');
  }

  @Post('names')
  @HttpCode(200)
  @Roles('OFFICE', 'TEACHER')
  @ApiOperation({ summary: 'Đọc danh sách tên từ Excel để in giấy tờ, không lưu vào hệ thống' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  async names(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Chưa chọn file');
    if (!/\.xlsx$/i.test(file.originalname)) throw new BadRequestException('Chỉ nhận file Excel .xlsx. File .xls cũ thì mở bằng Excel rồi chọn Lưu thành .xlsx.');
    const r = await parseNameList(file.buffer);
    if ('error' in r) throw new BadRequestException(r.error);
    return r;
  }

  @Post('sheets')
  @HttpCode(200)
  @Roles('OFFICE')
  @ApiOperation({ summary: 'Tạo file Excel từ bảng đã xếp trên trang (phòng thi)' })
  async sheets(@Body() dto: SheetsDto) {
    return xlsx(await buildSheets(dto.sheets), 'xep-phong-thi');
  }

  @Get('names/template')
  @Roles('OFFICE', 'TEACHER')
  async namesTemplate() {
    return xlsx(await buildNameTemplate(), 'mau-danh-sach-ten');
  }

  @Post('announce')
  @HttpCode(200)
  @Roles('OFFICE')
  @ApiOperation({ summary: 'Gửi thông báo cho giáo viên hoặc học sinh các lớp' })
  announce(@CurrentUser() user: AuthUser, @Body() dto: OfficeAnnounceDto, @ReqMeta() meta: RequestMeta) {
    return this.records.announce(user, dto, meta);
  }

  @Post('staff')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Quản trị tạo tài khoản giáo vụ' })
  createStaff(@CurrentUser() actor: AuthUser, @Body() dto: CreateOfficeStaffDto, @ReqMeta() meta: RequestMeta) {
    return this.office.createStaff(actor, dto, meta);
  }
}

@Module({ imports: [AuthModule], controllers: [OfficeController, OfficeCoverController, OfficeStudentsController, OfficeDocumentsController], providers: [OfficeService, OfficeRecordsService, OfficeCoverService, OfficeStudentsService, OfficeDocumentsService] })
export class OfficeModule {}
