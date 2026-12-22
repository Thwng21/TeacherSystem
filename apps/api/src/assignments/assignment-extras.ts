import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, HttpException, HttpStatus, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CurrentUser, Roles } from '../common/decorators';
import { isTargeted } from '../common/targeting';
import type { AuthUser } from '../common/types/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AssignmentsService } from './assignments.service';

export const FOCUS_KINDS = ['HIDDEN', 'BLUR', 'FULLSCREEN', 'PASTE'] as const;
export type FocusKind = (typeof FOCUS_KINDS)[number];
const MAX_EVENTS = 300;
const MAX_ASKS_PER_HOUR = 20;

export const DEFAULT_OPTIONS = { monitorFocus: false, requireFull: false, blockCopy: false, allowComments: true };

export class OptionsDto {
  @IsOptional()
  @IsBoolean()
  monitorFocus?: boolean;

  @IsOptional()
  @IsBoolean()
  requireFull?: boolean;

  @IsOptional()
  @IsBoolean()
  blockCopy?: boolean;

  @IsOptional()
  @IsBoolean()
  allowComments?: boolean;
}

export class FocusEventDto {
  @Matches(/^[\w-]{8,40}$/)
  key: string;

  @IsIn(FOCUS_KINDS)
  kind: FocusKind;

  @IsDateString()
  leftAt: string;

  @IsInt()
  @Min(0)
  @Max(86_400)
  seconds: number;
}

export class FocusEventsDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => FocusEventDto)
  events: FocusEventDto[];
}

export class AskDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body: string;
}

export class ReplyDto extends AskDto {
  @IsUUID()
  studentId: string;

  /** Cho cả lớp cùng xem câu hỏi gần nhất và câu trả lời này (ẩn tên người hỏi) */
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class PublicDto {
  @IsBoolean()
  isPublic: boolean;
}

/** Tùy chọn giám sát khi làm bài và hỏi đáp dưới bài tập. */
@Injectable()
export class AssignmentExtrasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assignments: AssignmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ───────────────────────── Tùy chọn ─────────────────────────

  async options(user: AuthUser, id: string) {
    await this.assignments.getOwned(user, id);
    return this.assignments.optionsOf(id);
  }

  async saveOptions(user: AuthUser, id: string, dto: OptionsDto) {
    await this.assignments.getOwned(user, id);
    const data = { ...dto };
    // Đòi toàn màn hình thì phải ghi lại khi thoát ra, nếu không tùy chọn không có tác dụng
    if (data.requireFull) data.monitorFocus = true;
    if (data.monitorFocus === false) data.requireFull = false;
    await this.prisma.assignmentOptions.upsert({ where: { assignmentId: id }, create: { assignmentId: id, ...data }, update: data });
    return this.assignments.optionsOf(id);
  }

  // ───────────────────────── Giám sát ─────────────────────────

  /** Học sinh báo các lần rời màn hình. Gửi lại cùng mã thì cập nhật chứ không ghi trùng. */
  async focus(user: AuthUser, id: string, dto: FocusEventsDto) {
    await this.assignments.studentAccess(user, id);
    const opt = await this.assignments.optionsOf(id);
    if (!opt.monitorFocus || !dto.events.length) return { saved: 0 };
    const sub = await this.prisma.submission.findFirst({ where: { assignmentId: id, studentId: user.studentId! }, orderBy: { attemptNo: 'desc' }, include: { _count: { select: { focusEvents: true } } } });
    const now = Date.now();
    // Bài vừa nộp: nhận nốt lần rời cuối đang chờ gửi
    if (!sub || (sub.status !== 'IN_PROGRESS' && now - (sub.submittedAt?.getTime() ?? 0) > 60_000)) return { saved: 0 };
    const end = sub.status === 'IN_PROGRESS' ? now : sub.submittedAt!.getTime();
    let room = MAX_EVENTS - sub._count.focusEvents;
    let saved = 0;
    for (const e of dto.events) {
      const known = await this.prisma.submissionFocusEvent.findUnique({ where: { submissionId_clientKey: { submissionId: sub.id, clientKey: e.key } }, select: { id: true, seconds: true, leftAt: true } });
      // Đồng hồ máy học sinh có thể lệch: giới hạn trong khoảng làm bài
      const left = known?.leftAt.getTime() ?? Math.min(end, Math.max(sub.startedAt.getTime(), new Date(e.leftAt).getTime()));
      const seconds = Math.max(0, Math.min(e.seconds, Math.ceil((end - left) / 1000) + 5));
      if (known) {
        if (seconds > known.seconds) await this.prisma.submissionFocusEvent.update({ where: { id: known.id }, data: { seconds } });
      } else {
        if (room <= 0) continue;
        room--;
        await this.prisma.submissionFocusEvent.createMany({ data: [{ submissionId: sub.id, clientKey: e.key, kind: e.kind, leftAt: new Date(left), seconds }], skipDuplicates: true });
      }
      saved++;
    }
    return { saved };
  }

  /** Bảng theo dõi trực tiếp một lớp đang làm bài. */
  async monitor(user: AuthUser, id: string, classId: string) {
    const a = await this.assignments.getOwned(user, id);
    if (a.type === 'PAPER') throw new BadRequestException('Bài làm trên giấy không theo dõi trực tiếp được');
    const ac = await this.prisma.assignmentClass.findUnique({ where: { assignmentId_classId: { assignmentId: id, classId } }, include: { class: { select: { id: true, name: true } } } });
    if (!ac) throw new NotFoundException('Bài chưa giao cho lớp này');
    const [roster, subs, options] = await Promise.all([
      this.assignments.roster(classId),
      this.prisma.submission.findMany({ where: { assignmentClassId: ac.id }, orderBy: { attemptNo: 'desc' }, include: { focusEvents: { orderBy: { leftAt: 'asc' } } } }),
      this.assignments.optionsOf(id),
    ]);
    const total = this.assignments.questionsOf(a).length;
    const rows = roster
      .filter((s) => isTargeted(ac, s.studentId))
      .map((s) => {
        const sub = subs.find((x) => x.studentId === s.studentId);
        const answers = ((sub?.result ?? {}) as { answers?: Record<string, unknown> }).answers ?? {};
        const filled = Object.values(answers).filter((v) => (Array.isArray(v) ? v.some((x) => x !== null && x !== '') : v !== null && v !== undefined && String(v).trim() !== '')).length;
        const events = sub?.focusEvents ?? [];
        const away = events.filter((e) => e.kind !== 'PASTE');
        return {
          ...s,
          submissionId: sub?.id ?? null,
          state: !sub ? ('NONE' as const) : sub.status === 'IN_PROGRESS' ? ('DOING' as const) : ('DONE' as const),
          attemptNo: sub?.attemptNo ?? 0,
          startedAt: sub?.startedAt ?? null,
          savedAt: sub?.updatedAt ?? null,
          submittedAt: sub?.submittedAt ?? null,
          deadline: sub && sub.status === 'IN_PROGRESS' ? this.assignments.deadlineOf(sub, a, ac) : null,
          answered: Math.min(filled, total),
          leaves: away.length,
          awaySeconds: away.reduce((n, e) => n + e.seconds, 0),
          pastes: events.length - away.length,
          events: events.map((e) => ({ id: e.id, kind: e.kind as FocusKind, leftAt: e.leftAt, seconds: e.seconds })),
        };
      });
    return { assignment: { id: a.id, title: a.title, questions: total, timeLimitMinutes: a.timeLimitMinutes }, class: ac.class, options, rows, serverTime: new Date() };
  }

  // ───────────────────────── Hỏi đáp ─────────────────────────

  private person(p: { fullName: string; displayName: string | null } | null | undefined) {
    return p?.displayName || p?.fullName || '';
  }

  async studentThread(user: AuthUser, id: string) {
    await this.assignments.studentAccess(user, id);
    const opt = await this.assignments.optionsOf(id);
    const studentId = user.studentId!;
    // Đọc xong thì đánh dấu câu trả lời của thầy cô là đã xem
    await this.prisma.assignmentComment.updateMany({ where: { assignmentId: id, studentId, fromTeacher: true, readAt: null, deletedAt: null }, data: { readAt: new Date() } });
    const rows = await this.prisma.assignmentComment.findMany({
      where: { assignmentId: id, deletedAt: null, OR: [{ studentId }, { isPublic: true }] },
      orderBy: { createdAt: 'asc' },
      include: { author: { select: { profile: { select: { fullName: true, displayName: true } } } } },
    });
    const line = (r: (typeof rows)[number], mine: boolean) => ({
      id: r.id,
      fromTeacher: r.fromTeacher,
      // Câu hỏi được đưa ra cho cả lớp thì không lộ tên người hỏi
      author: r.fromTeacher ? this.person(r.author.profile) : mine ? 'Em' : 'Một bạn trong lớp',
      body: r.body,
      createdAt: r.createdAt,
      isPublic: r.isPublic,
      canDelete: mine && !r.fromTeacher && r.readAt === null,
    });
    const shared = new Map<string, ReturnType<typeof line>[]>();
    for (const r of rows) if (r.studentId !== studentId) shared.set(r.studentId, [...(shared.get(r.studentId) ?? []), line(r, false)]);
    return { allow: opt.allowComments, mine: rows.filter((r) => r.studentId === studentId).map((r) => line(r, true)), shared: [...shared.values()].filter((t) => t.some((x) => x.fromTeacher)) };
  }

  async ask(user: AuthUser, id: string, dto: AskDto) {
    const ac = await this.assignments.studentAccess(user, id);
    const opt = await this.assignments.optionsOf(id);
    if (!opt.allowComments) throw new ForbiddenException('Thầy cô đã tắt hỏi đáp ở bài này');
    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Em chưa viết câu hỏi');
    const recent = await this.prisma.assignmentComment.count({ where: { authorId: user.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= MAX_ASKS_PER_HOUR) throw new HttpException('Em gửi quá nhiều tin trong một giờ. Em đợi một lát nhé.', HttpStatus.TOO_MANY_REQUESTS);
    const c = await this.prisma.assignmentComment.create({ data: { assignmentId: id, studentId: user.studentId!, authorId: user.id, body } });
    const [teacher, me] = await Promise.all([
      this.prisma.teacher.findUnique({ where: { id: ac.assignment.teacherId }, select: { userId: true } }),
      this.prisma.profile.findUnique({ where: { userId: user.id }, select: { fullName: true, displayName: true } }),
    ]);
    if (teacher) {
      await this.notifications.notify({
        type: 'SYSTEM',
        title: `${this.person(me)} (${ac.class.name}) hỏi về “${ac.assignment.title}”`,
        body: body.slice(0, 300),
        link: `/teacher/questions?thread=${id}.${user.studentId}`,
        key: `ask:${c.id}`,
        senderId: user.id,
        userIds: [teacher.userId],
      });
    }
    return { id: c.id };
  }

  /** Học sinh rút lại câu hỏi khi thầy cô chưa đọc. */
  async withdraw(user: AuthUser, commentId: string) {
    const r = await this.prisma.assignmentComment.updateMany({ where: { id: commentId, authorId: user.id, fromTeacher: false, readAt: null, deletedAt: null }, data: { deletedAt: new Date() } });
    if (!r.count) throw new BadRequestException('Thầy cô đã đọc câu hỏi này nên không rút lại được');
    // Thông báo cũng chứa nội dung câu hỏi nên phải gỡ theo
    await this.prisma.notification.deleteMany({ where: { senderId: user.id, data: { path: ['key'], equals: `ask:${commentId}` } } });
  }

  /** Hộp hỏi đáp: mọi luồng của giáo viên, luồng đang chờ trả lời lên trước. */
  async inbox(user: AuthUser, assignmentId?: string) {
    if (!user.teacherId) return { threads: [], waiting: 0 };
    const rows = await this.prisma.assignmentComment.findMany({
      where: { deletedAt: null, assignment: { teacherId: user.teacherId, deletedAt: null }, ...(assignmentId ? { assignmentId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 3000,
      include: {
        assignment: { select: { id: true, title: true, classes: { select: { classId: true, class: { select: { name: true } } } } } },
        student: { select: { id: true, user: { select: { profile: { select: { fullName: true, displayName: true } } } }, memberships: { where: { status: 'ACTIVE' }, select: { classId: true } } } },
      },
    });
    const map = new Map<string, { assignmentId: string; title: string; studentId: string; student: string; className: string; count: number; last: { body: string; fromTeacher: boolean; createdAt: Date }; waiting: boolean; unread: number; isPublic: boolean }>();
    for (const r of rows) {
      const key = `${r.assignmentId}.${r.studentId}`;
      let t = map.get(key);
      if (!t) {
        const mine = new Set(r.student.memberships.map((m) => m.classId));
        t = {
          assignmentId: r.assignmentId,
          title: r.assignment.title,
          studentId: r.studentId,
          student: this.person(r.student.user.profile),
          className: r.assignment.classes.find((c) => mine.has(c.classId))?.class.name ?? '',
          count: 0,
          last: { body: r.body, fromTeacher: r.fromTeacher, createdAt: r.createdAt },
          waiting: !r.fromTeacher,
          unread: 0,
          isPublic: false,
        };
        map.set(key, t);
      }
      t.count++;
      if (!r.fromTeacher && !r.readAt) t.unread++;
      if (r.isPublic) t.isPublic = true;
    }
    const threads = [...map.values()].sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.last.createdAt.getTime() - a.last.createdAt.getTime());
    return { threads, waiting: threads.filter((t) => t.waiting).length };
  }

  async thread(user: AuthUser, id: string, studentId: string) {
    const a = await this.assignments.getOwned(user, id);
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, OR: [{ assignmentThreads: { some: { assignmentId: id } } }, { memberships: { some: { class: { assignments: { some: { assignmentId: id } } } } } }] },
      select: { id: true, user: { select: { profile: { select: { fullName: true, displayName: true } } } } },
    });
    if (!student) throw new NotFoundException('Không tìm thấy học sinh');
    await this.prisma.assignmentComment.updateMany({ where: { assignmentId: id, studentId, fromTeacher: false, readAt: null, deletedAt: null }, data: { readAt: new Date() } });
    const rows = await this.prisma.assignmentComment.findMany({ where: { assignmentId: id, studentId, deletedAt: null }, orderBy: { createdAt: 'asc' } });
    return {
      assignment: { id: a.id, title: a.title, online: a.type !== 'PAPER' },
      student: { id: student.id, fullName: this.person(student.user.profile) },
      messages: rows.map((r) => ({ id: r.id, fromTeacher: r.fromTeacher, body: r.body, isPublic: r.isPublic, createdAt: r.createdAt, readAt: r.readAt })),
    };
  }

  async reply(user: AuthUser, id: string, dto: ReplyDto) {
    const a = await this.assignments.getOwned(user, id);
    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Chưa có nội dung trả lời');
    const t = await this.thread(user, id, dto.studentId);
    const asked = [...t.messages].reverse().find((m) => !m.fromTeacher);
    await this.prisma.assignmentComment.create({ data: { assignmentId: id, studentId: dto.studentId, authorId: user.id, fromTeacher: true, body, isPublic: !!dto.isPublic } });
    if (dto.isPublic && asked) await this.prisma.assignmentComment.update({ where: { id: asked.id }, data: { isPublic: true } });
    const st = await this.prisma.student.findUnique({ where: { id: dto.studentId }, select: { userId: true } });
    await this.notifications.notify({
      type: 'SYSTEM',
      title: `Thầy cô trả lời em ở bài “${a.title}”`,
      body: body.slice(0, 300),
      link: `/student/assignments/${id}#hoi-dap`,
      senderId: user.id,
      userIds: st ? [st.userId] : [],
    });
    return this.thread(user, id, dto.studentId);
  }

  private async ownComment(user: AuthUser, commentId: string) {
    const c = await this.prisma.assignmentComment.findFirst({ where: { id: commentId, deletedAt: null, assignment: { teacherId: user.teacherId ?? '', deletedAt: null } } });
    if (!c || !user.teacherId) throw new NotFoundException('Không tìm thấy tin nhắn');
    return c;
  }

  async setPublic(user: AuthUser, commentId: string, isPublic: boolean) {
    const c = await this.ownComment(user, commentId);
    await this.prisma.assignmentComment.update({ where: { id: c.id }, data: { isPublic } });
    return this.thread(user, c.assignmentId, c.studentId);
  }

  async remove(user: AuthUser, commentId: string) {
    const c = await this.ownComment(user, commentId);
    await this.prisma.assignmentComment.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
    return this.thread(user, c.assignmentId, c.studentId);
  }
}

@ApiTags('Assignments')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller()
export class AssignmentExtrasController {
  constructor(private readonly svc: AssignmentExtrasService) {}

  @Get('assignments/:id/options')
  options(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.options(user, id);
  }

  @Put('assignments/:id/options')
  @ApiOperation({ summary: 'Bật / tắt giám sát và hỏi đáp' })
  saveOptions(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OptionsDto) {
    return this.svc.saveOptions(user, id, dto);
  }

  @Get('assignments/:id/classes/:classId/monitor')
  @ApiOperation({ summary: 'Theo dõi trực tiếp lớp đang làm bài' })
  monitor(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.svc.monitor(user, id, classId);
  }

  @Get('assignment-questions')
  @ApiOperation({ summary: 'Hộp hỏi đáp của giáo viên' })
  inbox(@CurrentUser() user: AuthUser) {
    return this.svc.inbox(user);
  }

  @Get('assignment-questions/:id/:studentId')
  thread(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.svc.thread(user, id, studentId);
  }

  @Post('assignment-questions/:id')
  reply(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplyDto) {
    return this.svc.reply(user, id, dto);
  }

  @Patch('assignment-questions/messages/:commentId')
  setPublic(@CurrentUser() user: AuthUser, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: PublicDto) {
    return this.svc.setPublic(user, commentId, dto.isPublic);
  }

  @Delete('assignment-questions/messages/:commentId')
  remove(@CurrentUser() user: AuthUser, @Param('commentId', ParseUUIDPipe) commentId: string) {
    return this.svc.remove(user, commentId);
  }
}

@ApiTags('Assignments')
@ApiBearerAuth()
@Roles('STUDENT')
@Controller('student/assignments')
export class StudentAssignmentExtrasController {
  constructor(private readonly svc: AssignmentExtrasService) {}

  @Post(':id/focus')
  @HttpCode(200)
  @ApiOperation({ summary: 'Báo các lần rời màn hình làm bài' })
  focus(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FocusEventsDto) {
    return this.svc.focus(user, id, dto);
  }

  @Get(':id/comments')
  thread(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.studentThread(user, id);
  }

  @Post(':id/comments')
  async ask(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AskDto) {
    return this.svc.ask(user, id, dto);
  }

  @Delete('comments/:commentId')
  @HttpCode(204)
  withdraw(@CurrentUser() user: AuthUser, @Param('commentId', ParseUUIDPipe) commentId: string) {
    return this.svc.withdraw(user, commentId);
  }
}
