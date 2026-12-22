import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AssignmentType, Prisma } from '@prisma/client';
import {
  answerKeyText,
  defaultPaperLayout,
  draftCount,
  normalizePaperLayout,
  omrVersions,
  validatePaperLayout,
  ASSESSMENT_KIND_LABELS,
  gradeSheet,
  roundScore,
  scaleScore,
  toPublicQuestions,
  totalRawPoints,
  validateQuestions,
  type AnswerSheet,
  type AssessmentKind,
  type AssessmentQuestion,
  type AssignmentMode,
  type QuestionGrade,
} from '@teacheros/shared';
import * as ExcelJS from 'exceljs';
import { schoolNameOf } from '../common/school-name';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { isTargeted, setClassTargets, splitTargets, targetsStudent, targetUserIds } from '../common/targeting';
import { summarizeTerms, termHint, termOf } from './term-grades';
import { AssignClassesDto, CreateAssignmentDto, ManualGradeDto, SaveScansDto, SaveScoresDto, UpdateAssignmentDto } from './dto/assignments.dto';

/** Bài tập/kiểm tra (không phải trò chơi, không phải bài thực hành). */
const ASSESSMENT_TYPES: AssignmentType[] = ['QUIZ', 'EXERCISE', 'PAPER'];
const isAssessment = { gameTemplate: null, deletedAt: null, type: { in: ASSESSMENT_TYPES } } satisfies Prisma.AssignmentWhereInput;
/** Mọi loại bài có điểm đưa vào sổ điểm. */
const GRADED_TYPES: AssignmentType[] = ['QUIZ', 'EXERCISE', 'PAPER', 'SCRATCH'];

/** Thời gian ân hạn (giây) cho bài có giới hạn thời gian: mạng chậm khi nộp. */
const GRACE_SECONDS = 60;

/** Dữ liệu lượt làm bài trực tuyến lưu trong submissions.result */
interface OnlineResult {
  answers: AnswerSheet;
  seed: string;
  items?: Record<string, QuestionGrade & { manual?: number | null }>;
  earned?: number;
  maxRaw?: number;
  pending?: number;
  /** Bài trên giấy quét bằng camera: mã đề của phiếu */
  scan?: { code: number | null };
}

const modeOf = (type: AssignmentType): AssignmentMode => (type === 'PAPER' ? 'PAPER' : 'ONLINE');
const layoutTemplate = (layout: Prisma.JsonValue): string | null => {
  const t = layout && typeof layout === 'object' && !Array.isArray(layout) ? layout.examTemplate : null;
  return typeof t === 'string' && t ? t : null;
};
const num = (d: Prisma.Decimal | null | undefined): number | null => (d === null || d === undefined ? null : Number(d));

type SubWithGrade = Prisma.SubmissionGetPayload<{ include: { grade: true } }>;

/** Lượt "chính thức" của một học sinh: lượt có điểm cao nhất; chưa có điểm → lượt nộp gần nhất. */
export function officialSubmission<T extends SubWithGrade>(subs: T[]): T | null {
  const done = subs.filter((s) => s.status !== 'IN_PROGRESS');
  if (!done.length) return null;
  const graded = done.filter((s) => s.grade?.score !== null && s.grade?.score !== undefined);
  if (graded.length) return graded.reduce((b, s) => (Number(s.grade!.score) > Number(b.grade!.score) ? s : b));
  return done.reduce((b, s) => ((s.submittedAt ?? s.createdAt) > (b.submittedAt ?? b.createdAt) ? s : b));
}

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  // ───────────────────────── Tiện ích chung ─────────────────────────

  /** Tùy chọn giám sát / hỏi đáp; bài chưa đặt thì dùng mặc định. */
  async optionsOf(id: string) {
    const o = await this.prisma.assignmentOptions.findUnique({ where: { assignmentId: id } });
    return { monitorFocus: o?.monitorFocus ?? false, requireFull: o?.requireFull ?? false, blockCopy: o?.blockCopy ?? false, allowComments: o?.allowComments ?? true };
  }

  async getOwned(user: AuthUser, id: string) {
    const a = await this.prisma.assignment.findFirst({ where: { id, ...isAssessment } });
    if (!a || (a.teacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy bài tập/kiểm tra');
    return a;
  }

  questionsOf(a: { questionData: Prisma.JsonValue }): AssessmentQuestion[] {
    return Array.isArray(a.questionData) ? (a.questionData as unknown as AssessmentQuestion[]) : [];
  }

  private assertQuestions(questions: unknown) {
    const errors = validateQuestions(questions);
    if (errors.length) throw new BadRequestException(errors.slice(0, 10));
  }

  private assertLayout(layout: unknown) {
    const errors = validatePaperLayout(layout);
    if (errors.length) throw new BadRequestException(errors);
  }

  /** Học sinh đang học trong lớp, theo số thứ tự. */
  async roster(classId: string) {
    const ms = await this.prisma.classMember.findMany({
      where: { classId, status: 'ACTIVE', student: { deletedAt: null } },
      orderBy: [{ studentNumber: 'asc' }],
      select: { studentNumber: true, student: { select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } },
    });
    return ms.map((m) => ({ studentId: m.student.id, studentNumber: m.studentNumber, studentCode: m.student.studentCode, fullName: m.student.user.profile?.fullName ?? '' }));
  }

  /** Lấy AssignmentClass + kiểm tra quyền giáo viên với lớp. */
  async getAssignmentClass(user: AuthUser, assignmentId: string, classId: string) {
    await this.access.assertCanManageClass(user, classId);
    const ac = await this.prisma.assignmentClass.findUnique({
      where: { assignmentId_classId: { assignmentId, classId } },
      include: { class: { select: { id: true, name: true } } },
    });
    if (!ac) throw new NotFoundException('Bài chưa được giao cho lớp này');
    return ac;
  }

  /** Trả bài (công bố điểm) / thu hồi cho cả lớp. Dùng chung cho bài thực hành. */
  async publishClass(user: AuthUser, assignmentId: string, classId: string, publish: boolean, meta: RequestMeta) {
    const ac = await this.getAssignmentClass(user, assignmentId, classId);
    const now = new Date();
    const grades = await this.prisma.grade.findMany({ where: { submission: { assignmentClassId: ac.id } }, select: { id: true, submissionId: true } });
    const pending = await this.prisma.submission.count({ where: { assignmentClassId: ac.id, status: 'SUBMITTED', grade: null } });
    await this.prisma.$transaction(async (tx) => {
      await tx.grade.updateMany({ where: { id: { in: grades.map((g) => g.id) } }, data: publish ? { status: 'PUBLISHED', publishedAt: now } : { status: 'DRAFT', publishedAt: null } });
      await tx.submission.updateMany({ where: { id: { in: grades.map((g) => g.submissionId) } }, data: { status: publish ? 'RETURNED' : 'GRADED' } });
      await this.audit.log(
        { actorId: user.id, action: publish ? 'assignment.publish' : 'assignment.unpublish', entityType: 'assignment', entityId: assignmentId, metadata: { classId, grades: grades.length }, ip: meta.ip },
        tx,
      );
    });
    if (publish && grades.length) {
      const a = await this.prisma.assignment.findUnique({ where: { id: assignmentId }, select: { title: true, type: true, practiceId: true } });
      const subs = await this.prisma.submission.findMany({
        where: { id: { in: grades.map((g) => g.submissionId) } },
        select: { student: { select: { userId: true } } },
      });
      await this.notifications.notify({
        type: 'GRADE_PUBLISHED',
        title: `Đã có điểm: ${a?.title ?? 'bài kiểm tra'}`,
        body: 'Thầy/cô đã trả bài. Em vào xem điểm và lời nhận xét nhé.',
        link: a?.type === 'SCRATCH' && a.practiceId ? `/student/scratch/${a.practiceId}` : '/student/grades',
        senderId: user.id,
        userIds: subs.map((s) => s.student.userId),
        key: `grade:${ac.id}:${now.toISOString().slice(0, 13)}`,
      });
    }
    return { published: publish ? grades.length : 0, pendingManual: pending };
  }

  // ───────────────────────── Giáo viên: CRUD ─────────────────────────

  async list(user: AuthUser) {
    if (!user.teacherId) return [];
    const items = await this.prisma.assignment.findMany({
      where: { teacherId: user.teacherId, ...isAssessment },
      orderBy: { updatedAt: 'desc' },
      include: { classes: { include: { class: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } } },
    });
    const ids = items.map((a) => a.id);
    const [subCounts, gradeCounts] = await Promise.all([
      this.prisma.submission.groupBy({ by: ['assignmentId', 'studentId'], where: { assignmentId: { in: ids }, status: { not: 'IN_PROGRESS' } } }),
      this.prisma.submission.findMany({ where: { assignmentId: { in: ids }, grade: { status: 'PUBLISHED' } }, select: { assignmentId: true }, distinct: ['assignmentId'] }),
    ]);
    const done = new Map<string, number>();
    for (const s of subCounts) done.set(s.assignmentId, (done.get(s.assignmentId) ?? 0) + 1);
    const returned = new Set(gradeCounts.map((g) => g.assignmentId));
    return items.map((a) => ({
      id: a.id,
      title: a.title,
      mode: modeOf(a.type),
      assessmentKind: (a.assessmentKind as AssessmentKind | null) ?? null,
      status: a.status,
      totalPoints: Number(a.totalPoints),
      questionCount: this.questionsOf(a).length,
      timeLimitMinutes: a.timeLimitMinutes,
      classes: a.classes.map((c) => ({ id: c.class.id, name: c.class.name, dueAt: c.dueAt })),
      submitted: done.get(a.id) ?? 0,
      returned: returned.has(a.id),
      /** Mẫu đề đã dùng ở "Tạo đề" (paperLayout.examTemplate), null = tự soạn */
      examTemplate: layoutTemplate(a.paperLayout),
      draftCount: draftCount(this.questionsOf(a)),
      updatedAt: a.updatedAt,
    }));
  }

  async get(user: AuthUser, id: string) {
    const a = await this.getOwned(user, id);
    const classes = await this.prisma.assignmentClass.findMany({
      where: { assignmentId: id },
      include: { class: { select: { id: true, name: true, gradeLevel: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const submissions = await this.prisma.submission.count({ where: { assignmentId: id, status: { not: 'IN_PROGRESS' } } });
    // Giá trị mặc định cho bố cục in đề: trường, năm học, học kỳ, khối của lớp được giao, môn của giáo viên
    const teacher = await this.prisma.teacher.findUnique({ where: { id: a.teacherId }, include: { user: { select: { profile: { select: { preferences: true } } } }, school: { include: { academicYears: { where: { isCurrent: true }, take: 1 } } } } });
    const firstClass = classes[0]
      ? await this.prisma.class.findUnique({ where: { id: classes[0].classId }, include: { term: true, academicYear: { include: { terms: { orderBy: { order: 'asc' } } } } } })
      : null;
    const now = new Date();
    const term = firstClass?.term ?? firstClass?.academicYear.terms.find((t) => t.startDate <= now && now <= t.endDate) ?? null;
    const layoutDefaults = defaultPaperLayout({
      school: schoolNameOf(teacher?.user.profile?.preferences, classes.map((c) => c.classId)),
      schoolYear: firstClass?.academicYear.name ?? teacher?.school.academicYears[0]?.name,
      subject: teacher?.subjects[0],
      gradeLevel: firstClass?.gradeLevel,
      kind: a.assessmentKind,
      termName: term?.name,
      timeLimitMinutes: a.timeLimitMinutes,
    });
    return {
      paperLayout: normalizePaperLayout(a.paperLayout, layoutDefaults),
      paperLayoutSaved: a.paperLayout !== null,
      layoutDefaults,
      id: a.id,
      title: a.title,
      description: a.description,
      mode: modeOf(a.type),
      assessmentKind: (a.assessmentKind as AssessmentKind | null) ?? null,
      status: a.status,
      totalPoints: Number(a.totalPoints),
      timeLimitMinutes: a.timeLimitMinutes,
      maxAttempts: a.maxAttempts,
      resultVisibility: a.resultVisibility,
      shuffleQuestions: a.shuffleQuestions,
      shuffleOptions: a.shuffleOptions,
      questions: this.questionsOf(a),
      submissions,
      classes: classes.map((c) => ({ id: c.class.id, name: c.class.name, gradeLevel: c.class.gradeLevel, openAt: c.openAt, dueAt: c.dueAt, allowLate: c.allowLate, studentIds: c.studentIds })),
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    };
  }

  async create(user: AuthUser, dto: CreateAssignmentDto, meta: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được bài');
    const questions = dto.questions ?? [];
    if (questions.length) this.assertQuestions(questions);
    if (dto.paperLayout) this.assertLayout(dto.paperLayout);
    const a = await this.prisma.assignment.create({
      data: {
        teacherId: user.teacherId,
        title: dto.title,
        description: dto.description?.trim() || null,
        type: dto.mode === 'PAPER' ? 'PAPER' : 'QUIZ',
        status: 'DRAFT',
        assessmentKind: dto.assessmentKind ?? 'TX',
        totalPoints: dto.totalPoints ?? 10,
        timeLimitMinutes: dto.mode === 'ONLINE' ? (dto.timeLimitMinutes ?? null) : null,
        maxAttempts: dto.maxAttempts ?? 1,
        resultVisibility: dto.resultVisibility ?? (dto.mode === 'PAPER' ? 'HIDDEN' : 'SCORE_ONLY'),
        shuffleQuestions: dto.shuffleQuestions ?? false,
        shuffleOptions: dto.shuffleOptions ?? false,
        questionData: questions as Prisma.InputJsonValue,
        paperLayout: dto.paperLayout ? (dto.paperLayout as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'assignment.create', entityType: 'assignment', entityId: a.id, metadata: { mode: dto.mode }, ip: meta.ip });
    return this.get(user, a.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateAssignmentDto, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    const online = a.type !== 'PAPER';
    if (dto.questions !== undefined) this.assertQuestions(dto.questions);
    if (dto.paperLayout !== undefined) this.assertLayout(dto.paperLayout);
    if (dto.status === 'PUBLISHED') {
      const n = await this.prisma.assignmentClass.count({ where: { assignmentId: id } });
      if (!n) throw new BadRequestException('Hãy giao bài cho ít nhất một lớp trước khi mở');
      if (online && !(dto.questions ?? this.questionsOf(a)).length) throw new BadRequestException('Bài chưa có câu hỏi nào');
    }
    if (dto.totalPoints !== undefined && !online) {
      const over = await this.prisma.grade.count({ where: { submission: { assignmentId: id }, score: { gt: dto.totalPoints } } });
      if (over) throw new BadRequestException(`Có ${over} học sinh đang có điểm lớn hơn thang điểm mới`);
    }
    await this.prisma.assignment.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description === undefined ? undefined : dto.description.trim() || null,
        assessmentKind: dto.assessmentKind,
        totalPoints: dto.totalPoints,
        timeLimitMinutes: online ? dto.timeLimitMinutes : undefined,
        maxAttempts: dto.maxAttempts,
        resultVisibility: dto.resultVisibility,
        shuffleQuestions: dto.shuffleQuestions,
        shuffleOptions: dto.shuffleOptions,
        questionData: dto.questions === undefined ? undefined : (dto.questions as Prisma.InputJsonValue),
        paperLayout: dto.paperLayout === undefined ? undefined : (dto.paperLayout as Prisma.InputJsonValue),
        status: dto.status,
        publishedAt: dto.status === 'PUBLISHED' && !a.publishedAt ? new Date() : undefined,
      },
    });
    let regraded = 0;
    // Bài trên giấy: đề hoặc mã đề đổi thì chấm lại các phiếu đã quét
    if (dto.questions !== undefined || dto.totalPoints !== undefined || (!online && dto.paperLayout !== undefined)) regraded = await this.regrade(id);
    await this.audit.log({ actorId: user.id, action: 'assignment.update', entityType: 'assignment', entityId: id, metadata: { fields: Object.keys(dto), regraded }, ip: meta.ip });
    return { ...(await this.get(user, id)), regraded };
  }

  async duplicate(user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được bài');
    const copy = await this.prisma.assignment.create({
      data: {
        teacherId: user.teacherId,
        title: `${a.title} (bản sao)`.slice(0, 200),
        description: a.description,
        type: a.type,
        status: 'DRAFT',
        assessmentKind: a.assessmentKind,
        totalPoints: a.totalPoints,
        timeLimitMinutes: a.timeLimitMinutes,
        maxAttempts: a.maxAttempts,
        resultVisibility: a.resultVisibility,
        shuffleQuestions: a.shuffleQuestions,
        shuffleOptions: a.shuffleOptions,
        questionData: (a.questionData as Prisma.InputJsonValue) ?? Prisma.DbNull,
        paperLayout: (a.paperLayout as Prisma.InputJsonValue) ?? Prisma.DbNull,
      },
    });
    await this.prisma.assignmentOptions.create({ data: { assignmentId: copy.id, ...(await this.optionsOf(id)) } });
    await this.audit.log({ actorId: user.id, action: 'assignment.duplicate', entityType: 'assignment', entityId: copy.id, metadata: { from: id }, ip: meta.ip });
    return this.get(user, copy.id);
  }

  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    await this.prisma.assignment.update({ where: { id }, data: { deletedAt: new Date(), status: 'CLOSED' } });
    await this.audit.log({ actorId: user.id, action: 'assignment.delete', entityType: 'assignment', entityId: id, ip: meta.ip });
  }

  async assign(user: AuthUser, id: string, dto: AssignClassesDto, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    for (const classId of dto.classIds) await this.access.assertCanManageClass(user, classId);
    const online = a.type !== 'PAPER';
    if (online && !this.questionsOf(a).length) throw new BadRequestException('Hãy soạn câu hỏi trước khi giao bài');
    const openAt = dto.openAt ? new Date(dto.openAt) : null;
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (online && dueAt && dueAt < new Date()) throw new BadRequestException('Hạn nộp phải ở tương lai');
    if (openAt && dueAt && openAt >= dueAt) throw new BadRequestException('Thời điểm mở phải trước hạn nộp');
    // Giao riêng từng học sinh: lớp có em được chọn → chỉ các em đó; lớp không chọn em nào → cả lớp
    const { byClass, unknown } = await splitTargets(this.prisma, [...new Set(dto.classIds)], dto.studentIds);
    if (unknown.length) throw new BadRequestException('Có học sinh không thuộc lớp đã chọn');
    await this.prisma.$transaction(async (tx) => {
      for (const [classId, studentIds] of byClass) {
        await tx.assignmentClass.upsert({
          where: { assignmentId_classId: { assignmentId: id, classId } },
          create: { assignmentId: id, classId, openAt, dueAt, allowLate: dto.allowLate ?? false, studentIds },
          update: { openAt, dueAt, allowLate: dto.allowLate ?? false, studentIds },
        });
      }
      await tx.assignment.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: a.publishedAt ?? new Date() } });
      await this.audit.log({ actorId: user.id, action: 'assignment.assign', entityType: 'assignment', entityId: id, metadata: { classes: dto.classIds.length, students: dto.studentIds?.length ?? 0 }, ip: meta.ip }, tx);
    });
    if (online) {
      const due = dueAt ? ` Hạn nộp: ${dueAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}.` : '';
      await this.notifications.notify({
        userIds: await targetUserIds(this.prisma, byClass),
        type: 'ASSIGNMENT_NEW',
        title: `Bài mới: ${a.title}`,
        body: `${a.timeLimitMinutes ? `Thời gian làm bài ${a.timeLimitMinutes} phút.` : 'Thầy/cô vừa giao bài cho em.'}${due}`,
        link: `/student/assignments/${id}`,
        senderId: user.id,
        key: `assign:${id}:${dueAt?.toISOString() ?? ''}`,
      });
    }
    return this.get(user, id);
  }

  /** Đổi người nhận của lớp đã giao (cả lớp ↔ từng em); em mới được giao nhận thông báo. */
  async setTargets(user: AuthUser, id: string, classId: string, studentIds: string[], meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    const ac = await this.getAssignmentClass(user, id, classId);
    const r = await setClassTargets(this.prisma, ac, studentIds);
    if (r.unknown.length) throw new BadRequestException('Có học sinh không thuộc lớp này');
    await this.audit.log({ actorId: user.id, action: 'assignment.targets', entityType: 'assignment', entityId: id, metadata: { classId, students: studentIds.length }, ip: meta.ip });
    if (a.type !== 'PAPER' && a.status !== 'DRAFT' && r.newUserIds.length)
      await this.notifications.notify({ userIds: r.newUserIds, type: 'ASSIGNMENT_NEW', title: `Bài mới: ${a.title}`, body: 'Thầy/cô vừa giao bài cho em.', link: `/student/assignments/${id}`, senderId: user.id });
    return this.get(user, id);
  }

  async unassign(user: AuthUser, id: string, classId: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    const ac = await this.getAssignmentClass(user, id, classId);
    const graded = await this.prisma.submission.count({ where: { assignmentClassId: ac.id } });
    await this.prisma.assignmentClass.delete({ where: { id: ac.id } });
    const left = await this.prisma.assignmentClass.count({ where: { assignmentId: id } });
    if (!left) await this.prisma.assignment.update({ where: { id }, data: { status: 'DRAFT' } });
    await this.audit.log({ actorId: user.id, action: 'assignment.unassign', entityType: 'assignment', entityId: id, metadata: { classId, removedSubmissions: graded }, ip: meta.ip });
    return this.get(user, id);
  }

  // ───────────────────────── Chấm điểm ─────────────────────────

  /** Tính lại điểm tự chấm của mọi lượt đã nộp (sau khi sửa câu hỏi / thang điểm). Giữ điểm chấm tay của câu còn tồn tại. */
  private async regrade(assignmentId: string): Promise<number> {
    const a = await this.prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId } });
    const questions = this.questionsOf(a);
    const subs = await this.prisma.submission.findMany({ where: { assignmentId, status: { not: 'IN_PROGRESS' } }, include: { grade: true } });
    const versions = a.type === 'PAPER' ? this.versionsOf(a) : [];
    let count = 0;
    for (const s of subs) {
      const prev = (s.result ?? {}) as unknown as OnlineResult;
      // Điểm nhập tay của bài trên giấy không có bài làm để chấm lại
      if (a.type === 'PAPER' && !prev.scan) continue;
      const own = prev.scan ? versions.find((v) => v.code === prev.scan!.code)?.questions : questions;
      if (!own) continue; // mã đề đã bị xóa: giữ nguyên điểm cũ
      await this.applyGrading(s.id, own, Number(a.totalPoints), prev, null, null, null);
      count++;
    }
    return count;
  }

  /**
   * Chấm một lượt: tự chấm + điểm tay (nếu có) → cập nhật result, autoScore, Grade.
   * Grade chỉ được tạo/giữ khi mọi câu đã có điểm; trạng thái công bố được giữ nguyên.
   */
  private async applyGrading(
    submissionId: string,
    questions: AssessmentQuestion[],
    scale: number,
    prev: OnlineResult,
    manual: Record<string, number | null> | null,
    comment: string | null,
    gradedById: string | null,
  ) {
    const sheet = gradeSheet(questions, prev.answers ?? {});
    const items: NonNullable<OnlineResult['items']> = {};
    let earned = 0;
    let pending = 0;
    for (const q of questions) {
      const g = sheet.items[q.id];
      const oldManual = prev.items?.[q.id]?.manual;
      let m = manual && q.id in manual ? manual[q.id] : oldManual;
      if (m !== null && m !== undefined) m = Math.max(0, Math.min(q.points, Math.round(Number(m) * 100) / 100));
      items[q.id] = { ...g, manual: m ?? null };
      const v = m ?? g.auto;
      if (v === null || v === undefined) pending++;
      else earned += v;
    }
    earned = roundScore(earned);
    const maxRaw = totalRawPoints(questions);
    const result: OnlineResult = { answers: prev.answers ?? {}, seed: prev.seed ?? '', items, earned, maxRaw, pending, ...(prev.scan ? { scan: prev.scan } : {}) };
    const autoScore = scaleScore(sheet.earned, maxRaw, scale);
    const score = scaleScore(earned, maxRaw, scale);
    const existing = await this.prisma.grade.findUnique({ where: { submissionId } });
    await this.prisma.$transaction(async (tx) => {
      await tx.submission.update({
        where: { id: submissionId },
        data: {
          result: result as unknown as Prisma.InputJsonValue,
          autoScore,
          status: pending ? 'SUBMITTED' : existing?.status === 'PUBLISHED' ? 'RETURNED' : 'GRADED',
        },
      });
      // comment: null = giữ nhận xét cũ; chuỗi rỗng = xóa nhận xét
      const nextComment = comment === null ? (existing?.comment ?? null) : comment || null;
      if (pending) {
        // Còn câu tự luận chưa chấm: chưa có điểm chính thức (điểm đã trả vẫn giữ để không "mất" điểm của học sinh)
        if (existing && existing.status !== 'PUBLISHED') await tx.grade.delete({ where: { submissionId } });
        else if (existing) await tx.grade.update({ where: { submissionId }, data: { comment: nextComment } });
      } else if (existing) {
        await tx.grade.update({ where: { submissionId }, data: { score, maxScore: scale, comment: nextComment, gradedById: gradedById ?? existing.gradedById, gradedAt: new Date() } });
      } else {
        await tx.grade.create({ data: { submissionId, score, maxScore: scale, comment: nextComment, gradedById, status: 'DRAFT' } });
      }
    });
    return { score: pending ? null : score, autoScore, pending };
  }

  /** Bảng điểm một lớp của một bài (giấy hoặc trực tuyến). */
  async sheet(user: AuthUser, id: string, classId: string) {
    const a = await this.getOwned(user, id);
    const ac = await this.getAssignmentClass(user, id, classId);
    const [all, subs] = await Promise.all([
      this.roster(classId),
      this.prisma.submission.findMany({ where: { assignmentClassId: ac.id }, include: { grade: true }, orderBy: { attemptNo: 'asc' } }),
    ]);
    // Bài giao riêng cho một số em: bảng điểm chỉ gồm các em đó
    const students = all.filter((st) => isTargeted(ac, st.studentId));
    const questions = this.questionsOf(a);
    const qSeen: Record<string, number> = {};
    const qEarned: Record<string, number> = {};
    const rows = students.map((st) => {
      const mine = subs.filter((s) => s.studentId === st.studentId);
      const off = officialSubmission(mine);
      const inProgress = mine.some((s) => s.status === 'IN_PROGRESS');
      const r = (off?.result ?? {}) as unknown as OnlineResult & { absent?: boolean };
      if (off && r.items) {
        for (const q of questions) {
          const it = r.items[q.id];
          const v = it?.manual ?? it?.auto;
          if (v === null || v === undefined) continue;
          qSeen[q.id] = (qSeen[q.id] ?? 0) + 1;
          qEarned[q.id] = (qEarned[q.id] ?? 0) + v / q.points;
        }
      }
      return {
        ...st,
        submissionId: off?.id ?? null,
        attempts: mine.filter((s) => s.status !== 'IN_PROGRESS').length,
        inProgress,
        status: off ? off.status : inProgress ? 'IN_PROGRESS' : 'NONE',
        submittedAt: off?.submittedAt ?? null,
        isLate: off?.isLate ?? false,
        score: num(off?.grade?.score),
        autoScore: num(off?.autoScore),
        pendingManual: r.pending ?? 0,
        absent: !!r.absent,
        comment: off?.grade?.comment ?? null,
        published: off?.grade?.status === 'PUBLISHED',
      };
    });
    const scored = rows.filter((r) => r.score !== null).map((r) => r.score as number);
    const scale = Number(a.totalPoints);
    const bands = [0, 0, 0, 0]; // <5, 5–<6.5, 6.5–<8, ≥8 (quy về thang 10)
    for (const s of scored) {
      const t = (s / scale) * 10;
      bands[t >= 8 ? 3 : t >= 6.5 ? 2 : t >= 5 ? 1 : 0]++;
    }
    return {
      assignment: { id: a.id, title: a.title, mode: modeOf(a.type), totalPoints: scale },
      class: { id: ac.class.id, name: ac.class.name, dueAt: ac.dueAt, openAt: ac.openAt, allowLate: ac.allowLate, studentIds: ac.studentIds },
      rows,
      summary: {
        total: rows.length,
        submitted: rows.filter((r) => r.submissionId).length,
        scored: scored.length,
        pendingManual: rows.filter((r) => r.pendingManual > 0).length,
        published: rows.filter((r) => r.published).length,
        average: scored.length ? roundScore(scored.reduce((t, s) => t + s, 0) / scored.length) : null,
        highest: scored.length ? Math.max(...scored) : null,
        lowest: scored.length ? Math.min(...scored) : null,
        bands: { weak: bands[0], average: bands[1], good: bands[2], excellent: bands[3] },
      },
      questionStats: questions.map((q, i) => ({
        id: q.id,
        index: i,
        type: q.type,
        prompt: q.prompt.slice(0, 160),
        seen: qSeen[q.id] ?? 0,
        rate: qSeen[q.id] ? Math.round(((qEarned[q.id] ?? 0) / qSeen[q.id]) * 100) : null,
      })),
    };
  }

  /** Nhập điểm bài kiểm tra trên giấy (lưu nháp; học sinh chỉ thấy sau khi "trả bài"). */
  async saveScores(user: AuthUser, id: string, classId: string, dto: SaveScoresDto, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    if (a.type !== 'PAPER') throw new BadRequestException('Chỉ nhập điểm tay cho bài kiểm tra trên giấy. Bài trực tuyến được chấm từ bài làm.');
    const ac = await this.getAssignmentClass(user, id, classId);
    const scale = Number(a.totalPoints);
    const members = new Set((await this.roster(classId)).map((r) => r.studentId));
    const bad = dto.rows.find((r) => !members.has(r.studentId));
    if (bad) throw new BadRequestException('Có học sinh không thuộc lớp này');
    const over = dto.rows.find((r) => r.score !== null && r.score !== undefined && r.score > scale);
    if (over) throw new BadRequestException(`Điểm không được lớn hơn thang điểm ${scale}`);
    let saved = 0;
    let cleared = 0;
    await this.prisma.$transaction(async (tx) => {
      for (const r of dto.rows) {
        const score = r.score ?? null;
        const comment = r.comment?.trim() || null;
        const existing = await tx.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: r.studentId }, include: { grade: true } });
        if (score === null && !r.absent && !comment) {
          if (existing) {
            await tx.submission.delete({ where: { id: existing.id } });
            cleared++;
          }
          continue;
        }
        const published = existing?.grade?.status === 'PUBLISHED';
        const sub = existing
          ? await tx.submission.update({ where: { id: existing.id }, data: { status: published ? 'RETURNED' : 'GRADED', result: this.keepScan(existing.result, num(existing.grade?.score), score, !!r.absent) } })
          : await tx.submission.create({
              data: { assignmentId: id, assignmentClassId: ac.id, studentId: r.studentId, attemptNo: 1, status: 'GRADED', submittedAt: new Date(), result: { absent: !!r.absent } },
            });
        await tx.grade.upsert({
          where: { submissionId: sub.id },
          create: { submissionId: sub.id, score, maxScore: scale, comment, gradedById: user.id, status: 'DRAFT' },
          update: { score, maxScore: scale, comment, gradedById: user.id, gradedAt: new Date() },
        });
        saved++;
      }
      await this.audit.log({ actorId: user.id, action: 'assignment.scores', entityType: 'assignment', entityId: id, metadata: { classId, saved, cleared }, ip: meta.ip }, tx);
    });
    return { saved, cleared };
  }

  // ───────────────────────── Phiếu quét bằng camera ─────────────────────────

  private versionsOf(a: { id: string; questionData: Prisma.JsonValue; paperLayout: Prisma.JsonValue }) {
    return omrVersions(this.questionsOf(a), normalizePaperLayout(a.paperLayout, defaultPaperLayout({})), a.id);
  }

  /** Thầy cô sửa tay điểm tổng → bỏ dấu "đã quét" để sau này không bị chấm lại đè lên; vẫn giữ thống kê từng câu. */
  private keepScan(result: Prisma.JsonValue, before: number | null, after: number | null, absent: boolean): Prisma.InputJsonValue {
    const r = (result ?? {}) as unknown as OnlineResult;
    if (absent || !r.items) return { absent };
    const { scan, ...rest } = r;
    return { ...rest, ...(scan && before === after ? { scan } : {}), absent } as unknown as Prisma.InputJsonValue;
  }

  async scans(user: AuthUser, id: string, classId: string) {
    const a = await this.getOwned(user, id);
    const ac = await this.getAssignmentClass(user, id, classId);
    const [students, subs] = await Promise.all([this.roster(classId), this.prisma.submission.findMany({ where: { assignmentClassId: ac.id }, include: { grade: true } })]);
    return {
      class: { id: ac.class.id, name: ac.class.name },
      totalPoints: Number(a.totalPoints),
      rows: students
        .filter((st) => isTargeted(ac, st.studentId))
        .map((st) => {
          const s = subs.find((x) => x.studentId === st.studentId);
          const r = (s?.result ?? {}) as unknown as OnlineResult & { absent?: boolean };
          return {
            ...st,
            score: num(s?.grade?.score),
            absent: !!r.absent,
            published: s?.grade?.status === 'PUBLISHED',
            scan: r.scan ? { code: r.scan.code, answers: r.answers ?? {}, items: r.items ?? {}, pending: r.pending ?? 0, earned: r.earned ?? 0, maxRaw: r.maxRaw ?? 0 } : null,
          };
        }),
    };
  }

  /** Lưu các phiếu đã quét. Máy chủ chấm lại từ các ô đã tô, không nhận điểm do trình duyệt tính. */
  async saveScans(user: AuthUser, id: string, classId: string, dto: SaveScansDto, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    if (a.type !== 'PAPER') throw new BadRequestException('Chỉ quét phiếu cho bài kiểm tra trên giấy');
    const ac = await this.getAssignmentClass(user, id, classId);
    const members = new Set((await this.roster(classId)).filter((r) => isTargeted(ac, r.studentId)).map((r) => r.studentId));
    const versions = this.versionsOf(a);
    const jobs = dto.rows.map((r) => {
      if (!members.has(r.studentId)) throw new BadRequestException('Có học sinh không thuộc lớp này hoặc không được giao bài');
      const v = versions.find((x) => x.code === (r.code ?? null));
      if (!v) throw new BadRequestException(`Bài không có mã đề ${r.code ?? '(trống)'}`);
      return { r, v, answers: this.cleanAnswers(v.questions, r.answers) };
    });
    if (new Set(dto.rows.map((r) => r.studentId)).size !== dto.rows.length) throw new BadRequestException('Một học sinh có hai phiếu trong cùng lần lưu');
    for (const { r, v, answers } of jobs) {
      const old = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: r.studentId } });
      const prev = (old?.result ?? {}) as unknown as OnlineResult;
      const result = { answers, seed: '', items: prev.items, scan: { code: v.code } };
      const s = old ?? (await this.prisma.submission.create({ data: { assignmentId: id, assignmentClassId: ac.id, studentId: r.studentId, attemptNo: 1, status: 'SUBMITTED', submittedAt: new Date() } }));
      await this.applyGrading(s.id, v.questions, Number(a.totalPoints), result, r.manual ?? null, null, user.id);
    }
    await this.audit.log({ actorId: user.id, action: 'assignment.scan', entityType: 'assignment', entityId: id, metadata: { classId, count: jobs.length }, ip: meta.ip });
    return this.scans(user, id, classId);
  }

  /** Chi tiết một bài làm trực tuyến để chấm tay / xem lại. */
  async submissionDetail(user: AuthUser, id: string, submissionId: string) {
    const a = await this.getOwned(user, id);
    const s = await this.prisma.submission.findFirst({
      where: { id: submissionId, assignmentId: id },
      include: { grade: true, assignmentClass: { select: { classId: true } }, student: { select: { studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } },
    });
    if (!s) throw new NotFoundException('Không tìm thấy bài làm');
    await this.access.assertCanManageClass(user, s.assignmentClass.classId);
    const r = (s.result ?? {}) as unknown as OnlineResult;
    const others = await this.prisma.submission.findMany({
      where: { assignmentId: id, studentId: s.studentId, status: { not: 'IN_PROGRESS' } },
      orderBy: { attemptNo: 'asc' },
      select: { id: true, attemptNo: true, autoScore: true, submittedAt: true },
    });
    return {
      id: s.id,
      attemptNo: s.attemptNo,
      status: s.status,
      startedAt: s.startedAt,
      submittedAt: s.submittedAt,
      isLate: s.isLate,
      student: { studentCode: s.student.studentCode, fullName: s.student.user.profile?.fullName ?? '' },
      totalPoints: Number(a.totalPoints),
      questions: this.questionsOf(a),
      answers: r.answers ?? {},
      items: r.items ?? {},
      score: num(s.grade?.score),
      autoScore: num(s.autoScore),
      pending: r.pending ?? 0,
      comment: s.grade?.comment ?? null,
      published: s.grade?.status === 'PUBLISHED',
      attempts: others.map((o) => ({ ...o, autoScore: num(o.autoScore) })),
    };
  }

  async gradeSubmission(user: AuthUser, id: string, submissionId: string, dto: ManualGradeDto, meta: RequestMeta) {
    const a = await this.getOwned(user, id);
    if (a.type === 'PAPER') throw new BadRequestException('Bài trên giấy: nhập điểm ở bảng điểm');
    const s = await this.prisma.submission.findFirst({ where: { id: submissionId, assignmentId: id }, include: { assignmentClass: { select: { classId: true } } } });
    if (!s) throw new NotFoundException('Không tìm thấy bài làm');
    if (s.status === 'IN_PROGRESS') throw new BadRequestException('Học sinh chưa nộp bài');
    await this.access.assertCanManageClass(user, s.assignmentClass.classId);
    const manual: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(dto.manual ?? {})) {
      if (v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v < 0)) throw new BadRequestException('Điểm chấm tay không hợp lệ');
      manual[k] = v;
    }
    const res = await this.applyGrading(
      s.id,
      this.questionsOf(a),
      Number(a.totalPoints),
      (s.result ?? {}) as unknown as OnlineResult,
      manual,
      dto.comment === undefined ? null : dto.comment.trim(),
      user.id,
    );
    await this.audit.log({ actorId: user.id, action: 'assignment.grade', entityType: 'submission', entityId: s.id, metadata: { pending: res.pending }, ip: meta.ip });
    return this.submissionDetail(user, id, submissionId);
  }

  async exportSheet(user: AuthUser, id: string, classId: string) {
    const data = await this.sheet(user, id, classId);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TeacherOS';
    const ws = wb.addWorksheet('Bảng điểm');
    ws.mergeCells('A1:G1');
    ws.getCell('A1').value = `${data.assignment.title} — Lớp ${data.class.name}`;
    ws.getCell('A1').font = { bold: true, size: 14 };
    ws.addRow([`Thang điểm ${data.assignment.totalPoints} · Điểm TB: ${data.summary.average ?? '—'}`]);
    ws.addRow([]);
    const head = ws.addRow(['STT', 'Mã học sinh', 'Họ và tên', 'Điểm', 'Trạng thái', 'Nhận xét', 'Nộp lúc']);
    head.font = { bold: true };
    head.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE6D6' } }));
    data.rows.forEach((r, i) => {
      ws.addRow([
        r.studentNumber ?? i + 1,
        r.studentCode,
        r.fullName,
        r.score ?? (r.absent ? 'Vắng' : ''),
        r.published ? 'Đã trả bài' : r.pendingManual ? 'Chờ chấm tự luận' : r.submissionId ? 'Đã chấm' : 'Chưa có',
        r.comment ?? '',
        r.submittedAt ? r.submittedAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '',
      ]);
    });
    [6, 16, 30, 8, 18, 40, 20].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `Diem_${data.class.name}_${data.assignment.title}.xlsx`.slice(0, 120) };
  }

  // ───────────────────────── Sổ điểm theo lớp ─────────────────────────

  async gradebook(user: AuthUser, classId: string) {
    const klass = await this.access.assertCanManageClass(user, classId);
    const acs = await this.prisma.assignmentClass.findMany({
      where: { classId, assignment: { deletedAt: null, gameTemplate: null, type: { in: GRADED_TYPES }, ...(isAdmin(user) ? {} : { teacherId: user.teacherId ?? '' }) } },
      include: { assignment: { select: { id: true, title: true, type: true, assessmentKind: true, totalPoints: true, practiceId: true, paperLayout: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const inYear = await this.prisma.class.findUnique({ where: { id: classId }, select: { termId: true, academicYear: { select: { terms: { orderBy: { startDate: 'asc' } } } } } });
    // Lớp chỉ học một học kỳ thì sổ chỉ có học kỳ đó
    const terms = (inYear?.academicYear.terms ?? []).filter((t) => !inYear?.termId || t.id === inYear.termId);
    const [students, subs] = await Promise.all([
      this.roster(classId),
      this.prisma.submission.findMany({ where: { assignmentClassId: { in: acs.map((a) => a.id) } }, include: { grade: true } }),
    ]);
    const columns = acs.map((ac) => ({
      id: ac.assignment.id,
      assignmentClassId: ac.id,
      title: ac.assignment.title,
      mode: ac.assignment.type === 'SCRATCH' ? ('PRACTICE' as const) : modeOf(ac.assignment.type),
      practiceId: ac.assignment.practiceId,
      kind: (ac.assignment.assessmentKind as AssessmentKind | null) ?? 'TX',
      totalPoints: Number(ac.assignment.totalPoints),
      dueAt: ac.dueAt,
      /** Giao riêng một số em (rỗng = cả lớp) */
      studentIds: ac.studentIds,
      /** Ngày dùng để sắp thứ tự thời gian (hạn nộp, không có thì ngày giao) */
      date: ac.dueAt ?? ac.createdAt,
      termId: termOf(terms, ac.dueAt ?? ac.createdAt, termHint(ac.assignment.paperLayout))?.id ?? null,
    }));
    const rows = students.map((st) => {
      const scores = columns.map((c) => {
        const off = officialSubmission(subs.filter((s) => s.assignmentClassId === c.assignmentClassId && s.studentId === st.studentId));
        const raw = num(off?.grade?.score);
        return {
          score: raw,
          /** Quy về thang 10 để tính trung bình */
          score10: raw === null ? null : roundScore((raw / c.totalPoints) * 10),
          absent: !!(off?.result as { absent?: boolean } | null)?.absent,
          published: off?.grade?.status === 'PUBLISHED',
          /** false = bài không giao cho em này (giao riêng một số em) */
          assigned: !c.studentIds.length || c.studentIds.includes(st.studentId),
        };
      });
      return { ...st, scores, ...summarizeTerms(terms, columns, scores) };
    });
    const colAvg = columns.map((_, i) => {
      const v = rows.map((r) => r.scores[i].score).filter((x): x is number => x !== null);
      return v.length ? roundScore(v.reduce((t, x) => t + x, 0) / v.length) : null;
    });
    const current = termOf(terms, new Date())?.id ?? null;
    return { class: { id: klass.id, name: klass.name }, terms: terms.map((t) => ({ id: t.id, name: t.name, current: t.id === current })), columns, rows, columnAverages: colAvg };
  }

  async exportGradebook(user: AuthUser, classId: string) {
    const gb = await this.gradebook(user, classId);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TeacherOS';
    const fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE6D6' } } as const;
    const title = (ws: ExcelJS.Worksheet, text: string, cols: number, note: string) => {
      ws.mergeCells(1, 1, 1, Math.max(cols, 4));
      ws.getCell('A1').value = text;
      ws.getCell('A1').font = { bold: true, size: 14 };
      ws.addRow([note]);
      ws.addRow([]);
    };
    const headRow = (ws: ExcelJS.Worksheet, cells: string[]) => {
      const head = ws.addRow(cells);
      head.font = { bold: true };
      head.alignment = { wrapText: true, vertical: 'middle' };
      head.eachCell((c) => (c.fill = fill));
      ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 4 }];
      [6, 14, 28].forEach((w, k) => (ws.getColumn(k + 1).width = w));
      for (let k = 4; k <= cells.length; k++) ws.getColumn(k).width = 14;
    };
    const kindOrder: AssessmentKind[] = ['TX', 'GK', 'CK', 'OTHER'];
    // Mỗi học kỳ một trang tính; năm học chưa chia học kỳ thì một trang như cũ
    for (const t of gb.terms.length ? gb.terms : [null]) {
      const cols = gb.columns
        .map((c, k) => ({ c, k }))
        .filter(({ c }) => !t || c.termId === t.id)
        .sort((x, y) => kindOrder.indexOf(x.c.kind) - kindOrder.indexOf(y.c.kind) || x.c.date.getTime() - y.c.date.getTime());
      if (t && !cols.length) continue;
      const ws = wb.addWorksheet(t?.name ?? 'Sổ điểm');
      title(ws, `SỔ ĐIỂM — LỚP ${gb.class.name.toUpperCase()}${t ? ` — ${t.name.toUpperCase()}` : ''}`, 4 + cols.length, 'ĐTB theo Thông tư 22: (Tổng ĐĐGtx + 2×ĐĐGgk + 3×ĐĐGck) / (số ĐĐGtx + 5); điểm quy về thang 10. Dấu * là tạm tính vì chưa đủ điểm.');
      headRow(ws, ['STT', 'Mã HS', 'Họ và tên', ...cols.map(({ c }) => `${c.title} (${ASSESSMENT_KIND_LABELS[c.kind]}${c.totalPoints !== 10 ? `, /${c.totalPoints}` : ''})`), 'ĐTB']);
      gb.rows.forEach((r, n) => {
        const avg = t ? r.terms[t.id] : r.average;
        ws.addRow([r.studentNumber ?? n + 1, r.studentCode, r.fullName, ...cols.map(({ k }) => r.scores[k].score ?? (r.scores[k].absent ? 'Vắng' : '')), avg?.value == null ? '' : avg.complete ? avg.value : `${String(avg.value).replace('.', ',')}*`]);
      });
      ws.addRow(['', '', 'Điểm trung bình lớp', ...cols.map(({ k }) => gb.columnAverages[k] ?? ''), '']).font = { italic: true };
    }
    if (gb.terms.length > 1) {
      const ws = wb.addWorksheet('Cả năm');
      title(ws, `TỔNG KẾT NĂM HỌC — LỚP ${gb.class.name.toUpperCase()}`, 4 + gb.terms.length, 'ĐTB cả năm = (ĐTB học kỳ I + 2 × ĐTB học kỳ II) / 3, chỉ tính khi cả hai học kỳ đã đủ điểm.');
      headRow(ws, ['STT', 'Mã HS', 'Họ và tên', ...gb.terms.map((t) => `ĐTB ${t.name}`), 'ĐTB cả năm']);
      gb.rows.forEach((r, n) => ws.addRow([r.studentNumber ?? n + 1, r.studentCode, r.fullName, ...gb.terms.map((t) => { const v = r.terms[t.id]; return v?.value == null ? '' : v.complete ? v.value : `${String(v.value).replace('.', ',')}*`; }), r.year ?? '']));
    }
    if (!wb.worksheets.length) wb.addWorksheet('Sổ điểm').addRow(['Lớp chưa có bài nào có điểm']);
    return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `So_diem_${gb.class.name}.xlsx` };
  }

  // ───────────────────────── Học sinh ─────────────────────────

  private async studentClassIds(user: AuthUser, activeOnly = true): Promise<string[]> {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({
      where: { studentId: user.studentId, ...(activeOnly ? { status: 'ACTIVE' as const } : {}), class: { deletedAt: null } },
      select: { classId: true },
    });
    return [...new Set(ms.map((m) => m.classId))];
  }

  deadlineOf(sub: { startedAt: Date }, a: { timeLimitMinutes: number | null }, ac: { dueAt: Date | null; allowLate: boolean }): Date | null {
    const limits: number[] = [];
    if (a.timeLimitMinutes) limits.push(sub.startedAt.getTime() + a.timeLimitMinutes * 60_000);
    if (ac.dueAt && !ac.allowLate) limits.push(ac.dueAt.getTime());
    return limits.length ? new Date(Math.min(...limits)) : null;
  }

  async studentList(user: AuthUser) {
    const classIds = await this.studentClassIds(user);
    const acs = await this.prisma.assignmentClass.findMany({
      where: { classId: { in: classIds }, ...targetsStudent(user.studentId!), assignment: { ...isAssessment, type: { in: ['QUIZ', 'EXERCISE'] }, status: { in: ['PUBLISHED', 'CLOSED'] } } },
      include: { class: { select: { name: true } }, assignment: true },
      orderBy: { createdAt: 'desc' },
    });
    const subs = await this.prisma.submission.findMany({ where: { studentId: user.studentId!, assignmentClassId: { in: acs.map((a) => a.id) } }, include: { grade: true } });
    const now = new Date();
    return acs.map((ac) => {
      const a = ac.assignment;
      const mine = subs.filter((s) => s.assignmentClassId === ac.id);
      const off = officialSubmission(mine);
      const vis = this.visibility(a, ac, off?.grade?.status === 'PUBLISHED', now);
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        assessmentKind: (a.assessmentKind as AssessmentKind | null) ?? null,
        className: ac.class.name,
        classId: ac.classId,
        questionCount: this.questionsOf(a).length,
        timeLimitMinutes: a.timeLimitMinutes,
        totalPoints: Number(a.totalPoints),
        openAt: ac.openAt,
        dueAt: ac.dueAt,
        notOpenYet: !!ac.openAt && ac.openAt > now,
        overdue: !!ac.dueAt && ac.dueAt < now,
        closed: a.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate),
        maxAttempts: a.maxAttempts,
        attempts: mine.filter((s) => s.status !== 'IN_PROGRESS').length,
        inProgress: mine.some((s) => s.status === 'IN_PROGRESS'),
        score: off && vis.score ? (num(off.grade?.score) ?? num(off.autoScore)) : null,
        scoreFinal: !!off?.grade && off.grade.status === 'PUBLISHED',
        returned: off?.grade?.status === 'PUBLISHED',
      };
    });
  }

  /** Học sinh được xem gì sau khi nộp. */
  private visibility(a: { resultVisibility: string }, ac: { dueAt: Date | null }, published: boolean, now = new Date()) {
    if (published) return { score: true, review: true };
    switch (a.resultVisibility) {
      case 'FULL_IMMEDIATE':
        return { score: true, review: true };
      case 'FULL_AFTER_DUE':
        return { score: true, review: !!ac.dueAt && ac.dueAt < now };
      case 'SCORE_ONLY':
        return { score: true, review: false };
      default:
        return { score: false, review: false };
    }
  }

  async studentAccess(user: AuthUser, id: string) {
    const classIds = await this.studentClassIds(user);
    const ac = await this.prisma.assignmentClass.findFirst({
      where: { assignmentId: id, classId: { in: classIds }, ...targetsStudent(user.studentId!), assignment: { ...isAssessment, type: { in: ['QUIZ', 'EXERCISE'] }, status: { in: ['PUBLISHED', 'CLOSED'] } } },
      include: { assignment: true, class: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!ac) throw new NotFoundException('Không tìm thấy bài tập');
    return ac;
  }

  /** Nộp tự động lượt đang làm đã quá giờ (gọi khi học sinh mở lại bài). */
  private async finalizeExpired(ac: Awaited<ReturnType<AssignmentsService['studentAccess']>>, studentId: string) {
    const open = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId, status: 'IN_PROGRESS' } });
    if (!open) return;
    const deadline = this.deadlineOf(open, ac.assignment, ac);
    if (deadline && Date.now() > deadline.getTime() + GRACE_SECONDS * 1000) await this.finalize(open.id, ac, deadline);
  }

  private async finalize(submissionId: string, ac: Awaited<ReturnType<AssignmentsService['studentAccess']>>, at: Date, answers?: AnswerSheet) {
    const s = await this.prisma.submission.findUniqueOrThrow({ where: { id: submissionId } });
    const prev = (s.result ?? {}) as unknown as OnlineResult;
    const sheet = { ...prev, answers: answers ?? prev.answers ?? {} };
    const claimed = await this.prisma.submission.updateMany({
      where: { id: submissionId, status: 'IN_PROGRESS' },
      data: {
        status: 'SUBMITTED',
        submittedAt: at,
        isLate: !!ac.dueAt && at > ac.dueAt,
        durationSeconds: Math.max(0, Math.round((at.getTime() - s.startedAt.getTime()) / 1000)),
        result: sheet as unknown as Prisma.InputJsonValue,
      },
    });
    if (!claimed.count) throw new ConflictException('Bài đã được nộp trước đó');
    return this.applyGrading(submissionId, this.questionsOf(ac.assignment), Number(ac.assignment.totalPoints), sheet, null, null, null);
  }

  private cleanAnswers(questions: AssessmentQuestion[], raw: Record<string, unknown>): AnswerSheet {
    const ids = new Set(questions.map((q) => q.id));
    const out: AnswerSheet = {};
    for (const [k, v] of Object.entries(raw ?? {})) {
      if (!ids.has(k)) continue;
      const s = JSON.stringify(v ?? null);
      if (s.length > 20_000) throw new BadRequestException('Câu trả lời quá dài');
      out[k] = v as AnswerSheet[string];
    }
    return out;
  }

  async studentGet(user: AuthUser, id: string) {
    let ac = await this.studentAccess(user, id);
    await this.finalizeExpired(ac, user.studentId!);
    ac = await this.studentAccess(user, id);
    const a = ac.assignment;
    const questions = this.questionsOf(a);
    const subs = await this.prisma.submission.findMany({ where: { assignmentClassId: ac.id, studentId: user.studentId! }, include: { grade: true }, orderBy: { attemptNo: 'asc' } });
    const now = new Date();
    const open = subs.find((s) => s.status === 'IN_PROGRESS') ?? null;
    const done = subs.filter((s) => s.status !== 'IN_PROGRESS');
    const off = officialSubmission(done);
    const published = off?.grade?.status === 'PUBLISHED';
    const vis = this.visibility(a, ac, published, now);
    const last = done[done.length - 1] ?? null;
    const reviewSub = vis.review ? (off ?? last) : null;
    const closed = a.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate);

    let review = null;
    if (reviewSub) {
      const r = (reviewSub.result ?? {}) as unknown as OnlineResult;
      review = {
        attemptNo: reviewSub.attemptNo,
        questions: questions.map((q) => ({ ...q, guide: undefined, key: answerKeyText(q) })),
        answers: r.answers ?? {},
        items: r.items ?? {},
      };
    }
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      className: ac.class.name,
      options: await this.optionsOf(a.id),
      assessmentKind: (a.assessmentKind as AssessmentKind | null) ?? null,
      totalPoints: Number(a.totalPoints),
      questionCount: questions.length,
      timeLimitMinutes: a.timeLimitMinutes,
      maxAttempts: a.maxAttempts,
      openAt: ac.openAt,
      dueAt: ac.dueAt,
      allowLate: ac.allowLate,
      notOpenYet: !!ac.openAt && ac.openAt > now,
      closed,
      resultVisibility: a.resultVisibility,
      attempts: done.map((s) => {
        const r = (s.result ?? {}) as unknown as OnlineResult;
        const v = this.visibility(a, ac, s.grade?.status === 'PUBLISHED', now);
        return {
          id: s.id,
          attemptNo: s.attemptNo,
          submittedAt: s.submittedAt,
          isLate: s.isLate,
          score: v.score ? (num(s.grade?.score) ?? (r.pending ? null : num(s.autoScore))) : null,
          provisional: v.score && !!r.pending ? num(s.autoScore) : null,
          pendingManual: r.pending ?? 0,
          published: s.grade?.status === 'PUBLISHED',
          comment: s.grade?.status === 'PUBLISHED' ? s.grade.comment : null,
        };
      }),
      current: open
        ? {
            submissionId: open.id,
            startedAt: open.startedAt,
            deadline: this.deadlineOf(open, a, ac),
            questions: toPublicQuestions(questions, { shuffleQuestions: a.shuffleQuestions, shuffleOptions: a.shuffleOptions, seed: open.id }),
            answers: ((open.result ?? {}) as unknown as OnlineResult).answers ?? {},
          }
        : null,
      review,
      serverTime: now,
    };
  }

  async start(user: AuthUser, id: string, meta: RequestMeta) {
    const ac = await this.studentAccess(user, id);
    await this.finalizeExpired(ac, user.studentId!);
    const a = ac.assignment;
    const now = new Date();
    if (a.status === 'CLOSED') throw new BadRequestException('Bài đã đóng');
    if (ac.openAt && ac.openAt > now) throw new BadRequestException('Bài chưa đến giờ làm');
    if (ac.dueAt && ac.dueAt < now && !ac.allowLate) throw new BadRequestException('Đã hết hạn nộp bài');
    if (!this.questionsOf(a).length) throw new BadRequestException('Bài chưa có câu hỏi');
    const subs = await this.prisma.submission.findMany({ where: { assignmentId: id, studentId: user.studentId! }, select: { status: true, attemptNo: true } });
    if (subs.some((s) => s.status === 'IN_PROGRESS')) return this.studentGet(user, id);
    const used = subs.length;
    if (used >= a.maxAttempts) throw new BadRequestException(`Em đã làm đủ ${a.maxAttempts} lần`);
    try {
      const s = await this.prisma.submission.create({
        data: { assignmentId: id, assignmentClassId: ac.id, studentId: user.studentId!, attemptNo: Math.max(0, ...subs.map((x) => x.attemptNo)) + 1, status: 'IN_PROGRESS', startedAt: now },
      });
      await this.prisma.submission.update({ where: { id: s.id }, data: { result: { answers: {}, seed: s.id } } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return this.studentGet(user, id);
      throw err;
    }
    await this.audit.log({ actorId: user.id, action: 'assignment.start', entityType: 'assignment', entityId: id, ip: meta.ip });
    return this.studentGet(user, id);
  }

  async saveAnswers(user: AuthUser, id: string, answers: Record<string, unknown>) {
    const ac = await this.studentAccess(user, id);
    const open = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId!, status: 'IN_PROGRESS' } });
    if (!open) throw new ConflictException('Em chưa bắt đầu làm bài hoặc bài đã được nộp');
    const clean = this.cleanAnswers(this.questionsOf(ac.assignment), answers);
    const deadline = this.deadlineOf(open, ac.assignment, ac);
    if (deadline && Date.now() > deadline.getTime() + GRACE_SECONDS * 1000) {
      await this.finalize(open.id, ac, deadline, clean);
      return { saved: true, submitted: true };
    }
    const prev = (open.result ?? {}) as unknown as OnlineResult;
    await this.prisma.submission.update({ where: { id: open.id }, data: { result: { ...prev, answers: clean } as unknown as Prisma.InputJsonValue } });
    return { saved: true, submitted: false, savedAt: new Date() };
  }

  async submit(user: AuthUser, id: string, answers: Record<string, unknown>, meta: RequestMeta) {
    const ac = await this.studentAccess(user, id);
    const open = await this.prisma.submission.findFirst({ where: { assignmentClassId: ac.id, studentId: user.studentId!, status: 'IN_PROGRESS' } });
    if (!open) throw new ConflictException('Bài đã được nộp');
    const clean = this.cleanAnswers(this.questionsOf(ac.assignment), answers);
    const deadline = this.deadlineOf(open, ac.assignment, ac);
    const now = new Date();
    // Quá ân hạn: chỉ nhận câu trả lời đã lưu tự động gần nhất, không nhận phần gửi trễ.
    const tooLate = !!deadline && now.getTime() > deadline.getTime() + GRACE_SECONDS * 1000;
    const res = await this.finalize(open.id, ac, tooLate ? deadline : now, tooLate ? undefined : clean);
    await this.audit.log({ actorId: user.id, action: 'assignment.submit', entityType: 'assignment', entityId: id, metadata: { pending: res.pending }, ip: meta.ip });
    return this.studentGet(user, id);
  }

  /** "Điểm của em": mọi điểm đã được trả + điểm tự chấm được phép xem. */
  async studentGrades(user: AuthUser) {
    const classIds = await this.studentClassIds(user, false);
    const subs = await this.prisma.submission.findMany({
      where: {
        studentId: user.studentId!,
        status: { not: 'IN_PROGRESS' },
        assignmentClass: { classId: { in: classIds } },
        assignment: { deletedAt: null, gameTemplate: null, type: { in: GRADED_TYPES } },
      },
      include: {
        grade: true,
        assignment: { select: { id: true, title: true, type: true, assessmentKind: true, totalPoints: true, resultVisibility: true, practiceId: true, teacherId: true, paperLayout: true, teacher: { select: { user: { select: { profile: { select: { fullName: true } } } } } } } },
        assignmentClass: { select: { id: true, dueAt: true, createdAt: true, class: { select: { id: true, name: true } } } },
      },
    });
    const byAc = new Map<string, typeof subs>();
    for (const s of subs) byAc.set(s.assignmentClassId, [...(byAc.get(s.assignmentClassId) ?? []), s]);
    const now = new Date();
    const items = [];
    for (const list of byAc.values()) {
      const off = officialSubmission(list);
      if (!off) continue;
      const a = off.assignment;
      const published = off.grade?.status === 'PUBLISHED';
      const isOnline = a.type === 'QUIZ' || a.type === 'EXERCISE';
      const vis = isOnline ? this.visibility(a, off.assignmentClass, published, now) : { score: published, review: published };
      if (!vis.score) {
        items.push({
          assignmentId: a.id,
          title: a.title,
          mode: a.type === 'SCRATCH' ? 'PRACTICE' : modeOf(a.type),
          practiceId: a.practiceId,
          kind: (a.assessmentKind as AssessmentKind | null) ?? 'TX',
          className: off.assignmentClass.class.name,
          classId: off.assignmentClass.class.id,
          teacherId: a.teacherId,
          teacher: a.teacher.user.profile?.fullName ?? '',
          date: off.assignmentClass.dueAt ?? off.assignmentClass.createdAt,
          termId: termHint(a.paperLayout),
          totalPoints: Number(a.totalPoints),
          score: null,
          absent: false,
          final: false,
          waiting: true,
          comment: null,
          returnedAt: null,
          submittedAt: off.submittedAt,
        });
        continue;
      }
      const r = (off.result ?? {}) as { absent?: boolean; pending?: number };
      items.push({
        assignmentId: a.id,
        title: a.title,
        mode: a.type === 'SCRATCH' ? 'PRACTICE' : modeOf(a.type),
        practiceId: a.practiceId,
        kind: (a.assessmentKind as AssessmentKind | null) ?? 'TX',
        className: off.assignmentClass.class.name,
        classId: off.assignmentClass.class.id,
        teacherId: a.teacherId,
        teacher: a.teacher.user.profile?.fullName ?? '',
        /** Ngày của cột điểm trong sổ */
        date: off.assignmentClass.dueAt ?? off.assignmentClass.createdAt,
        termId: termHint(a.paperLayout),
        totalPoints: Number(a.totalPoints),
        score: num(off.grade?.score) ?? (published || r.pending ? null : num(off.autoScore)),
        absent: !!r.absent,
        final: published,
        waiting: false,
        comment: published ? (off.grade?.comment ?? null) : null,
        returnedAt: published ? off.grade?.publishedAt : null,
        submittedAt: off.submittedAt,
      });
    }
    items.sort((x, y) => new Date(y.returnedAt ?? y.submittedAt ?? 0).getTime() - new Date(x.returnedAt ?? x.submittedAt ?? 0).getTime());
    return items;
  }
}
