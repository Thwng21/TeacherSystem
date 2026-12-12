import { Body, Controller, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AssignmentsService } from '../assignments/assignments.service';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Kiểm tra bài cũ (kiểm tra miệng đầu giờ).
 * Điểm được lưu vào một bài "Kiểm tra miệng" loại TX trên giấy, tự tạo cho mỗi lớp + học kỳ
 * (đánh dấu bằng paperLayout.oralCheck = classId) → tự vào sổ điểm và "Điểm của em".
 */
export class OralScoreDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiPropertyOptional({ description: 'null = xóa điểm' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  score?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;

  @ApiPropertyOptional({ description: 'Trả điểm ngay cho học sinh xem' })
  @IsOptional()
  @IsBoolean()
  publish?: boolean;
}

export class OralQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
}

@Injectable()
export class OralCheckService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly assignments: AssignmentsService,
  ) {}

  /** Lớp + học kỳ: học kỳ gắn với lớp, nếu chưa gắn thì học kỳ đang diễn ra của năm học. */
  private async classWithTerm(classId: string) {
    const cls = await this.prisma.class.findUnique({ where: { id: classId }, include: { term: true, academicYear: { include: { terms: true } } } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp');
    const now = new Date();
    const term = cls.term ?? cls.academicYear.terms.find((t) => t.startDate <= now && now <= t.endDate) ?? null;
    return { cls, term };
  }

  private async findAssignment(user: AuthUser, classId: string, termId: string | null) {
    return this.prisma.assignment.findFirst({
      where: {
        teacherId: user.teacherId ?? undefined,
        type: 'PAPER',
        deletedAt: null,
        AND: [{ paperLayout: { path: ['oralCheck'], equals: classId } }, { paperLayout: { path: ['termId'], equals: termId ?? '' } }],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(user: AuthUser, classId: string, date?: string) {
    await this.access.assertCanManageClass(user, classId);
    const { cls, term } = await this.classWithTerm(classId);
    const roster = await this.assignments.roster(classId);
    const day = date ? new Date(`${date}T00:00:00Z`) : new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
    const absent = await this.prisma.attendanceRecord.findMany({
      where: { session: { classId, date: day }, status: { in: ['EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'] } },
      select: { studentId: true },
    });
    const absentSet = new Set(absent.map((r) => r.studentId));
    const a = await this.findAssignment(user, classId, term?.id ?? null);
    const subs = a
      ? await this.prisma.submission.findMany({ where: { assignmentId: a.id, assignmentClass: { classId } }, include: { grade: true } })
      : [];
    const byStudent = new Map(subs.map((s) => [s.studentId, s]));
    return {
      class: { id: cls.id, name: cls.name, gradeLevel: cls.gradeLevel },
      termName: term?.name ?? null,
      assignmentId: a?.id ?? null,
      attendanceTaken: absent.length > 0 || (await this.prisma.attendanceSession.count({ where: { classId, date: day } })) > 0,
      students: roster.map((r) => {
        const s = byStudent.get(r.studentId);
        return {
          ...r,
          absentToday: absentSet.has(r.studentId),
          score: s?.grade?.score != null ? Number(s.grade.score) : null,
          comment: s?.grade?.comment ?? null,
          published: s?.grade?.status === 'PUBLISHED',
          gradedAt: s?.grade?.gradedAt ?? null,
        };
      }),
    };
  }

  async score(user: AuthUser, classId: string, dto: OralScoreDto, m: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới chấm điểm');
    await this.access.assertCanManageClass(user, classId);
    const { cls, term } = await this.classWithTerm(classId);
    let a = await this.findAssignment(user, classId, term?.id ?? null);
    if (!a) {
      a = await this.prisma.assignment.create({
        data: {
          teacherId: user.teacherId,
          title: `Kiểm tra miệng – ${cls.name}${term ? ` – ${term.name}` : ''}`.slice(0, 200),
          description: 'Điểm kiểm tra bài cũ đầu giờ, tự ghi từ chức năng “Kiểm tra bài cũ”.',
          type: 'PAPER',
          status: 'PUBLISHED',
          publishedAt: new Date(),
          assessmentKind: 'TX',
          totalPoints: 10,
          maxAttempts: 1,
          resultVisibility: 'HIDDEN',
          questionData: [] as Prisma.InputJsonValue,
          paperLayout: { oralCheck: classId, termId: term?.id ?? '' },
        },
      });
      await this.prisma.assignmentClass.create({ data: { assignmentId: a.id, classId, allowLate: true } });
    }
    await this.assignments.saveScores(user, a.id, classId, { rows: [{ studentId: dto.studentId, score: dto.score ?? null, comment: dto.comment }] }, m);
    if (dto.publish && dto.score != null) {
      await this.prisma.grade.updateMany({
        where: { submission: { assignmentId: a.id, studentId: dto.studentId }, score: { not: null } },
        data: { status: 'PUBLISHED', publishedAt: new Date() },
      });
      await this.prisma.submission.updateMany({ where: { assignmentId: a.id, studentId: dto.studentId, status: 'GRADED' }, data: { status: 'RETURNED' } });
    }
    return { assignmentId: a.id };
  }
}

@ApiTags('Oral check')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('oral-check')
export class OralCheckController {
  constructor(private readonly svc: OralCheckService) {}

  @Get(':classId')
  get(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Query() q: OralQueryDto) {
    return this.svc.get(user, classId, q.date);
  }

  @Post(':classId/score')
  score(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: OralScoreDto, @ReqMeta() meta: RequestMeta) {
    return this.svc.score(user, classId, dto, meta);
  }
}

@Module({
  imports: [AssignmentsModule],
  controllers: [OralCheckController],
  providers: [OralCheckService],
})
export class OralCheckModule {}
