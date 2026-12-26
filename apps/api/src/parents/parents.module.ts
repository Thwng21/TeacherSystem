import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { settingsOf } from '@teacheros/shared';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import type { Prisma } from '@prisma/client';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, Public, ReqMeta, Roles } from '../common/decorators';
import { SCHOOL_NAME_MAX, schoolNameOf, withSchoolName } from '../common/school-name';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { ConductModule, ConductService } from '../conduct/conduct.module';
import { vnDate } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { buildGradeTables, type TableGroup } from './grade-table';

const DAY = 86_400_000;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const ymd = (d: Date) => d.toISOString().slice(0, 10);

export class CreateLinksDto {
  @IsUUID()
  classId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(80)
  @IsUUID(undefined, { each: true })
  studentIds: string[];

  /** Số ngày link còn dùng được */
  @IsInt()
  @Min(1)
  @Max(366)
  days: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class UpdateLinkDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(366)
  days?: number;
}

export class SchoolNameDto {
  @IsString()
  @MaxLength(SCHOOL_NAME_MAX)
  name: string;

  /** true = dùng cho mọi lớp; false = chỉ lớp này */
  @IsBoolean()
  all: boolean;
}

export class ViewLinkDto {
  @Matches(/^[\w-]{43}$/, { message: 'Đường dẫn không đúng' })
  token: string;
}

/**
 * Kênh phụ huynh: mỗi học sinh một đường dẫn riêng, chỉ xem, thu hồi được.
 * Không lưu tên, số điện thoại hay bất kỳ thông tin nào của phụ huynh. Máy chủ chỉ lưu mã băm của link.
 */
@Injectable()
export class ParentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly assignments: AssignmentsService,
    private readonly conduct: ConductService,
  ) {}

  private teacherId(user: AuthUser) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được link phụ huynh');
    return user.teacherId;
  }

  async list(user: AuthUser, classId: string) {
    const teacherId = this.teacherId(user);
    const klass = await this.access.assertCanManageClass(user, classId);
    const roster = await this.assignments.roster(classId);
    const links = await this.prisma.parentLink.findMany({
      where: { teacherId, studentId: { in: roster.map((r) => r.studentId) }, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    const me = await this.prisma.profile.findUnique({ where: { userId: user.id }, select: { preferences: true } });
    const now = new Date();
    return {
      class: { id: klass.id, name: klass.name },
      school: schoolNameOf(me?.preferences, [classId]),
      students: roster.map((r) => {
        const l = links.find((x) => x.studentId === r.studentId);
        return {
          ...r,
          link: l ? { id: l.id, createdAt: l.createdAt, expiresAt: l.expiresAt, expired: l.expiresAt <= now, viewCount: l.viewCount, lastViewedAt: l.lastViewedAt, message: l.message } : null,
        };
      }),
    };
  }

  /** Tên trường phụ huynh nhìn thấy. Đọc lại mỗi lần mở nên đường dẫn đã gửi cũng đổi theo. */
  async setSchool(user: AuthUser, classId: string, dto: SchoolNameDto) {
    this.teacherId(user);
    await this.access.assertCanManageClass(user, classId);
    const p = await this.prisma.profile.findUniqueOrThrow({ where: { userId: user.id }, select: { preferences: true } });
    let prefs: Prisma.InputJsonValue = withSchoolName(p.preferences, dto.name, classId);
    // Dùng cho mọi lớp: đặt tên chung và bỏ hết tên riêng của từng lớp
    if (dto.all) prefs = { ...(withSchoolName(p.preferences, dto.name) as Prisma.InputJsonObject), classSchools: {} };
    await this.prisma.profile.update({ where: { userId: user.id }, data: { preferences: prefs } });
    return { school: schoolNameOf(prefs, [classId]) };
  }

  /** Tạo link mới; link cũ của cùng giáo viên cho em đó ngừng hoạt động. Mã link chỉ trả về một lần. */
  async create(user: AuthUser, dto: CreateLinksDto, m: RequestMeta) {
    const teacherId = this.teacherId(user);
    await this.access.assertCanManageClass(user, dto.classId);
    const roster = new Map((await this.assignments.roster(dto.classId)).map((r) => [r.studentId, r]));
    const ids = [...new Set(dto.studentIds)];
    if (ids.some((id) => !roster.has(id))) throw new BadRequestException('Có học sinh không thuộc lớp này');
    const expiresAt = new Date(Date.now() + dto.days * DAY);
    const made = ids.map((studentId) => ({ studentId, token: randomBytes(32).toString('base64url') }));
    await this.prisma.$transaction([
      this.prisma.parentLink.updateMany({ where: { teacherId, studentId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.parentLink.createMany({ data: made.map((x) => ({ studentId: x.studentId, teacherId, tokenHash: hash(x.token), message: dto.message?.trim() || null, expiresAt })) }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'parent_link.create', entityType: 'class', entityId: dto.classId, metadata: { count: ids.length, days: dto.days }, ip: m.ip });
    return { expiresAt, links: made.map((x) => ({ ...x, fullName: roster.get(x.studentId)!.fullName, studentCode: roster.get(x.studentId)!.studentCode })) };
  }

  private async own(user: AuthUser, id: string) {
    const l = await this.prisma.parentLink.findFirst({ where: { id, teacherId: this.teacherId(user), revokedAt: null } });
    if (!l) throw new NotFoundException('Không tìm thấy link phụ huynh');
    return l;
  }

  async update(user: AuthUser, id: string, dto: UpdateLinkDto) {
    await this.own(user, id);
    await this.prisma.parentLink.update({
      where: { id },
      data: { ...(dto.message !== undefined ? { message: dto.message?.trim() || null } : {}), ...(dto.days ? { expiresAt: new Date(Date.now() + dto.days * DAY) } : {}) },
    });
    return { ok: true };
  }

  async revoke(user: AuthUser, id: string, m: RequestMeta) {
    const l = await this.own(user, id);
    await this.prisma.parentLink.update({ where: { id }, data: { revokedAt: new Date() } });
    await this.audit.log({ actorId: user.id, action: 'parent_link.revoke', entityType: 'student', entityId: l.studentId, ip: m.ip });
  }

  async revokeClass(user: AuthUser, classId: string, m: RequestMeta) {
    const teacherId = this.teacherId(user);
    await this.access.assertCanManageClass(user, classId);
    const ids = (await this.assignments.roster(classId)).map((r) => r.studentId);
    const { count } = await this.prisma.parentLink.updateMany({ where: { teacherId, studentId: { in: ids }, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log({ actorId: user.id, action: 'parent_link.revoke_class', entityType: 'class', entityId: classId, metadata: { count }, ip: m.ip });
    return { count };
  }

  // ───────────────────────── Phụ huynh xem (không đăng nhập) ─────────────────────────

  async view(token: string) {
    const gone = () => new NotFoundException('Đường dẫn này không còn dùng được. Phụ huynh liên hệ thầy cô để nhận đường dẫn mới.');
    const link = await this.prisma.parentLink.findUnique({
      where: { tokenHash: hash(token) },
      include: {
        teacher: { select: { id: true, userId: true, deletedAt: true, user: { select: { status: true, profile: { select: { fullName: true, preferences: true, phone: true } } } } } },
        student: { select: { id: true, userId: true, deletedAt: true, user: { select: { profile: { select: { fullName: true } } } } } },
      },
    });
    if (!link || link.revokedAt || link.expiresAt <= new Date() || link.student.deletedAt || link.teacher.deletedAt || link.teacher.user.status !== 'ACTIVE') throw gone();
    // Chỉ các lớp giáo viên này còn dạy và học sinh còn học; hết phân công thì link tự hết tác dụng
    const members = await this.prisma.classMember.findMany({
      where: { studentId: link.studentId, status: 'ACTIVE', class: { deletedAt: null, teachers: { some: { teacherId: link.teacherId, unassignedAt: null } } } },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            termId: true,
            academicYear: { select: { name: true, terms: { select: { id: true, name: true, startDate: true } } } },
            teachers: { select: { teacherId: true, subject: true, unassignedAt: true } },
          },
        },
      },
    });
    if (!members.length) throw gone();
    const classIds = members.map((x) => x.class.id);
    const asStudent = { id: link.student.userId, studentId: link.studentId, teacherId: null, roles: ['STUDENT'], schoolId: null, mustChangePassword: false } as unknown as AuthUser;
    const today = vnDate();
    const day0 = new Date(`${today}T00:00:00Z`);

    const attendance = await this.prisma.attendanceRecord.findMany({
      where: { studentId: link.studentId, session: { classId: { in: classIds } } },
      orderBy: { session: { date: 'desc' } },
      take: 200,
      select: { status: true, note: true, session: { select: { date: true, class: { select: { name: true } }, timetableEntry: { select: { period: true, subject: true } } } } },
    });
    const grades = (await this.assignments.studentGrades(asStudent)).filter((g) => g.final && classIds.includes(g.classId));
    // Mỗi giáo viên có điểm trong lớp là một bảng; bảng của người gửi đường dẫn đứng đầu
    const groups: TableGroup[] = members.flatMap(({ class: c }) =>
      [...new Map(grades.filter((g) => g.classId === c.id).map((g) => [g.teacherId, g.teacher])).entries()]
        .sort(([a], [b]) => Number(b === link.teacherId) - Number(a === link.teacherId))
        .map(([teacherId, teacher]) => ({
          classId: c.id,
          teacherId,
          teacher,
          className: c.name,
          subject: (c.teachers.find((t) => t.teacherId === teacherId && !t.unassignedAt) ?? c.teachers.find((t) => t.teacherId === teacherId))?.subject ?? '',
          terms: c.academicYear.terms.filter((t) => !c.termId || t.id === c.termId),
        })),
    );
    const { tables, labels } = buildGradeTables(grades, groups);
    const work = (await this.assignments.studentList(asStudent)).filter((a) => classIds.includes(a.classId));
    const conduct = await this.conduct.book(link.studentId, classIds);
    const lessons = await this.prisma.timetableEntry.findMany({
      where: { classId: { in: classIds }, date: { gte: day0, lt: new Date(day0.getTime() + 7 * DAY) }, status: { notIn: ['RESCHEDULED'] } },
      orderBy: [{ date: 'asc' }, { period: 'asc' }],
      select: { id: true, date: true, period: true, startTime: true, endTime: true, subject: true, room: true, status: true, class: { select: { name: true } } },
    });
    const news = await this.prisma.notification.findMany({
      where: { type: 'TEACHER_ANNOUNCEMENT', senderId: link.teacher.userId, recipients: { some: { userId: link.student.userId } }, createdAt: { gt: new Date(Date.now() - 60 * DAY) } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, title: true, body: true, createdAt: true },
    });
    await this.prisma.parentLink.update({ where: { id: link.id }, data: { viewCount: { increment: 1 }, lastViewedAt: new Date() } });

    const counts = { PRESENT: 0, LATE: 0, EXCUSED_ABSENT: 0, UNEXCUSED_ABSENT: 0, OTHER: 0 };
    for (const r of attendance) counts[r.status]++;
    return {
      student: { fullName: link.student.user.profile?.fullName ?? '' },
      classes: members.map((x) => ({ name: x.class.name, year: x.class.academicYear.name })),
      teacher: link.teacher.user.profile?.fullName ?? '',
      // Chỉ khi giáo viên tự bật trong Cài đặt
      phone: settingsOf(link.teacher.user.profile?.preferences).phoneToParents ? (link.teacher.user.profile?.phone ?? '') : '',
      school: schoolNameOf(link.teacher.user.profile?.preferences, classIds),
      message: link.message,
      expiresAt: link.expiresAt,
      attendance: {
        counts,
        rate: attendance.length ? Math.round(((counts.PRESENT + counts.LATE) / attendance.length) * 1000) / 10 : null,
        issues: attendance
          .filter((r) => r.status !== 'PRESENT')
          .slice(0, 20)
          .map((r) => ({ date: ymd(r.session.date), status: r.status, note: r.note, className: r.session.class.name, period: r.session.timetableEntry?.period ?? null, subject: r.session.timetableEntry?.subject ?? null })),
      },
      gradeTables: tables,
      grades: grades.slice(0, 60).map((g, i) => ({ column: labels[i], title: g.title, kind: g.kind, className: g.className, score: g.score, absent: g.absent, totalPoints: g.totalPoints, comment: g.comment, returnedAt: g.returnedAt })),
      work: work
        .filter((a) => !a.attempts && !a.notOpenYet)
        .slice(0, 30)
        .map((a) => ({ title: a.title, className: a.className, kind: a.assessmentKind, dueAt: a.dueAt, overdue: a.overdue, closed: a.closed, inProgress: a.inProgress })),
      conduct: { total: conduct.total, plus: conduct.plus, minus: conduct.minus, badges: conduct.badges, weeks: conduct.weeks, records: conduct.records.slice(0, 15).map(({ id: _id, ...r }) => r) },
      lessons: lessons.map((l) => ({ ...l, date: ymd(l.date), class: l.class.name })),
      news,
    };
  }
}

@ApiTags('Parents')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('parents')
export class ParentsController {
  constructor(private readonly parents: ParentsService) {}

  @Get('classes/:classId')
  @ApiOperation({ summary: 'Tình trạng link phụ huynh của lớp' })
  list(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.parents.list(user, classId);
  }

  @Put('classes/:classId/school')
  @ApiOperation({ summary: 'Đổi tên trường hiện cho phụ huynh' })
  setSchool(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SchoolNameDto) {
    return this.parents.setSchool(user, classId, dto);
  }

  @Post('links')
  @Header('Cache-Control', 'no-store')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLinksDto, @ReqMeta() m: RequestMeta) {
    return this.parents.create(user, dto, m);
  }

  @Patch('links/:id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLinkDto) {
    return this.parents.update(user, id, dto);
  }

  @Delete('links/:id')
  @HttpCode(204)
  revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() m: RequestMeta) {
    return this.parents.revoke(user, id, m);
  }

  @Delete('classes/:classId/links')
  revokeClass(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @ReqMeta() m: RequestMeta) {
    return this.parents.revokeClass(user, classId, m);
  }
}

@ApiTags('Parents')
@Controller('parent-view')
export class ParentViewController {
  constructor(private readonly parents: ParentsService) {}

  /** Mã nằm trong thân yêu cầu (không ở URL) để không lọt vào nhật ký máy chủ. */
  @Post()
  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Phụ huynh xem tình hình học tập của con bằng mã link' })
  view(@Body() dto: ViewLinkDto) {
    return this.parents.view(dto.token);
  }
}

@Module({ imports: [AssignmentsModule, ConductModule], controllers: [ParentsController, ParentViewController], providers: [ParentsService] })
export class ParentsModule {}
