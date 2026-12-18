import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuditQueryDto } from '../audit/dto/audit-query.dto';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAssignmentKind, AdminContentQueryDto } from './admin.dto';
import { MaintenanceService } from './maintenance.service';

const TEACHER_ROLE = { roles: { some: { role: { code: { in: ['TEACHER', 'SYSTEM_ADMIN'] as ('TEACHER' | 'SYSTEM_ADMIN')[] } } } } };

/** Đề & bài kiểm tra / trò chơi / bài thực hành — cùng nằm trong bảng assignments. */
const KIND_WHERE: Record<AdminAssignmentKind, Prisma.AssignmentWhereInput> = {
  exam: { gameTemplate: null, type: { in: ['QUIZ', 'EXERCISE', 'PAPER'] } },
  game: { gameTemplate: { not: null } },
  scratch: { gameTemplate: null, type: 'SCRATCH' },
};

const TEACHER_SELECT = { select: { id: true, user: { select: { email: true, username: true, profile: { select: { fullName: true } } } } } } as const;
type TeacherRow = { id: string; user: { email: string | null; username: string | null; profile: { fullName: string } | null } };
const teacherOf = (t: TeacherRow) => ({ id: t.id, name: t.user.profile?.fullName ?? t.user.email ?? t.user.username ?? '—', login: t.user.email ?? t.user.username });

const titleSearch = (s?: string) => (s?.trim() ? { contains: s.trim(), mode: 'insensitive' as const } : undefined);

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly maintenance: MaintenanceService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  // ───────────────────────── Tổng quan & dung lượng ─────────────────────────

  /** Đếm nội dung toàn hệ thống + dung lượng database theo từng bảng. */
  async stats() {
    const live = { deletedAt: null };
    // Một transaction = một kết nối. Supabase (session pooler) chỉ cho ~15 kết nối cho cả hệ thống,
    // chạy song song cả chục truy vấn ở đây từng làm lỗi EMAXCONNSESSION.
    const deletedWhere = { deletedAt: { not: null } };
    const [teachers, students, classes, exams, games, scratch, lessonPlans, resources, files, submissions, auditLogs, delAsg, delPlans, delClasses, db, tables] =
      await this.prisma.$transaction([
      this.prisma.teacher.count({ where: { ...live, user: { deletedAt: null } } }),
      this.prisma.student.count({ where: { ...live, user: { deletedAt: null } } }),
      this.prisma.class.count({ where: live }),
      this.prisma.assignment.count({ where: { ...live, ...KIND_WHERE.exam } }),
      this.prisma.assignment.count({ where: { ...live, ...KIND_WHERE.game } }),
      this.prisma.assignment.count({ where: { ...live, ...KIND_WHERE.scratch } }),
      this.prisma.lessonPlan.count({ where: live }),
      this.prisma.resource.count({ where: live }),
      this.prisma.fileObject.aggregate({ _count: true, _sum: { sizeBytes: true } }),
      this.prisma.submission.count(),
      this.prisma.auditLog.count(),
      this.prisma.assignment.count({ where: deletedWhere }),
      this.prisma.lessonPlan.count({ where: deletedWhere }),
      this.prisma.class.count({ where: deletedWhere }),
      this.prisma.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS bytes`,
      this.prisma.$queryRaw<{ name: string; bytes: bigint; rows: bigint }[]>`
        SELECT c.relname AS name, pg_total_relation_size(c.oid)::bigint AS bytes, GREATEST(c.reltuples, 0)::bigint AS rows
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r' AND n.nspname = 'public' AND c.relname <> '_prisma_migrations'
        ORDER BY 2 DESC LIMIT 15`,
    ]);
    const deleted = [delAsg, delPlans, delClasses];

    return {
      counts: {
        teachers,
        students,
        classes,
        exams,
        games,
        scratch,
        lessonPlans,
        resources,
        files: files._count,
        submissions,
        auditLogs,
      },
      deleted: { assignments: deleted[0], lessonPlans: deleted[1], classes: deleted[2] },
      fileBytes: files._sum.sizeBytes ?? 0,
      database: {
        bytes: Number(db[0]?.bytes ?? 0),
        tables: tables.map((t) => ({ name: t.name, bytes: Number(t.bytes), rows: Number(t.rows) })),
      },
      maintenance: { auditRetentionDays: this.maintenance.retentionDays, last: this.maintenance.last },
    };
  }

  /** Dọn ngay: nhật ký cũ, phiên đăng nhập hết hạn. */
  async cleanupNow(actor: AuthUser, meta: RequestMeta) {
    const result = await this.maintenance.cleanup();
    await this.audit.log({ actorId: actor.id, action: 'admin.cleanup', entityType: 'system', metadata: { ...result }, ip: meta.ip });
    return result;
  }

  /** Danh sách giáo viên (Teacher.id) cho ô lọc. */
  async teacherOptions() {
    const rows = await this.prisma.teacher.findMany({
      where: { deletedAt: null, user: { deletedAt: null } },
      ...TEACHER_SELECT,
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
    return rows.map(teacherOf);
  }

  // ───────────────────────── Đề, trò chơi, bài thực hành ─────────────────────────

  async assignments(q: AdminContentQueryDto) {
    const where: Prisma.AssignmentWhereInput = {
      deletedAt: null,
      ...(q.kind ? KIND_WHERE[q.kind] : {}),
      teacherId: q.teacherId,
      title: titleSearch(q.search),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.assignment.findMany({
        where,
        orderBy: { updatedAt: q.sortOrder },
        ...skipTake(q),
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          gameTemplate: true,
          assessmentKind: true,
          createdAt: true,
          updatedAt: true,
          teacher: TEACHER_SELECT,
          classes: { select: { class: { select: { name: true, deletedAt: true } } } },
          _count: { select: { submissions: true } },
        },
      }),
      this.prisma.assignment.count({ where }),
    ]);
    const counts = await this.questionCounts(rows.map((r) => r.id));
    return paginate(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        status: r.status,
        kind: (r.gameTemplate ? 'game' : r.type === 'SCRATCH' ? 'scratch' : 'exam') as AdminAssignmentKind,
        gameTemplate: r.gameTemplate,
        assessmentKind: r.assessmentKind,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        teacher: teacherOf(r.teacher),
        classes: r.classes.filter((c) => !c.class.deletedAt).map((c) => c.class.name),
        questions: counts.get(r.id) ?? 0,
        submissions: r._count.submissions,
      })),
      total,
      q,
    );
  }

  /** Đếm câu hỏi bằng SQL — không tải cả cột JSON (đề có thể tới 1000 câu). */
  private async questionCounts(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.prisma.$queryRaw<{ id: string; n: number }[]>`
      SELECT id::text AS id, CASE WHEN jsonb_typeof(questions) = 'array' THEN jsonb_array_length(questions) ELSE 0 END::int AS n
      FROM assignments WHERE id = ANY(${ids}::uuid[])`;
    return new Map(rows.map((r) => [r.id, Number(r.n)]));
  }

  /** Xem nhanh một đề: thông tin chung + tóm tắt từng câu. */
  async assignment(id: string) {
    const a = await this.prisma.assignment.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        gameTemplate: true,
        assessmentKind: true,
        totalPoints: true,
        timeLimitMinutes: true,
        createdAt: true,
        updatedAt: true,
        publishedAt: true,
        questionData: true,
        teacher: TEACHER_SELECT,
        classes: { select: { dueAt: true, class: { select: { name: true, deletedAt: true } } } },
        _count: { select: { submissions: true } },
      },
    });
    if (!a) throw new NotFoundException('Không tìm thấy đề / bài này');
    const raw = Array.isArray(a.questionData) ? (a.questionData as Record<string, unknown>[]) : [];
    const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 240) : '');
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      type: a.type,
      status: a.status,
      gameTemplate: a.gameTemplate,
      assessmentKind: a.assessmentKind,
      totalPoints: Number(a.totalPoints),
      timeLimitMinutes: a.timeLimitMinutes,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      publishedAt: a.publishedAt,
      teacher: teacherOf(a.teacher),
      classes: a.classes.filter((c) => !c.class.deletedAt).map((c) => ({ name: c.class.name, dueAt: c.dueAt })),
      submissions: a._count.submissions,
      questionCount: raw.length,
      questions: raw.slice(0, 300).map((q) => ({
        type: typeof q.type === 'string' ? q.type : '',
        prompt: text(q.prompt),
        points: typeof q.points === 'number' ? q.points : null,
        section: text(q.section) || null,
      })),
    };
  }

  async removeAssignment(actor: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.prisma.assignment.findFirst({ where: { id, deletedAt: null }, select: { id: true, title: true, teacherId: true } });
    if (!a) throw new NotFoundException('Không tìm thấy đề / bài này');
    await this.prisma.assignment.update({ where: { id }, data: { deletedAt: new Date(), status: 'CLOSED' } });
    await this.audit.log({ actorId: actor.id, action: 'admin.assignment.delete', entityType: 'assignment', entityId: id, metadata: { title: a.title, teacherId: a.teacherId }, ip: meta.ip });
  }

  // ───────────────────────── Lớp học ─────────────────────────

  async classes(q: AdminContentQueryDto) {
    const where: Prisma.ClassWhereInput = {
      deletedAt: null,
      name: titleSearch(q.search),
      teachers: q.teacherId ? { some: { teacherId: q.teacherId, unassignedAt: null } } : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.class.findMany({
        where,
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
        ...skipTake(q),
        select: {
          id: true,
          name: true,
          gradeLevel: true,
          code: true,
          createdAt: true,
          academicYear: { select: { name: true, isCurrent: true } },
          term: { select: { name: true } },
          teachers: { where: { unassignedAt: null }, select: { teacher: TEACHER_SELECT } },
          _count: { select: { members: { where: { status: 'ACTIVE' } }, assignments: true } },
        },
      }),
      this.prisma.class.count({ where }),
    ]);
    return paginate(
      rows.map((c) => ({
        id: c.id,
        name: c.name,
        gradeLevel: c.gradeLevel,
        code: c.code,
        createdAt: c.createdAt,
        year: c.academicYear.name,
        isCurrentYear: c.academicYear.isCurrent,
        term: c.term?.name ?? null,
        teachers: c.teachers.map((t) => teacherOf(t.teacher)),
        students: c._count.members,
        assignments: c._count.assignments,
      })),
      total,
      q,
    );
  }

  async removeClass(actor: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.prisma.class.findFirst({ where: { id, deletedAt: null }, select: { id: true, name: true } });
    if (!c) throw new NotFoundException('Không tìm thấy lớp này');
    await this.prisma.class.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log({ actorId: actor.id, action: 'admin.class.delete', entityType: 'class', entityId: id, metadata: { name: c.name }, ip: meta.ip });
  }

  // ───────────────────────── Giáo án ─────────────────────────

  async lessonPlans(q: AdminContentQueryDto) {
    const where: Prisma.LessonPlanWhereInput = { deletedAt: null, teacherId: q.teacherId, title: titleSearch(q.search) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.lessonPlan.findMany({
        where,
        orderBy: { updatedAt: q.sortOrder },
        ...skipTake(q),
        select: {
          id: true,
          title: true,
          subject: true,
          gradeLevel: true,
          status: true,
          version: true,
          createdAt: true,
          updatedAt: true,
          teacher: TEACHER_SELECT,
          _count: { select: { activities: true } },
        },
      }),
      this.prisma.lessonPlan.count({ where }),
    ]);
    return paginate(
      rows.map((p) => ({
        id: p.id,
        title: p.title,
        subject: p.subject,
        gradeLevel: p.gradeLevel,
        status: p.status,
        version: p.version,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        teacher: teacherOf(p.teacher),
        activities: p._count.activities,
      })),
      total,
      q,
    );
  }

  async removeLessonPlan(actor: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.lessonPlan.findFirst({ where: { id, deletedAt: null }, select: { id: true, title: true, teacherId: true } });
    if (!p) throw new NotFoundException('Không tìm thấy giáo án này');
    await this.prisma.lessonPlan.update({ where: { id }, data: { deletedAt: new Date(), status: 'ARCHIVED' } });
    await this.audit.log({ actorId: actor.id, action: 'admin.lesson_plan.delete', entityType: 'lesson_plan', entityId: id, metadata: { title: p.title, teacherId: p.teacherId }, ip: meta.ip });
  }

  /** Số liệu tổng quan cho trang quản trị — đếm trực tiếp từ database, không ước lượng. */
  async overview() {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const [teachersActive, pendingCount, studentsActive, studentsNeverLoggedIn, classesCurrent, lockedNow, loginsWeek, currentYears, pending] =
      await Promise.all([
        this.prisma.user.count({ where: { deletedAt: null, status: 'ACTIVE', ...TEACHER_ROLE } }),
        this.prisma.user.count({ where: { deletedAt: null, status: 'PENDING' } }),
        this.prisma.student.count({ where: { deletedAt: null, user: { status: 'ACTIVE', deletedAt: null } } }),
        this.prisma.student.count({ where: { deletedAt: null, user: { status: 'ACTIVE', deletedAt: null, lastLoginAt: null } } }),
        this.prisma.class.count({ where: { deletedAt: null, academicYear: { isCurrent: true } } }),
        this.prisma.user.count({ where: { deletedAt: null, lockedUntil: { gt: now } } }),
        // Nhật ký chỉ giữ AUDIT_RETENTION_DAYS ngày → đếm người đã đăng nhập trong 7 ngày theo lastLoginAt.
        this.prisma.user.count({ where: { deletedAt: null, lastLoginAt: { gte: weekAgo } } }),
        this.prisma.academicYear.findMany({
          where: { isCurrent: true },
          select: { id: true, name: true, school: { select: { name: true, code: true } } },
        }),
        this.prisma.user.findMany({
          where: { deletedAt: null, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
          take: 50,
          select: { id: true, email: true, createdAt: true, profile: { select: { fullName: true } } },
        }),
      ]);

    const recent = await this.audit.list(Object.assign(new AuditQueryDto(), { page: 1, pageSize: 8, sortOrder: 'desc' as const }));

    return {
      registration: { enabled: this.config.registrationEnabled, requiresApproval: this.config.registrationRequiresApproval },
      counts: { teachersActive, pending: pendingCount, studentsActive, studentsNeverLoggedIn, classesCurrent, lockedNow, loginsWeek },
      currentYears: currentYears.map((y) => ({ id: y.id, name: y.name, school: y.school.name, schoolCode: y.school.code })),
      pending: pending.map((u) => ({ id: u.id, email: u.email, fullName: u.profile?.fullName ?? null, createdAt: u.createdAt })),
      recentActivity: recent.items,
    };
  }
}
