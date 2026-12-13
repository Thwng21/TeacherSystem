import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  getPracticeKit,
  gradeRubric,
  kitToPractice,
  matchLessonSlug,
  practiceKitsOfGrade,
  parseScratchProjectId,
  PRACTICE_FILE_EXTENSIONS,
  PRACTICE_MAX_FILE_MB,
  rubricTotal,
  validatePractice,
  type PracticeStep,
  type RubricCriterion,
} from '@teacheros/shared';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { StorageService } from '../files/storage.service';
import { todayInTimezone } from '../common/utils/text';
import { PrismaService } from '../prisma/prisma.service';
import { AssignPracticeDto, CreatePracticeDto, RubricGradeDto, SubmitPracticeDto, UpdatePracticeDto } from './dto/practice.dto';

/** Bài nộp thực hành lưu trong submissions.result */
interface PracticeResult {
  projectUrl?: string | null;
  projectId?: string | null;
  note?: string | null;
  fileId?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  checked?: number[];
  rubricScores?: (number | null)[];
  resubmits?: number;
}

const num = (d: Prisma.Decimal | null | undefined): number | null => (d === null || d === undefined ? null : Number(d));

/**
 * Phòng thực hành: bài theo bước + rubric (PracticeExercise).
 * Giao cho lớp qua một Assignment(type=SCRATCH, practiceId) — mỗi bài thực hành có đúng một Assignment.
 * Mỗi học sinh có một bài nộp (attemptNo = 1), được nộp lại cho tới khi thầy trả bài.
 */
@Injectable()
export class PracticeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly assignments: AssignmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async getOwned(user: AuthUser, id: string) {
    const p = await this.prisma.practiceExercise.findFirst({ where: { id, deletedAt: null } });
    if (!p || (p.ownerTeacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy bài thực hành');
    return p;
  }

  private linkedAssignment(practiceId: string) {
    return this.prisma.assignment.findFirst({ where: { practiceId, type: 'SCRATCH', deletedAt: null } });
  }

  private normalize(dto: CreatePracticeDto | UpdatePracticeDto) {
    const steps = dto.steps?.map((s) => {
      const x = s as Partial<PracticeStep>;
      return { title: String(x?.title ?? '').trim(), instruction: String(x?.instruction ?? '').trim() };
    });
    const rubric = dto.rubric?.map((r) => {
      const x = r as Partial<RubricCriterion>;
      return { criterion: String(x?.criterion ?? '').trim(), points: Number(x?.points), description: x?.description ? String(x.description).trim() : undefined };
    });
    return { steps, rubric };
  }

  private shape(p: Prisma.PracticeExerciseGetPayload<object>) {
    const rubric = (p.rubric as unknown as RubricCriterion[]) ?? [];
    return {
      id: p.id,
      title: p.title,
      platform: p.platform,
      level: p.level,
      objectives: p.objectives,
      steps: (p.steps as unknown as PracticeStep[]) ?? [],
      rubric,
      rubricTotal: rubricTotal(rubric),
      starterUrl: p.starterUrl,
      kitKey: p.kitKey,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }

  // ───────────────────────── Giáo viên ─────────────────────────

  async list(user: AuthUser) {
    if (!user.teacherId) return [];
    const items = await this.prisma.practiceExercise.findMany({
      where: { ownerTeacherId: user.teacherId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      include: {
        assignments: {
          where: { deletedAt: null, type: 'SCRATCH' },
          include: { classes: { include: { class: { select: { id: true, name: true } } } }, _count: { select: { submissions: { where: { status: { not: 'IN_PROGRESS' } } } } } },
        },
      },
    });
    const ids = items.flatMap((p) => p.assignments.map((a) => a.id));
    const ungraded = await this.prisma.submission.groupBy({ by: ['assignmentId'], where: { assignmentId: { in: ids }, status: 'SUBMITTED' }, _count: true });
    const pending = new Map(ungraded.map((g) => [g.assignmentId, g._count]));
    return items.map((p) => {
      const a = p.assignments[0];
      return {
        ...this.shape(p),
        classes: a ? a.classes.map((c) => ({ id: c.class.id, name: c.class.name, dueAt: c.dueAt })) : [],
        submitted: a?._count.submissions ?? 0,
        toGrade: a ? (pending.get(a.id) ?? 0) : 0,
      };
    });
  }

  async get(user: AuthUser, id: string) {
    const p = await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    const classes = a
      ? await this.prisma.assignmentClass.findMany({ where: { assignmentId: a.id }, include: { class: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } })
      : [];
    return {
      ...this.shape(p),
      assignmentId: a?.id ?? null,
      classes: classes.map((c) => ({ id: c.class.id, name: c.class.name, dueAt: c.dueAt, allowLate: c.allowLate })),
    };
  }

  async create(user: AuthUser, dto: CreatePracticeDto, meta: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được bài thực hành');
    const { steps, rubric } = this.normalize(dto);
    const errors = validatePractice({ title: dto.title, steps, rubric, starterUrl: dto.starterUrl });
    if (errors.length) throw new BadRequestException(errors);
    const p = await this.prisma.practiceExercise.create({
      data: {
        ownerTeacherId: user.teacherId,
        title: dto.title,
        platform: dto.platform || 'Scratch',
        level: dto.level ?? 1,
        objectives: dto.objectives?.trim() || null,
        steps: steps as unknown as Prisma.InputJsonValue,
        rubric: rubric as unknown as Prisma.InputJsonValue,
        starterUrl: dto.starterUrl?.trim() || null,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'practice.create', entityType: 'practice', entityId: p.id, ip: meta.ip });
    return this.get(user, p.id);
  }

  async update(user: AuthUser, id: string, dto: UpdatePracticeDto, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    const { steps, rubric } = this.normalize(dto);
    const errors = validatePractice({
      title: dto.title ?? p.title,
      steps: steps ?? p.steps,
      rubric: rubric ?? p.rubric,
      starterUrl: dto.starterUrl === undefined ? p.starterUrl : dto.starterUrl,
    });
    if (errors.length) throw new BadRequestException(errors);
    const a = await this.linkedAssignment(id);
    if (rubric && a) {
      const old = (p.rubric as unknown as RubricCriterion[]) ?? [];
      const changed = old.length !== rubric.length || old.some((r, i) => r.points !== rubric[i].points);
      const graded = changed ? await this.prisma.grade.count({ where: { submission: { assignmentId: a.id } } }) : 0;
      if (graded) throw new BadRequestException(`Đã chấm ${graded} bài theo rubric cũ: chỉ được sửa nội dung tiêu chí, không đổi số tiêu chí/điểm. Hãy nhân bản bài nếu cần rubric mới.`);
    }
    await this.prisma.practiceExercise.update({
      where: { id },
      data: {
        title: dto.title,
        platform: dto.platform,
        level: dto.level,
        objectives: dto.objectives === undefined ? undefined : dto.objectives.trim() || null,
        steps: steps as unknown as Prisma.InputJsonValue | undefined,
        rubric: rubric as unknown as Prisma.InputJsonValue | undefined,
        starterUrl: dto.starterUrl === undefined ? undefined : dto.starterUrl?.trim() || null,
      },
    });
    if (a && dto.title) await this.prisma.assignment.update({ where: { id: a.id }, data: { title: dto.title } });
    await this.audit.log({ actorId: user.id, action: 'practice.update', entityType: 'practice', entityId: id, metadata: { fields: Object.keys(dto) }, ip: meta.ip });
    return this.get(user, id);
  }

  async duplicate(user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được bài thực hành');
    const copy = await this.prisma.practiceExercise.create({
      data: {
        ownerTeacherId: user.teacherId,
        title: `${p.title} (bản sao)`.slice(0, 200),
        platform: p.platform,
        level: p.level,
        objectives: p.objectives,
        steps: p.steps as Prisma.InputJsonValue,
        rubric: p.rubric as Prisma.InputJsonValue,
        starterUrl: p.starterUrl,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'practice.duplicate', entityType: 'practice', entityId: copy.id, metadata: { from: id }, ip: meta.ip });
    return this.get(user, copy.id);
  }

  // ───────────────────────── Phiếu thực hành soạn sẵn ─────────────────────────

  /** Bài thực hành của giáo viên ứng với phiếu `key` — tạo từ phiếu nếu chưa có (giao nhiều lớp dùng chung một bài). */
  private async kitExercise(user: AuthUser, key: string) {
    const k = getPracticeKit(key);
    if (!k) throw new NotFoundException('Không có phiếu thực hành này');
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được bài thực hành');
    const existing = await this.prisma.practiceExercise.findFirst({ where: { ownerTeacherId: user.teacherId, kitKey: key, deletedAt: null }, orderBy: { createdAt: 'desc' } });
    if (existing) return { exercise: existing, created: false };
    const p = kitToPractice(k);
    const exercise = await this.prisma.practiceExercise.create({
      data: {
        ownerTeacherId: user.teacherId,
        kitKey: key,
        title: p.title,
        platform: p.platform,
        level: p.level,
        objectives: p.objectives,
        steps: p.steps as unknown as Prisma.InputJsonValue,
        rubric: p.rubric as unknown as Prisma.InputJsonValue,
      },
    });
    return { exercise, created: true };
  }

  /** Mở (hoặc tạo) bài từ phiếu để xem/sửa trước khi giao. */
  async fromKit(user: AuthUser, key: string, meta: RequestMeta) {
    const { exercise, created } = await this.kitExercise(user, key);
    if (created) await this.audit.log({ actorId: user.id, action: 'practice.create', entityType: 'practice', entityId: exercise.id, metadata: { kit: key }, ip: meta.ip });
    return this.get(user, exercise.id);
  }

  /** Giao ngay phiếu cho lớp: tạo bài nếu chưa có rồi giao. */
  async assignKit(user: AuthUser, key: string, dto: AssignPracticeDto, meta: RequestMeta) {
    for (const classId of dto.classIds) await this.access.assertCanManageClass(user, classId);
    const { exercise, created } = await this.kitExercise(user, key);
    if (created) await this.audit.log({ actorId: user.id, action: 'practice.create', entityType: 'practice', entityId: exercise.id, metadata: { kit: key }, ip: meta.ip });
    return this.assign(user, exercise.id, dto, meta);
  }

  /**
   * Trạng thái thư viện phiếu của giáo viên: phiếu nào đã giao cho lớp nào, và gợi ý phiếu cho các tiết sắp tới
   * (7 ngày tới trong thời khóa biểu): khớp theo bài trong phân phối chương trình → ghi chú tiết → bài kế tiếp của lớp.
   */
  async kitState(user: AuthUser) {
    if (!user.teacherId) return { usage: [], upcoming: [] };
    const exercises = await this.prisma.practiceExercise.findMany({
      where: { ownerTeacherId: user.teacherId, deletedAt: null, kitKey: { not: null } },
      include: { assignments: { where: { deletedAt: null, type: 'SCRATCH' }, include: { classes: { include: { class: { select: { id: true, name: true } } } } } } },
    });
    const usage = exercises.map((e) => ({
      kitKey: e.kitKey as string,
      practiceId: e.id,
      title: e.title,
      classes: e.assignments.flatMap((a) => a.classes.map((c) => ({ id: c.class.id, name: c.class.name, dueAt: c.dueAt }))),
    }));
    const assignedTo = (key: string, classId: string) => usage.some((u) => u.kitKey === key && u.classes.some((c) => c.id === classId));

    const today = todayInTimezone();
    const until = new Date(today.getTime() + 7 * 86_400_000);
    const entries = await this.prisma.timetableEntry.findMany({
      where: { teacherId: user.teacherId, date: { gte: today, lt: until }, status: { in: ['SCHEDULED', 'TAUGHT', 'MAKEUP'] }, class: { deletedAt: null } },
      orderBy: [{ date: 'asc' }, { period: 'asc' }],
      take: 60,
      include: { class: { select: { id: true, name: true, gradeLevel: true } }, curriculumLesson: { select: { title: true } } },
    });

    const nextFor = (classId: string, grade: number) => {
      const kits = practiceKitsOfGrade(grade);
      let last = -1;
      kits.forEach((k, i) => {
        if (assignedTo(k.key, classId)) last = i;
      });
      return kits[last + 1]?.key ?? null;
    };

    const upcoming = entries.map((e) => {
      const grade = e.class.gradeLevel;
      let kitKey = matchLessonSlug(grade, e.curriculumLesson?.title);
      let source: 'lesson' | 'note' | 'next' | null = kitKey ? 'lesson' : null;
      if (!kitKey && (kitKey = matchLessonSlug(grade, e.note))) source = 'note';
      if (!kitKey && (kitKey = nextFor(e.class.id, grade))) source = 'next';
      return {
        entryId: e.id,
        date: e.date.toISOString().slice(0, 10),
        period: e.period,
        startTime: e.startTime,
        endTime: e.endTime,
        room: e.room,
        note: e.note,
        lessonTitle: e.curriculumLesson?.title ?? null,
        class: e.class,
        kitKey,
        source,
        assigned: kitKey ? assignedTo(kitKey, e.class.id) : false,
      };
    });
    return { usage, upcoming };
  }

  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.practiceExercise.update({ where: { id }, data: { deletedAt: now } }),
      this.prisma.assignment.updateMany({ where: { practiceId: id, type: 'SCRATCH', deletedAt: null }, data: { deletedAt: now, status: 'CLOSED' } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'practice.delete', entityType: 'practice', entityId: id, ip: meta.ip });
  }

  async assign(user: AuthUser, id: string, dto: AssignPracticeDto, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    if (!user.teacherId && !isAdmin(user)) throw new ForbiddenException();
    for (const classId of dto.classIds) await this.access.assertCanManageClass(user, classId);
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (dueAt && dueAt < new Date()) throw new BadRequestException('Hạn nộp phải ở tương lai');
    let a = await this.linkedAssignment(id);
    a ??= await this.prisma.assignment.create({
      data: {
        teacherId: p.ownerTeacherId,
        practiceId: id,
        title: p.title,
        type: 'SCRATCH',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        assessmentKind: 'TX',
        totalPoints: 10,
        resultVisibility: 'HIDDEN',
      },
    });
    const assignmentId = a.id;
    await this.prisma.$transaction(async (tx) => {
      for (const classId of [...new Set(dto.classIds)]) {
        await tx.assignmentClass.upsert({
          where: { assignmentId_classId: { assignmentId, classId } },
          create: { assignmentId, classId, dueAt, allowLate: dto.allowLate ?? true },
          update: { dueAt, allowLate: dto.allowLate ?? true },
        });
      }
      await tx.assignment.update({ where: { id: assignmentId }, data: { status: 'PUBLISHED' } });
      await this.audit.log({ actorId: user.id, action: 'practice.assign', entityType: 'practice', entityId: id, metadata: { classes: dto.classIds.length }, ip: meta.ip }, tx);
    });
    await this.notifications.notifyClasses(dto.classIds, {
      type: 'ASSIGNMENT_NEW',
      title: `Bài thực hành mới: ${p.title}`,
      body: 'Làm theo từng bước rồi nộp sản phẩm cho thầy/cô nhé.',
      link: `/student/scratch/${id}`,
      senderId: user.id,
      key: `practice:${id}:${dueAt?.toISOString() ?? ''}`,
    });
    return this.get(user, id);
  }

  async unassign(user: AuthUser, id: string, classId: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    if (!a) throw new NotFoundException('Bài chưa được giao cho lớp nào');
    const ac = await this.assignments.getAssignmentClass(user, a.id, classId);
    const files = await this.prisma.submission.findMany({ where: { assignmentClassId: ac.id }, select: { result: true } });
    await this.prisma.assignmentClass.delete({ where: { id: ac.id } });
    for (const f of files) await this.storage.remove((f.result as PracticeResult | null)?.fileId);
    await this.audit.log({ actorId: user.id, action: 'practice.unassign', entityType: 'practice', entityId: id, metadata: { classId }, ip: meta.ip });
    return this.get(user, id);
  }

  async classSubmissions(user: AuthUser, id: string, classId: string) {
    const p = await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    if (!a) throw new NotFoundException('Bài chưa được giao cho lớp nào');
    const ac = await this.assignments.getAssignmentClass(user, a.id, classId);
    const [students, subs] = await Promise.all([
      this.assignments.roster(classId),
      this.prisma.submission.findMany({ where: { assignmentClassId: ac.id }, include: { grade: true } }),
    ]);
    const steps = (p.steps as unknown as PracticeStep[]) ?? [];
    const rows = students.map((st) => {
      const s = subs.find((x) => x.studentId === st.studentId);
      const r = (s?.result ?? {}) as PracticeResult;
      return {
        ...st,
        submissionId: s?.id ?? null,
        status: s ? s.status : 'NONE',
        submittedAt: s?.submittedAt ?? null,
        isLate: s?.isLate ?? false,
        projectUrl: r.projectUrl ?? null,
        projectId: r.projectId ?? null,
        note: r.note ?? null,
        fileName: r.fileName ?? null,
        fileSize: r.fileSize ?? null,
        stepsDone: (r.checked ?? []).filter((i) => i >= 0 && i < steps.length).length,
        rubricScores: r.rubricScores ?? null,
        resubmits: r.resubmits ?? 0,
        score: num(s?.grade?.score),
        comment: s?.grade?.comment ?? null,
        published: s?.grade?.status === 'PUBLISHED',
      };
    });
    const scored = rows.filter((r) => r.score !== null).map((r) => r.score as number);
    return {
      exercise: { id: p.id, title: p.title, stepCount: steps.length, rubric: (p.rubric as unknown as RubricCriterion[]) ?? [] },
      class: { id: ac.class.id, name: ac.class.name, dueAt: ac.dueAt, allowLate: ac.allowLate },
      rows,
      summary: {
        total: rows.length,
        submitted: rows.filter((r) => r.submittedAt).length,
        graded: scored.length,
        toGrade: rows.filter((r) => r.status === 'SUBMITTED').length,
        published: rows.filter((r) => r.published).length,
        average: scored.length ? Math.round((scored.reduce((t, x) => t + x, 0) / scored.length) * 100) / 100 : null,
      },
    };
  }

  async grade(user: AuthUser, id: string, submissionId: string, dto: RubricGradeDto, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    const s = a ? await this.prisma.submission.findFirst({ where: { id: submissionId, assignmentId: a.id }, include: { grade: true, assignmentClass: { select: { classId: true } } } }) : null;
    if (!a || !s) throw new NotFoundException('Không tìm thấy bài nộp');
    await this.access.assertCanManageClass(user, s.assignmentClass.classId);
    if (!s.submittedAt) throw new BadRequestException('Học sinh chưa nộp bài');
    const rubric = (p.rubric as unknown as RubricCriterion[]) ?? [];
    if (dto.scores.length !== rubric.length) throw new BadRequestException('Số điểm không khớp số tiêu chí');
    const bad = dto.scores.findIndex((v, i) => v !== null && (typeof v !== 'number' || v < 0 || v > rubric[i].points));
    if (bad >= 0) throw new BadRequestException(`Tiêu chí ${bad + 1}: điểm từ 0 đến ${rubric[bad].points}`);
    if (dto.scores.some((v) => v === null)) throw new BadRequestException('Hãy chấm đủ các tiêu chí');
    const g = gradeRubric(rubric, dto.scores, Number(a.totalPoints));
    const r = (s.result ?? {}) as PracticeResult;
    const published = s.grade?.status === 'PUBLISHED';
    await this.prisma.$transaction(async (tx) => {
      await tx.submission.update({ where: { id: s.id }, data: { status: published ? 'RETURNED' : 'GRADED', result: { ...r, rubricScores: dto.scores } as unknown as Prisma.InputJsonValue } });
      await tx.grade.upsert({
        where: { submissionId: s.id },
        create: { submissionId: s.id, score: g.score, maxScore: a.totalPoints, comment: dto.comment?.trim() || null, gradedById: user.id, status: 'DRAFT' },
        update: { score: g.score, comment: dto.comment === undefined ? undefined : dto.comment.trim() || null, gradedById: user.id, gradedAt: new Date() },
      });
      await this.audit.log({ actorId: user.id, action: 'practice.grade', entityType: 'submission', entityId: s.id, metadata: { score: g.score }, ip: meta.ip }, tx);
    });
    return { score: g.score, raw: g.raw, max: g.max };
  }

  async publish(user: AuthUser, id: string, classId: string, publish: boolean, meta: RequestMeta) {
    await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    if (!a) throw new NotFoundException('Bài chưa được giao cho lớp nào');
    return this.assignments.publishClass(user, a.id, classId, publish, meta);
  }

  async teacherFile(user: AuthUser, id: string, submissionId: string) {
    await this.getOwned(user, id);
    const a = await this.linkedAssignment(id);
    const s = a ? await this.prisma.submission.findFirst({ where: { id: submissionId, assignmentId: a.id }, include: { assignmentClass: { select: { classId: true } } } }) : null;
    if (!s) throw new NotFoundException('Không tìm thấy bài nộp');
    await this.access.assertCanManageClass(user, s.assignmentClass.classId);
    const fileId = (s.result as PracticeResult | null)?.fileId;
    if (!fileId) throw new NotFoundException('Bài nộp không có file');
    return this.storage.stream(fileId);
  }

  // ───────────────────────── Học sinh ─────────────────────────

  private async studentAccess(user: AuthUser, practiceId: string) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({ where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } }, select: { classId: true } });
    const ac = await this.prisma.assignmentClass.findFirst({
      where: {
        classId: { in: ms.map((m) => m.classId) },
        assignment: { practiceId, type: 'SCRATCH', deletedAt: null, status: { in: ['PUBLISHED', 'CLOSED'] }, practice: { deletedAt: null } },
      },
      include: { assignment: { include: { practice: true } }, class: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!ac || !ac.assignment.practice) throw new NotFoundException('Không tìm thấy bài thực hành');
    return { ac, practice: ac.assignment.practice };
  }

  async studentList(user: AuthUser) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({ where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } }, select: { classId: true } });
    const acs = await this.prisma.assignmentClass.findMany({
      where: {
        classId: { in: ms.map((m) => m.classId) },
        assignment: { type: 'SCRATCH', deletedAt: null, status: { in: ['PUBLISHED', 'CLOSED'] }, practice: { deletedAt: null } },
      },
      include: { assignment: { include: { practice: true } }, class: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    const subs = await this.prisma.submission.findMany({ where: { studentId: user.studentId, assignmentClassId: { in: acs.map((a) => a.id) } }, include: { grade: true } });
    const now = new Date();
    const seen = new Set<string>();
    return acs
      .filter((ac) => ac.assignment.practice && !seen.has(ac.assignment.practice.id) && seen.add(ac.assignment.practice.id))
      .map((ac) => {
        const p = ac.assignment.practice!;
        const s = subs.find((x) => x.assignmentClassId === ac.id);
        const r = (s?.result ?? {}) as PracticeResult;
        const steps = (p.steps as unknown as PracticeStep[]) ?? [];
        const published = s?.grade?.status === 'PUBLISHED';
        return {
          id: p.id,
          title: p.title,
          platform: p.platform,
          level: p.level,
          className: ac.class.name,
          stepCount: steps.length,
          stepsDone: (r.checked ?? []).length,
          dueAt: ac.dueAt,
          overdue: !!ac.dueAt && ac.dueAt < now,
          closed: ac.assignment.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate),
          submittedAt: s?.submittedAt ?? null,
          returned: published,
          score: published ? num(s?.grade?.score) : null,
        };
      });
  }

  async studentGet(user: AuthUser, id: string) {
    const { ac, practice: p } = await this.studentAccess(user, id);
    const s = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId! }, include: { grade: true } });
    const r = (s?.result ?? {}) as PracticeResult;
    const published = s?.grade?.status === 'PUBLISHED';
    const now = new Date();
    return {
      ...this.shape(p),
      className: ac.class.name,
      dueAt: ac.dueAt,
      allowLate: ac.allowLate,
      closed: ac.assignment.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate),
      checked: r.checked ?? [],
      submission: s?.submittedAt
        ? {
            submittedAt: s.submittedAt,
            isLate: s.isLate,
            projectUrl: r.projectUrl ?? null,
            projectId: r.projectId ?? null,
            note: r.note ?? null,
            fileName: r.fileName ?? null,
            fileSize: r.fileSize ?? null,
            graded: !!s.grade,
            returned: published,
            score: published ? num(s.grade?.score) : null,
            rubricScores: published ? (r.rubricScores ?? null) : null,
            comment: published ? (s.grade?.comment ?? null) : null,
          }
        : null,
    };
  }

  async saveProgress(user: AuthUser, id: string, checked: number[]) {
    const { ac, practice: p } = await this.studentAccess(user, id);
    const n = ((p.steps as unknown as PracticeStep[]) ?? []).length;
    const clean = [...new Set(checked.filter((i) => Number.isInteger(i) && i >= 0 && i < n))].sort((a, b) => a - b);
    const s = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId! } });
    if (s) {
      await this.prisma.submission.update({ where: { id: s.id }, data: { result: { ...((s.result ?? {}) as PracticeResult), checked: clean } as unknown as Prisma.InputJsonValue } });
    } else {
      await this.prisma.submission
        .create({ data: { assignmentId: ac.assignmentId, assignmentClassId: ac.id, studentId: user.studentId!, attemptNo: 1, status: 'IN_PROGRESS', result: { checked: clean } } })
        .catch((err) => {
          if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
        });
    }
    return { checked: clean };
  }

  async submit(user: AuthUser, id: string, dto: SubmitPracticeDto, file: Express.Multer.File | undefined, meta: RequestMeta) {
    const { ac } = await this.studentAccess(user, id);
    const now = new Date();
    if (ac.assignment.status === 'CLOSED') throw new BadRequestException('Bài đã đóng');
    const late = !!ac.dueAt && ac.dueAt < now;
    if (late && !ac.allowLate) throw new BadRequestException('Đã hết hạn nộp bài');
    const url = dto.projectUrl?.trim() || null;
    if (url && !/^https?:\/\/\S+$/i.test(url)) throw new BadRequestException('Link dự án phải bắt đầu bằng http:// hoặc https://');
    const existing = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId! }, include: { grade: true } });
    if (existing?.grade?.status === 'PUBLISHED') throw new BadRequestException('Thầy cô đã trả bài này, em không nộp lại được nữa');
    const prev = (existing?.result ?? {}) as PracticeResult;
    if (!url && !file && !prev.fileId && !prev.projectUrl) throw new BadRequestException('Hãy dán link dự án hoặc chọn file để nộp');

    let fileMeta: Pick<PracticeResult, 'fileId' | 'fileName' | 'fileSize'> = { fileId: prev.fileId ?? null, fileName: prev.fileName ?? null, fileSize: prev.fileSize ?? null };
    if (file) {
      const saved = await this.storage.save(file, user.id, PRACTICE_FILE_EXTENSIONS, PRACTICE_MAX_FILE_MB * 1024 * 1024);
      await this.storage.remove(prev.fileId);
      fileMeta = { fileId: saved.id, fileName: saved.originalName, fileSize: saved.sizeBytes };
    }
    const result: PracticeResult = {
      ...prev,
      projectUrl: url ?? (file ? null : (prev.projectUrl ?? null)),
      projectId: parseScratchProjectId(url ?? (file ? null : prev.projectUrl)),
      note: dto.note?.trim() || null,
      ...fileMeta,
      rubricScores: undefined,
      resubmits: existing?.submittedAt ? (prev.resubmits ?? 0) + 1 : 0,
    };
    if (!result.projectUrl && !result.fileId) throw new BadRequestException('Hãy dán link dự án hoặc chọn file để nộp');
    await this.prisma.$transaction(async (tx) => {
      if (existing) {
        if (existing.grade) await tx.grade.delete({ where: { submissionId: existing.id } }); // nộp lại → chấm lại
        await tx.submission.update({ where: { id: existing.id }, data: { status: 'SUBMITTED', submittedAt: now, isLate: late, result: result as unknown as Prisma.InputJsonValue } });
      } else {
        await tx.submission.create({
          data: { assignmentId: ac.assignmentId, assignmentClassId: ac.id, studentId: user.studentId!, attemptNo: 1, status: 'SUBMITTED', submittedAt: now, isLate: late, result: result as unknown as Prisma.InputJsonValue },
        });
      }
      await this.audit.log({ actorId: user.id, action: 'practice.submit', entityType: 'practice', entityId: id, metadata: { file: !!file, link: !!url }, ip: meta.ip }, tx);
    });
    return this.studentGet(user, id);
  }

  async studentFile(user: AuthUser, id: string) {
    const { ac } = await this.studentAccess(user, id);
    const s = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId! } });
    const fileId = (s?.result as PracticeResult | null)?.fileId;
    if (!fileId) throw new NotFoundException('Em chưa nộp file');
    return this.storage.stream(fileId);
  }
}
