import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import { AuthUser, isAdmin, isOffice, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { ClassStudentsQueryDto, StudentInputDto } from '../students/dto/students.dto';
import { generateClassCode } from '../students/student-code';
import { StudentsService } from '../students/students.service';
import { AssignTeacherDto, ClassesQueryDto, CreateClassDto, IssueCredentialsDto, UpdateClassDto } from './dto/classes.dto';
import { buildRosterExport, buildRosterTemplate, parseRosterWorkbook } from './roster-excel';

const toDate = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
  ) {}

  // ───────────────────────── Lớp ─────────────────────────

  async list(actor: AuthUser, q: ClassesQueryDto) {
    const classIds = await this.access.manageableClassIds(actor);
    const search = q.search?.trim();
    const where: Prisma.ClassWhereInput = {
      deletedAt: null,
      id: classIds ? { in: classIds } : undefined,
      academicYearId: q.academicYearId,
      gradeLevel: q.gradeLevel,
      name: search ? { contains: search, mode: 'insensitive' } : undefined,
      // Lọc theo học kỳ: lớp của đúng học kỳ đó + lớp học cả năm
      OR: q.termId ? [{ termId: q.termId }, { termId: null }] : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.class.findMany({
        where,
        orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
        ...skipTake(q),
        include: {
          academicYear: { select: { id: true, name: true, isCurrent: true } },
          term: { select: { id: true, name: true, order: true } },
          _count: { select: { members: { where: { status: 'ACTIVE' } } } },
          teachers: {
            where: { unassignedAt: null },
            include: { teacher: { include: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } } },
          },
        },
      }),
      this.prisma.class.count({ where }),
    ]);
    return paginate(rows.map((c) => this.toView(c)), total, q);
  }

  private toView(c: Prisma.ClassGetPayload<{
    include: {
      academicYear: { select: { id: true; name: true; isCurrent: true } };
      term: { select: { id: true; name: true; order: true } };
      _count: { select: { members: true } };
      teachers: { include: { teacher: { include: { user: { select: { profile: { select: { fullName: true; displayName: true } } } } } } } };
    };
  }>) {
    return {
      id: c.id,
      name: c.name,
      gradeLevel: c.gradeLevel,
      code: c.code,
      room: c.room,
      description: c.description,
      academicYear: c.academicYear,
      term: c.term,
      studentCount: c._count.members,
      teachers: c.teachers.map((t) => ({
        id: t.id,
        teacherId: t.teacherId,
        role: t.role,
        subject: t.subject,
        name: t.teacher.user.profile?.displayName ?? t.teacher.user.profile?.fullName ?? '',
      })),
      createdAt: c.createdAt,
    };
  }

  async get(actor: AuthUser, id: string) {
    await this.access.assertCanManageClass(actor, id);
    const c = await this.prisma.class.findUniqueOrThrow({
      where: { id },
      include: {
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        term: { select: { id: true, name: true, order: true } },
        _count: { select: { members: { where: { status: 'ACTIVE' } } } },
        teachers: {
          where: { unassignedAt: null },
          include: { teacher: { include: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } } },
        },
      },
    });
    const accountStats = await this.prisma.classMember.findMany({
      where: { classId: id, status: 'ACTIVE' },
      select: { student: { select: { user: { select: { status: true, lastLoginAt: true } } } } },
    });
    return {
      ...this.toView(c),
      accounts: {
        neverLoggedIn: accountStats.filter((m) => !m.student.user.lastLoginAt).length,
        inactive: accountStats.filter((m) => m.student.user.status !== 'ACTIVE').length,
      },
    };
  }

  async create(actor: AuthUser, dto: CreateClassDto, meta: RequestMeta) {
    if (!isAdmin(actor) && !actor.teacherId && !isOffice(actor)) throw new ForbiddenException('Chỉ giáo viên, giáo vụ hoặc quản trị được tạo lớp');
    const year = await this.prisma.academicYear.findUnique({ where: { id: dto.academicYearId } });
    if (!year) throw new NotFoundException('Không tìm thấy năm học');
    if (!isAdmin(actor) && year.schoolId !== actor.schoolId) throw new ForbiddenException('Năm học không thuộc trường của thầy/cô');

    const term = await this.resolveTerm(year.id, dto.termId);
    const scope = term ? `${term.name} năm học ${year.name}` : `năm học ${year.name}`;
    const dup = await this.prisma.class.findFirst({ where: { academicYearId: year.id, termId: term?.id ?? null, name: { equals: dto.name, mode: 'insensitive' }, deletedAt: null } });
    if (dup) throw new ConflictException(`Lớp "${dto.name}" đã có trong ${scope}`);

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const created = await tx.class.create({
            data: {
              schoolId: year.schoolId,
              academicYearId: year.id,
              termId: term?.id ?? null,
              name: dto.name,
              gradeLevel: dto.gradeLevel,
              room: dto.room,
              description: dto.description,
              code: generateClassCode(randomInt),
              // Giáo viên tạo lớp → tự động là giáo viên bộ môn của lớp
              teachers: actor.teacherId ? { create: { teacherId: actor.teacherId, role: 'SUBJECT_TEACHER' } } : undefined,
            },
          });
          await this.audit.log({ actorId: actor.id, action: 'class.create', entityType: 'class', entityId: created.id, metadata: { name: created.name }, ip: meta.ip }, tx);
          return created;
        });
      } catch (err) {
        // Trùng mã lớp ngẫu nhiên (rất hiếm) → thử mã khác
        const target = (err as Prisma.PrismaClientKnownRequestError).meta?.target;
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && String(target).includes('code')) continue;
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictException(`Lớp "${dto.name}" đã có trong ${scope}`);
        }
        throw err;
      }
    }
    throw new ConflictException('Không sinh được mã lớp, vui lòng thử lại');
  }

  /** Học kỳ phải thuộc đúng năm học của lớp. null/undefined = cả năm. */
  private async resolveTerm(academicYearId: string, termId: string | null | undefined) {
    if (!termId) return null;
    const term = await this.prisma.term.findFirst({ where: { id: termId, academicYearId } });
    if (!term) throw new BadRequestException('Học kỳ không thuộc năm học đã chọn');
    return term;
  }

  async update(actor: AuthUser, id: string, dto: UpdateClassDto, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    const termChanged = dto.termId !== undefined && (dto.termId ?? null) !== klass.termId;
    const nextTermId = termChanged ? ((await this.resolveTerm(klass.academicYearId, dto.termId))?.id ?? null) : klass.termId;
    const nextName = dto.name ?? klass.name;
    if (nextName !== klass.name || termChanged) {
      const dup = await this.prisma.class.findFirst({
        where: { academicYearId: klass.academicYearId, termId: nextTermId, name: { equals: nextName, mode: 'insensitive' }, deletedAt: null, NOT: { id } },
      });
      if (dup) throw new ConflictException(`Lớp "${nextName}" đã có trong học kỳ/năm học này`);
    }
    await this.prisma.class.update({ where: { id }, data: { ...dto, termId: nextTermId } });
    await this.audit.log({ actorId: actor.id, action: 'class.update', entityType: 'class', entityId: id, metadata: { fields: Object.keys(dto) }, ip: meta.ip });
    return this.get(actor, id);
  }

  async remove(actor: AuthUser, id: string, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    // Soft delete: giữ lịch sử học tập. Ràng buộc trùng tên chỉ áp dụng cho lớp chưa xóa (partial unique index),
    // nên tên lớp tự được giải phóng để tạo lại.
    await this.prisma.class.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log({ actorId: actor.id, action: 'class.delete', entityType: 'class', entityId: id, metadata: { name: klass.name }, ip: meta.ip });
  }

  // ───────────────────────── Học sinh trong lớp ─────────────────────────

  async roster(actor: AuthUser, id: string, q: ClassStudentsQueryDto) {
    await this.access.assertCanManageClass(actor, id);
    return this.students.roster(id, q.status, q.search);
  }

  async addStudent(actor: AuthUser, id: string, dto: StudentInputDto, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    return this.students.addToClass(
      actor,
      klass,
      [{ fullName: dto.fullName, dateOfBirth: dto.dateOfBirth ? toDate(dto.dateOfBirth) : null, gender: dto.gender ?? null, studentCode: dto.studentCode ?? null, contact: dto.contact ?? null }],
      meta,
    );
  }

  async importStudents(actor: AuthUser, id: string, file: Express.Multer.File | undefined, dryRun: boolean, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    if (!file) throw new BadRequestException('Chưa chọn file');
    if (!/\.xlsx$/i.test(file.originalname)) throw new BadRequestException('Chỉ nhận file Excel .xlsx');

    const parsed = await parseRosterWorkbook(file.buffer);
    const preview = {
      totalRows: parsed.rows.length + parsed.errors.filter((e) => e.row > 0).length,
      validRows: parsed.rows.map((r) => ({
        row: r.row,
        fullName: r.fullName,
        dateOfBirth: r.dateOfBirth ? r.dateOfBirth.toISOString().slice(0, 10) : null,
        gender: r.gender,
        studentCode: r.studentCode,
        hasPassword: !!r.password,
        guardians: r.contact?.guardians ?? [],
      })),
      errors: parsed.errors,
    };
    if (dryRun) return { dryRun: true, ...preview, result: null };
    if (parsed.errors.length) {
      // Toàn bộ hoặc không gì cả — tránh lớp bị nhập dở dang
      throw new BadRequestException({ message: 'File còn lỗi, chưa nhập học sinh nào', errors: parsed.errors });
    }
    const result = await this.students.addToClass(actor, klass, parsed.rows, meta);
    return { dryRun: false, ...preview, result };
  }

  async template(actor: AuthUser, id: string) {
    const klass = await this.access.assertCanManageClass(actor, id);
    return { buffer: await buildRosterTemplate(klass.name), filename: `mau-danh-sach-${klass.name}.xlsx` };
  }

  async export(actor: AuthUser, id: string, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    const rows = await this.students.roster(id, 'ACTIVE');
    const buffer = await buildRosterExport(`Danh sách lớp ${klass.name} — Năm học ${klass.academicYear.name}`, rows);
    await this.audit.log({ actorId: actor.id, action: 'class.export_roster', entityType: 'class', entityId: id, metadata: { count: rows.length }, ip: meta.ip });
    return { buffer, filename: `danh-sach-${klass.name}-${klass.academicYear.name}.xlsx` };
  }

  /** Cấp (lại) mật khẩu tạm hàng loạt — dùng khi phát tài khoản cho cả lớp. */
  async issueCredentials(actor: AuthUser, id: string, dto: IssueCredentialsDto, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    const members = await this.prisma.classMember.findMany({
      where: {
        classId: id,
        status: 'ACTIVE',
        studentId: dto.studentIds?.length ? { in: dto.studentIds } : undefined,
        student: {
          deletedAt: null,
          user: { status: 'ACTIVE', ...(dto.onlyNeverLoggedIn !== false && !dto.studentIds?.length ? { lastLoginAt: null } : {}) },
        },
      },
      include: { student: { include: { user: { select: { id: true, profile: { select: { fullName: true } } } } } } },
    });
    if (dto.studentIds?.length && members.length !== new Set(dto.studentIds).size) {
      throw new BadRequestException('Có học sinh không thuộc lớp hoặc tài khoản đang ngừng kích hoạt');
    }
    if (members.length === 0) return { credentials: [] };
    const credentials = await this.students.issueTemporaryPasswords(
      actor,
      members.map((m) => ({
        id: m.studentId,
        userId: m.student.user.id,
        studentCode: m.student.studentCode,
        fullName: m.student.user.profile?.fullName ?? '',
        className: klass.name,
      })),
      meta,
      'class.issue_credentials',
    );
    return { credentials };
  }

  // ───────────────────────── Phân công giáo viên ─────────────────────────

  async assignTeacher(actor: AuthUser, id: string, dto: AssignTeacherDto, meta: RequestMeta) {
    const klass = await this.access.assertCanManageClass(actor, id);
    const teacher = await this.prisma.teacher.findFirst({ where: { id: dto.teacherId, deletedAt: null } });
    if (!teacher) throw new NotFoundException('Không tìm thấy giáo viên');
    if (teacher.schoolId !== klass.schoolId) throw new BadRequestException('Giáo viên không thuộc trường của lớp');

    const existing = await this.prisma.teacherClass.findUnique({
      where: { teacherId_classId_role: { teacherId: dto.teacherId, classId: id, role: dto.role } },
    });
    if (existing && !existing.unassignedAt) throw new ConflictException('Giáo viên đã được phân công vai trò này');
    const assignment = existing
      ? await this.prisma.teacherClass.update({ where: { id: existing.id }, data: { unassignedAt: null, assignedAt: new Date() } })
      : await this.prisma.teacherClass.create({ data: { teacherId: dto.teacherId, classId: id, role: dto.role } });
    await this.audit.log({ actorId: actor.id, action: 'class.assign_teacher', entityType: 'class', entityId: id, metadata: { teacherId: dto.teacherId, role: dto.role }, ip: meta.ip });
    return assignment;
  }

  async unassignTeacher(actor: AuthUser, id: string, teacherClassId: string, meta: RequestMeta) {
    await this.access.assertCanManageClass(actor, id);
    const assignment = await this.prisma.teacherClass.findFirst({ where: { id: teacherClassId, classId: id, unassignedAt: null } });
    if (!assignment) throw new NotFoundException('Không tìm thấy phân công');
    await this.prisma.teacherClass.update({ where: { id: teacherClassId }, data: { unassignedAt: new Date() } });
    await this.audit.log({ actorId: actor.id, action: 'class.unassign_teacher', entityType: 'class', entityId: id, metadata: { teacherId: assignment.teacherId }, ip: meta.ip });
  }
}
