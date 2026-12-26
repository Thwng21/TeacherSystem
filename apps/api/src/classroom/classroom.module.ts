import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { GROUP_MAX, normalizeGroups, settingsOf } from '@teacheros/shared';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AssignmentsService } from '../assignments/assignments.service';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { vnDate } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { activeLesson, HelpQueue } from './help-queue';

export class GroupsQueryDto {
  @IsOptional()
  @IsUUID()
  entry?: string;
}

export class SaveGroupsDto {
  /** Từng phần tử được làm sạch bằng normalizeGroups */
  @IsArray()
  @ArrayMaxSize(GROUP_MAX)
  groups: unknown[];
}

export class RaiseHandDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  note?: string;
}

export class HelpOpenDto {
  @IsBoolean()
  open: boolean;
}

const RUNNING = ['SCHEDULED', 'MAKEUP', 'TAUGHT'] as const;
const lessonWindow = (e: { id: string; date: Date; startTime: string; endTime: string }) => {
  const at = (hhmm: string) => new Date(`${e.date.toISOString().slice(0, 10)}T${hhmm}:00+07:00`).getTime();
  return { id: e.id, start: at(e.startTime), end: at(e.endTime) };
};

/** Công cụ dùng ngay trong tiết: chia nhóm, học sinh gọi giúp. */
@Injectable()
export class ClassroomService {
  private readonly queue = new HelpQueue();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly assignments: AssignmentsService,
  ) {}

  // ───────────────────────── Nhóm ─────────────────────────

  private async groupKey(user: AuthUser, classId: string) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới chia nhóm');
    await this.access.assertCanManageClass(user, classId);
    // Mỗi giáo viên có cách chia riêng cho lớp
    return `grp:${classId}:${user.teacherId}`;
  }

  async groups(user: AuthUser, classId: string, entryId?: string) {
    const key = await this.groupKey(user, classId);
    const [gb, members, absent, saved] = await Promise.all([
      this.assignments.gradebook(user, classId),
      this.prisma.classMember.findMany({ where: { classId, status: 'ACTIVE', student: { deletedAt: null } }, select: { studentId: true, student: { select: { gender: true } } } }),
      entryId
        ? this.prisma.attendanceRecord.findMany({ where: { session: { classId, timetableEntryId: entryId }, status: { in: ['EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'] } }, select: { studentId: true } })
        : [],
      this.prisma.systemSetting.findUnique({ where: { key } }),
    ]);
    const gender = new Map(members.map((m) => [m.studentId, m.student.gender]));
    const away = new Set(absent.map((a) => a.studentId));
    return {
      students: gb.rows.map((r) => ({ id: r.studentId, number: r.studentNumber, fullName: r.fullName, gender: gender.get(r.studentId) ?? null, average: r.average.value, absent: away.has(r.studentId) })),
      groups: normalizeGroups(saved?.value, gb.rows.map((r) => r.studentId)),
    };
  }

  async saveGroups(user: AuthUser, classId: string, dto: SaveGroupsDto) {
    const key = await this.groupKey(user, classId);
    const ids = (await this.prisma.classMember.findMany({ where: { classId, status: 'ACTIVE', student: { deletedAt: null } }, select: { studentId: true } })).map((m) => m.studentId);
    const groups = normalizeGroups(dto.groups, ids);
    const value = groups as unknown as Prisma.InputJsonValue;
    await this.prisma.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    return { groups };
  }

  // ───────────────────────── Gọi giúp: giáo viên ─────────────────────────

  private async teacherEntry(user: AuthUser, id: string) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên của tiết này mới xem được');
    const e = await this.prisma.timetableEntry.findFirst({ where: { id, teacherId: user.teacherId }, select: { id: true, date: true, startTime: true, endTime: true, teacher: { select: { user: { select: { profile: { select: { preferences: true } } } } } } } });
    if (!e) throw new NotFoundException('Không tìm thấy tiết dạy');
    return { ...lessonWindow(e), helpOpen: settingsOf(e.teacher.user.profile?.preferences).helpOpen };
  }

  async help(user: AuthUser, entryId: string) {
    const e = await this.teacherEntry(user, entryId);
    const list = this.queue.list(entryId);
    const names = list.length
      ? await this.prisma.student.findMany({ where: { id: { in: list.map((h) => h.studentId) } }, select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } })
      : [];
    const nameOf = new Map(names.map((s) => [s.id, s.user.profile?.fullName ?? s.studentCode]));
    return { open: this.queue.isOpen(entryId, e.helpOpen), hands: list.map((h) => ({ ...h, fullName: nameOf.get(h.studentId) ?? 'Học sinh' })) };
  }

  async helped(user: AuthUser, entryId: string, studentId: string) {
    await this.teacherEntry(user, entryId);
    this.queue.lower(entryId, studentId);
    return this.help(user, entryId);
  }

  async setOpen(user: AuthUser, entryId: string, open: boolean) {
    this.queue.setOpen(await this.teacherEntry(user, entryId), open);
    return this.help(user, entryId);
  }

  // ───────────────────────── Gọi giúp: học sinh ─────────────────────────

  private async currentLesson(user: AuthUser) {
    if (!user.studentId) throw new ForbiddenException('Chỉ dành cho học sinh');
    const rows = await this.prisma.timetableEntry.findMany({
      where: {
        date: new Date(`${vnDate()}T00:00:00.000Z`),
        status: { in: [...RUNNING] },
        class: { deletedAt: null, members: { some: { studentId: user.studentId, status: 'ACTIVE' } } },
      },
      select: { id: true, date: true, startTime: true, endTime: true, subject: true, teacher: { select: { user: { select: { profile: { select: { preferences: true } } } } } } },
    });
    return activeLesson(rows.map((r) => ({ ...lessonWindow(r), subject: r.subject, helpOpen: settingsOf(r.teacher.user.profile?.preferences).helpOpen })), Date.now());
  }

  async myHelp(user: AuthUser) {
    const lesson = await this.currentLesson(user);
    if (!lesson || !this.queue.isOpen(lesson.id, lesson.helpOpen)) return { lesson: null, hand: null };
    const list = this.queue.list(lesson.id);
    const i = list.findIndex((h) => h.studentId === user.studentId);
    return { lesson: { id: lesson.id, subject: lesson.subject }, hand: i < 0 ? null : { position: i + 1, note: list[i].note, waited: list[i].waited } };
  }

  async raise(user: AuthUser, note: string) {
    const lesson = await this.currentLesson(user);
    if (!lesson) throw new BadRequestException('Em chỉ gọi giúp được trong giờ học');
    if (!this.queue.isOpen(lesson.id, lesson.helpOpen) || !this.queue.raise(lesson, user.studentId!, note.trim())) throw new BadRequestException('Thầy cô đang tạm tắt nút gọi giúp');
    return this.myHelp(user);
  }

  async lower(user: AuthUser) {
    const lesson = await this.currentLesson(user);
    if (lesson) this.queue.lower(lesson.id, user.studentId!);
    return this.myHelp(user);
  }
}

@ApiTags('Classroom')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('classroom')
export class ClassroomController {
  constructor(private readonly classroom: ClassroomService) {}

  @Get('groups/:classId')
  @ApiOperation({ summary: 'Danh sách lớp (điểm trung bình, em vắng) và cách chia nhóm đã lưu' })
  groups(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: GroupsQueryDto) {
    return this.classroom.groups(user, classId, q.entry);
  }

  @Put('groups/:classId')
  saveGroups(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SaveGroupsDto) {
    return this.classroom.saveGroups(user, classId, dto);
  }

  @Get('help/:entryId')
  @ApiOperation({ summary: 'Các em đang chờ giúp trong tiết, theo thứ tự gọi' })
  help(@CurrentUser() user: AuthUser, @Param('entryId', ParseUUIDPipe) entryId: string) {
    return this.classroom.help(user, entryId);
  }

  @Put('help/:entryId')
  setOpen(@CurrentUser() user: AuthUser, @Param('entryId', ParseUUIDPipe) entryId: string, @Body() dto: HelpOpenDto) {
    return this.classroom.setOpen(user, entryId, dto.open);
  }

  @Delete('help/:entryId/:studentId')
  helped(@CurrentUser() user: AuthUser, @Param('entryId', ParseUUIDPipe) entryId: string, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.classroom.helped(user, entryId, studentId);
  }
}

@ApiTags('Classroom')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/help')
export class StudentHelpController {
  constructor(private readonly classroom: ClassroomService) {}

  @Get()
  @ApiOperation({ summary: 'Tiết đang học và chỗ của em trong hàng chờ' })
  mine(@CurrentUser() user: AuthUser) {
    return this.classroom.myHelp(user);
  }

  @Post()
  @HttpCode(200)
  raise(@CurrentUser() user: AuthUser, @Body() dto: RaiseHandDto) {
    return this.classroom.raise(user, dto.note ?? '');
  }

  @Delete()
  lower(@CurrentUser() user: AuthUser) {
    return this.classroom.lower(user);
  }
}

@Module({ imports: [AssignmentsModule], controllers: [ClassroomController, StudentHelpController], providers: [ClassroomService] })
export class ClassroomModule {}
