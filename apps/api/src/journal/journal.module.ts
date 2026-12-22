import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';
import ExcelJS from 'exceljs';
import { xlsxFile } from '../assignments/assignments.controller';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { vnDate } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { draftJournal, lessonAt } from './lesson-draft';

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;
const RATINGS = ['A', 'B', 'C', 'D'] as const;
const toDate = (s: string) => {
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new BadRequestException('Ngày không hợp lệ');
  return d;
};
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const text = (v: string | null | undefined) => v?.trim() || null;

export class JournalQueryDto {
  @Matches(YMD)
  from: string;

  @Matches(YMD)
  to: string;

  @IsOptional()
  @IsUUID()
  classId?: string;
}

export class StudentNoteDto {
  @IsUUID()
  studentId: string;

  @IsString()
  @MaxLength(500)
  note: string;
}

export class SaveJournalDto {
  @IsString()
  @MaxLength(4000)
  contentTaught: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observations?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  issues?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  nextSteps?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  homework?: string | null;

  @IsOptional()
  @IsIn(RATINGS)
  rating?: (typeof RATINGS)[number] | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => StudentNoteDto)
  studentNotes?: StudentNoteDto[];
}

type Note = { studentId: string; note: string };
const notesOf = (v: unknown) => (Array.isArray(v) ? (v as Note[]) : []);

/** Nhật ký tiết dạy: gắn 1–1 với tiết trong thời khóa biểu. */
@Injectable()
export class JournalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private teacherId(user: AuthUser): string {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới có nhật ký tiết dạy');
    return user.teacherId;
  }

  private async entry(user: AuthUser, id: string) {
    const e = await this.prisma.timetableEntry.findFirst({
      where: { id, teacherId: this.teacherId(user) },
      include: {
        class: { select: { id: true, name: true, gradeLevel: true } },
        curriculumLesson: { select: { id: true, title: true, objectives: true } },
        lessonPlan: { select: { id: true, title: true, deletedAt: true } },
        journal: true,
        attendanceSession: { select: { id: true, records: { select: { status: true, studentId: true } } } },
      },
    });
    if (!e) throw new NotFoundException('Không tìm thấy tiết dạy');
    return e;
  }

  private async names(ids: string[]) {
    const rows = await this.prisma.student.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } },
    });
    return new Map(rows.map((r) => [r.id, r.user.profile?.fullName ?? r.studentCode]));
  }

  /** Các tiết trong khoảng (bỏ tiết nghỉ / đã đổi) kèm nhật ký; chỉ tính "còn thiếu" với tiết đã qua. */
  async list(user: AuthUser, q: JournalQueryDto) {
    const from = toDate(q.from);
    const to = toDate(q.to);
    if (to < from) throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    if (to.getTime() - from.getTime() > 400 * DAY) throw new BadRequestException('Chỉ xem được tối đa 400 ngày một lần');
    const rows = await this.prisma.timetableEntry.findMany({
      where: { teacherId: this.teacherId(user), date: { gte: from, lte: to }, classId: q.classId, status: { notIn: ['CANCELLED', 'RESCHEDULED'] } },
      orderBy: [{ date: 'desc' }, { period: 'desc' }],
      include: {
        class: { select: { id: true, name: true } },
        curriculumLesson: { select: { title: true } },
        lessonPlan: { select: { title: true, deletedAt: true } },
        journal: true,
        attendanceSession: { select: { records: { select: { status: true } } } },
      },
    });
    const names = await this.names(rows.flatMap((r) => notesOf(r.journal?.studentNotes).map((n) => n.studentId)));
    // Giờ Việt Nam: tiết hôm nay chỉ tính đã dạy khi qua giờ vào lớp
    const now = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16);
    const lessons = rows.map((r) => {
      const j = r.journal;
      const recs = r.attendanceSession?.records ?? [];
      return {
        id: r.id,
        date: ymd(r.date),
        period: r.period,
        startTime: r.startTime,
        endTime: r.endTime,
        subject: r.subject,
        room: r.room,
        status: r.status,
        class: r.class,
        topic: r.curriculumLesson?.title ?? (r.lessonPlan && !r.lessonPlan.deletedAt ? r.lessonPlan.title : null),
        past: `${ymd(r.date)}T${r.startTime}` <= now,
        attendance: recs.length ? { total: recs.length, present: recs.filter((x) => x.status === 'PRESENT' || x.status === 'LATE').length } : null,
        journal: j
          ? {
              contentTaught: j.contentTaught,
              observations: j.observations,
              issues: j.issues,
              nextSteps: j.nextSteps,
              homework: j.homework,
              rating: j.rating,
              studentNotes: notesOf(j.studentNotes).map((n) => ({ ...n, fullName: names.get(n.studentId) ?? 'Học sinh đã xóa' })),
              updatedAt: j.updatedAt,
            }
          : null,
      };
    });
    const past = lessons.filter((l) => l.past);
    const written = lessons.filter((l) => l.journal);
    const byRating: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const l of written) if (l.journal!.rating) byRating[l.journal!.rating]++;
    return { lessons, stats: { past: past.length, written: written.length, missing: past.filter((l) => !l.journal).length, byRating } };
  }

  /** Mọi thứ cần để ghi một tiết: gợi ý nội dung, dặn dò của tiết trước, sĩ số. */
  async detail(user: AuthUser, id: string) {
    const e = await this.entry(user, id);
    const [prev, members] = await Promise.all([
      this.prisma.teachingJournal.findFirst({
        where: {
          teacherId: e.teacherId,
          timetableEntry: { classId: e.classId, subject: e.subject, OR: [{ date: { lt: e.date } }, { date: e.date, period: { lt: e.period } }] },
        },
        orderBy: [{ timetableEntry: { date: 'desc' } }, { timetableEntry: { period: 'desc' } }],
        include: { timetableEntry: { select: { date: true, period: true } } },
      }),
      this.prisma.classMember.findMany({
        where: { classId: e.classId, status: 'ACTIVE', student: { deletedAt: null } },
        orderBy: { studentNumber: 'asc' },
        select: { studentNumber: true, student: { select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } },
      }),
    ]);
    const roster = members.map((m) => ({ id: m.student.id, number: m.studentNumber, fullName: m.student.user.profile?.fullName ?? m.student.studentCode }));
    const recs = e.attendanceSession?.records ?? [];
    const nameOf = new Map(roster.map((r) => [r.id, r.fullName]));
    const j = e.journal;
    const extra = [...notesOf(j?.studentNotes), ...notesOf(prev?.studentNotes)].filter((n) => !nameOf.has(n.studentId));
    const old = extra.length ? await this.names(extra.map((n) => n.studentId)) : new Map<string, string>();
    return {
      id: e.id,
      date: ymd(e.date),
      period: e.period,
      startTime: e.startTime,
      endTime: e.endTime,
      subject: e.subject,
      status: e.status,
      class: e.class,
      future: ymd(e.date) > vnDate(),
      room: e.room,
      note: e.note,
      topic: e.curriculumLesson?.title ?? null,
      curriculumLesson: e.curriculumLesson,
      lessonPlan: e.lessonPlan && !e.lessonPlan.deletedAt ? { id: e.lessonPlan.id, title: e.lessonPlan.title } : null,
      suggestion: e.curriculumLesson?.title ?? (e.lessonPlan && !e.lessonPlan.deletedAt ? e.lessonPlan.title : ''),
      previous: prev
        ? {
            date: ymd(prev.timetableEntry.date),
            period: prev.timetableEntry.period,
            contentTaught: prev.contentTaught,
            homework: prev.homework,
            nextSteps: prev.nextSteps,
            // Em đã chuyển lớp thì không nhắc lại
            studentNotes: notesOf(prev.studentNotes)
              .filter((n) => nameOf.has(n.studentId))
              .map((n) => ({ ...n, fullName: nameOf.get(n.studentId)! })),
          }
        : null,
      attendance: recs.length
        ? {
            total: recs.length,
            present: recs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length,
            late: recs.filter((r) => r.status === 'LATE').map((r) => nameOf.get(r.studentId)).filter(Boolean),
            absent: recs.filter((r) => r.status === 'EXCUSED_ABSENT' || r.status === 'UNEXCUSED_ABSENT').map((r) => nameOf.get(r.studentId)).filter(Boolean),
          }
        : null,
      roster,
      journal: j
        ? {
            contentTaught: j.contentTaught,
            observations: j.observations,
            issues: j.issues,
            nextSteps: j.nextSteps,
            homework: j.homework,
            rating: j.rating,
            studentNotes: notesOf(j.studentNotes).map((n) => ({ ...n, fullName: nameOf.get(n.studentId) ?? old.get(n.studentId) ?? 'Học sinh đã xóa' })),
            updatedAt: j.updatedAt,
          }
        : null,
    };
  }

  /** Dữ liệu cho màn hình "Vào tiết": các tiết trong ngày, bài lớp cần nộp, bài cũ vừa hỏi và nháp nhật ký. */
  async board(user: AuthUser, id: string) {
    const e = await this.entry(user, id);
    const date = ymd(e.date);
    const at = (hhmm: string) => new Date(`${date}T${hhmm}:00+07:00`);
    const dayStart = at('00:00');
    const dayEnd = new Date(dayStart.getTime() + DAY);
    const online = { teacherId: e.teacherId, deletedAt: null, status: { not: 'DRAFT' as const }, type: { not: 'PAPER' as const } };
    const work = { select: { id: true, title: true, practiceId: true, gameTemplate: true } };
    const [day, members, records, oral, due, given] = await Promise.all([
      this.prisma.timetableEntry.findMany({
        where: { teacherId: e.teacherId, date: e.date, status: { notIn: ['CANCELLED', 'RESCHEDULED'] } },
        orderBy: { period: 'asc' },
        select: { id: true, period: true, startTime: true, endTime: true, classId: true, class: { select: { name: true } }, journal: { select: { id: true } } },
      }),
      this.prisma.classMember.findMany({
        where: { classId: e.classId, status: 'ACTIVE', student: { deletedAt: null } },
        orderBy: { studentNumber: 'asc' },
        select: { student: { select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } },
      }),
      this.prisma.conductRecord.findMany({ where: { classId: e.classId, teacherId: e.teacherId, date: e.date }, orderBy: { createdAt: 'asc' }, select: { studentId: true, points: true, reason: true, createdAt: true } }),
      this.prisma.grade.findMany({
        where: {
          score: { not: null },
          gradedAt: { gte: dayStart, lt: dayEnd },
          submission: { assignment: { teacherId: e.teacherId, type: 'PAPER', deletedAt: null, paperLayout: { path: ['oralCheck'], equals: e.classId } } },
        },
        orderBy: { gradedAt: 'asc' },
        select: { score: true, gradedAt: true, submission: { select: { studentId: true } } },
      }),
      // Bài giao từ những ngày trước, hạn quanh ngày dạy; bài giao trong chính ngày này là bài về nhà mới
      this.prisma.assignmentClass.findMany({
        where: {
          classId: e.classId,
          createdAt: { lt: dayStart },
          assignment: online,
          OR: [{ dueAt: { gte: new Date(dayStart.getTime() - 7 * DAY), lt: new Date(dayEnd.getTime() + 2 * DAY) } }, { dueAt: null, createdAt: { gte: new Date(dayStart.getTime() - 7 * DAY) }, assignment: { gameTemplate: null } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { dueAt: true, studentIds: true, assignment: work, submissions: { where: { submittedAt: { not: null } }, select: { studentId: true } } },
      }),
      this.prisma.assignmentClass.findMany({
        where: { classId: e.classId, createdAt: { gte: dayStart, lt: dayEnd }, assignment: online },
        orderBy: { createdAt: 'asc' },
        select: { dueAt: true, createdAt: true, assignment: work },
      }),
    ]);
    const nameOf = new Map(members.map((m) => [m.student.id, m.student.user.profile?.fullName ?? m.student.studentCode]));
    const known = <T extends { studentId: string }>(list: T[]) => list.filter((x) => nameOf.has(x.studentId)).map((x) => ({ ...x, fullName: nameOf.get(x.studentId)! }));
    const mine = day.filter((l) => l.classId === e.classId).map((l) => ({ id: l.id, start: at(l.startTime) }));
    const here = (when: Date) => lessonAt(mine, when) === id;
    const asked = known(oral.filter((g) => here(g.gradedAt)).map((g) => ({ studentId: g.submission.studentId, score: Number(g.score) })));
    return {
      day: day.map((l) => ({ id: l.id, period: l.period, startTime: l.startTime, endTime: l.endTime, className: l.class.name, written: !!l.journal })),
      oral: asked,
      work: due.map((x) => {
        const did = new Set(x.submissions.map((s) => s.studentId));
        const target = [...nameOf.keys()].filter((s) => !x.studentIds.length || x.studentIds.includes(s));
        return {
          id: x.assignment.id,
          title: x.assignment.title,
          practiceId: x.assignment.practiceId,
          game: !!x.assignment.gameTemplate,
          dueAt: x.dueAt,
          total: target.length,
          missing: target.filter((s) => !did.has(s)).map((s) => ({ studentId: s, fullName: nameOf.get(s)! })),
        };
      }),
      draft: draftJournal({
        attendance: known(e.attendanceSession?.records ?? []),
        conduct: known(records.filter((r) => here(r.createdAt))),
        oral: asked,
        // Trò chơi mở để thi đấu tại lớp không có hạn: không phải bài về nhà
        given: given.filter((g) => here(g.createdAt) && (g.dueAt || !g.assignment.gameTemplate)).map((g) => ({ title: g.assignment.title, dueAt: g.dueAt })),
      }),
    };
  }

  async save(user: AuthUser, id: string, dto: SaveJournalDto, m: RequestMeta) {
    const e = await this.entry(user, id);
    if (e.status === 'CANCELLED' || e.status === 'RESCHEDULED') throw new BadRequestException('Tiết này đã nghỉ hoặc đã đổi sang tiết khác');
    if (ymd(e.date) > vnDate()) throw new BadRequestException('Tiết này chưa diễn ra');
    const contentTaught = dto.contentTaught.trim();
    if (!contentTaught) throw new BadRequestException('Hãy ghi nội dung đã dạy');
    const notes = new Map<string, string>();
    for (const n of dto.studentNotes ?? []) if (n.note.trim()) notes.set(n.studentId, n.note.trim());
    if (notes.size) {
      // Em đã chuyển lớp nhưng có ghi chú cũ vẫn được giữ
      const kept = new Set(notesOf(e.journal?.studentNotes).map((n) => n.studentId));
      const members = await this.prisma.classMember.findMany({ where: { classId: e.classId, studentId: { in: [...notes.keys()] }, status: 'ACTIVE' }, select: { studentId: true } });
      const inClass = new Set(members.map((x) => x.studentId));
      if ([...notes.keys()].some((s) => !inClass.has(s) && !kept.has(s))) throw new BadRequestException('Có học sinh không thuộc lớp này');
    }
    const data = {
      contentTaught,
      observations: text(dto.observations),
      issues: text(dto.issues),
      nextSteps: text(dto.nextSteps),
      homework: text(dto.homework),
      rating: dto.rating ?? null,
      studentNotes: [...notes].map(([studentId, note]) => ({ studentId, note })) as Prisma.InputJsonValue,
    };
    await this.prisma.$transaction([
      this.prisma.teachingJournal.upsert({ where: { timetableEntryId: id }, create: { timetableEntryId: id, teacherId: e.teacherId, ...data }, update: data }),
      // Có nhật ký nghĩa là tiết đã dạy (tiết dạy bù giữ nguyên nhãn "dạy bù")
      this.prisma.timetableEntry.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'TAUGHT' } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'journal.save', entityType: 'timetable_entry', entityId: id, ip: m.ip });
    return this.detail(user, id);
  }

  async remove(user: AuthUser, id: string, m: RequestMeta) {
    const e = await this.entry(user, id);
    if (!e.journal) throw new NotFoundException('Tiết này chưa có nhật ký');
    await this.prisma.teachingJournal.delete({ where: { timetableEntryId: id } });
    await this.audit.log({ actorId: user.id, action: 'journal.delete', entityType: 'timetable_entry', entityId: id, ip: m.ip });
  }

  /** Các lần giáo viên ghi chú về một học sinh. */
  async aboutStudent(user: AuthUser, studentId: string) {
    await this.access.assertCanManageStudent(user, studentId);
    if (!user.teacherId) return [];
    const rows = await this.prisma.teachingJournal.findMany({
      where: { teacherId: user.teacherId, studentNotes: { array_contains: [{ studentId }] } },
      orderBy: { timetableEntry: { date: 'desc' } },
      take: 50,
      include: { timetableEntry: { select: { date: true, period: true, subject: true, class: { select: { name: true } } } } },
    });
    return rows.map((r) => ({
      entryId: r.timetableEntryId,
      date: ymd(r.timetableEntry.date),
      period: r.timetableEntry.period,
      subject: r.timetableEntry.subject,
      className: r.timetableEntry.class.name,
      note: notesOf(r.studentNotes).find((n) => n.studentId === studentId)?.note ?? '',
    }));
  }

  async exportXlsx(user: AuthUser, q: JournalQueryDto) {
    const { lessons } = await this.list(user, q);
    const rows = lessons.filter((l) => l.journal).reverse();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TeacherOS';
    const ws = wb.addWorksheet('Nhật ký tiết dạy', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }, views: [{ state: 'frozen', ySplit: 3 }] });
    ws.mergeCells('A1:L1');
    ws.getCell('A1').value = 'NHẬT KÝ TIẾT DẠY';
    ws.getCell('A1').font = { bold: true, size: 14 };
    const dmy = (s: string) => s.split('-').reverse().join('/');
    ws.addRow([`Từ ${dmy(q.from)} đến ${dmy(q.to)} · ${rows.length} tiết`]);
    const head = ws.addRow(['Ngày', 'Tiết', 'Lớp', 'Môn', 'Sĩ số', 'Nội dung đã dạy', 'Nhận xét', 'Vấn đề', 'Bài về nhà', 'Tiết sau', 'Học sinh lưu ý', 'Xếp loại']);
    head.font = { bold: true };
    head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE6D6' } }));
    for (const l of rows) {
      const j = l.journal!;
      const r = ws.addRow([
        dmy(l.date),
        l.period,
        l.class.name,
        l.subject,
        l.attendance ? `${l.attendance.present}/${l.attendance.total}` : '',
        j.contentTaught,
        j.observations ?? '',
        j.issues ?? '',
        j.homework ?? '',
        j.nextSteps ?? '',
        j.studentNotes.map((n) => `${n.fullName}: ${n.note}`).join('\n'),
        j.rating ?? '',
      ]);
      r.alignment = { wrapText: true, vertical: 'top' };
    }
    [12, 6, 12, 12, 8, 36, 30, 26, 24, 24, 30, 9].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `Nhat_ky_tiet_day_${q.from}_${q.to}.xlsx` };
  }
}

@ApiTags('Teaching journal')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('journal')
export class JournalController {
  constructor(private readonly journal: JournalService) {}

  @Get()
  @ApiOperation({ summary: 'Các tiết trong khoảng ngày kèm nhật ký' })
  list(@CurrentUser() user: AuthUser, @Query() q: JournalQueryDto) {
    return this.journal.list(user, q);
  }

  @Get('export')
  @ApiOperation({ summary: 'Xuất nhật ký ra Excel' })
  async export(@CurrentUser() user: AuthUser, @Query() q: JournalQueryDto) {
    const f = await this.journal.exportXlsx(user, q);
    return xlsxFile(f.buffer, f.filename);
  }

  @Get('students/:studentId')
  @ApiOperation({ summary: 'Ghi chú của giáo viên về một học sinh' })
  about(@CurrentUser() user: AuthUser, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.journal.aboutStudent(user, studentId);
  }

  @Get('entries/:id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.journal.detail(user, id);
  }

  @Get('entries/:id/board')
  @ApiOperation({ summary: 'Màn hình Vào tiết: bài cần nộp, bài cũ vừa hỏi, nháp nhật ký' })
  board(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.journal.board(user, id);
  }

  @Put('entries/:id')
  save(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveJournalDto, @ReqMeta() m: RequestMeta) {
    return this.journal.save(user, id, dto, m);
  }

  @Delete('entries/:id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() m: RequestMeta) {
    return this.journal.remove(user, id, m);
  }
}

@Module({ controllers: [JournalController], providers: [JournalService] })
export class JournalModule {}
