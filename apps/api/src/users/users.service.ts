import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { normalizeSettings, settingsOf } from '@teacheros/shared';
import { withSchoolName } from '../common/school-name';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import { AuthUser, isStudent, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../files/storage.service';
import { ChangeEmailDto, CreateTeacherDto, DeleteUserDto, UpdateMyProfileDto, UpdateSettingsDto, UpdateUserStatusDto, UsersQueryDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async list(q: UsersQueryDto) {
    const search = q.search?.trim();
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      status: q.status,
      roles: q.role ? { some: { role: { code: q.role } } } : undefined,
      OR: search
        ? [
            { email: { contains: search, mode: 'insensitive' } },
            { username: { contains: search, mode: 'insensitive' } },
            { profile: { fullName: { contains: search, mode: 'insensitive' } } },
          ]
        : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { [q.sortBy]: q.sortOrder },
        ...skipTake(q),
        select: {
          id: true,
          email: true,
          username: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          lockedUntil: true,
          mustChangePassword: true,
          profile: { select: { fullName: true, title: true } },
          roles: { select: { role: { select: { code: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(
      rows.map((u) => ({
        id: u.id,
        email: u.email,
        username: u.username,
        status: u.status,
        locked: Boolean(u.lockedUntil && u.lockedUntil > new Date()),
        mustChangePassword: u.mustChangePassword,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        fullName: u.profile?.fullName ?? null,
        title: u.profile?.title ?? null,
        roles: u.roles.map((r) => r.role.code),
      })),
      total,
      q,
    );
  }

  async createTeacher(actor: AuthUser, dto: CreateTeacherDto, meta: RequestMeta) {
    const school = await this.prisma.school.findFirst({ where: { id: dto.schoolId, deletedAt: null } });
    if (!school) throw new NotFoundException('Không tìm thấy trường');
    const exists = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' } } });
    if (exists) throw new ConflictException('Email đã được sử dụng');

    const passwordHash = await this.passwords.hash(dto.password);
    const roleCodes = dto.makeAdmin ? (['TEACHER', 'SYSTEM_ADMIN'] as const) : (['TEACHER'] as const);
    const roles = await this.prisma.role.findMany({ where: { code: { in: [...roleCodes] } } });

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          mustChangePassword: true,
          profile: { create: { fullName: dto.fullName, title: 'Giáo viên Tin học' } },
          roles: { create: roles.map((r) => ({ roleId: r.id })) },
          teacher: { create: { schoolId: school.id } },
        },
      });
      await this.audit.log(
        { actorId: actor.id, action: 'user.create_teacher', entityType: 'user', entityId: created.id, metadata: { roles: [...roleCodes] }, ip: meta.ip },
        tx,
      );
      return created;
    });
    return this.auth.getSessionUser(user.id);
  }

  async setStatus(actor: AuthUser, userId: string, dto: UpdateUserStatusDto, meta: RequestMeta) {
    if (actor.id === userId && dto.status !== 'ACTIVE') {
      throw new BadRequestException('Không thể tự ngừng kích hoạt tài khoản của chính mình');
    }
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: dto.status, ...(dto.status === 'ACTIVE' ? { lockedUntil: null, failedLoginCount: 0 } : {}) },
      });
      if (dto.status !== 'ACTIVE') {
        await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      const action = user.status === 'PENDING' ? (dto.status === 'ACTIVE' ? 'user.approve' : 'user.reject') : 'user.set_status';
      await this.audit.log({ actorId: actor.id, action, entityType: 'user', entityId: userId, metadata: { from: user.status, status: dto.status }, ip: meta.ip }, tx);
    });
    return { id: userId, status: dto.status };
  }

  // ───────────────────────── Xoá vĩnh viễn tài khoản ─────────────────────────

  /** Phạm vi xoá: lớp chỉ do giáo viên này phụ trách, học sinh chỉ học ở các lớp đó. */
  private async deletionScope(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: { select: { fullName: true } }, roles: { include: { role: true } }, teacher: { select: { id: true } }, student: { select: { id: true } } },
    });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    const teacherId = user.teacher?.id ?? null;
    let soleClasses: { id: string; name: string; students: number }[] = [];
    let sharedClasses = 0;
    let classStudentIds: string[] = [];
    if (teacherId) {
      const links = await this.prisma.teacherClass.findMany({
        where: { teacherId },
        include: { class: { select: { id: true, name: true, _count: { select: { teachers: true, members: true } } } } },
      });
      soleClasses = links.filter((l) => l.class._count.teachers === 1).map((l) => ({ id: l.class.id, name: l.class.name, students: l.class._count.members }));
      sharedClasses = links.length - soleClasses.length;
      const soleIds = soleClasses.map((c) => c.id);
      if (soleIds.length) {
        // học sinh không còn học lớp nào khác ngoài các lớp sẽ bị xoá
        const members = await this.prisma.classMember.findMany({ where: { classId: { in: soleIds } }, select: { studentId: true }, distinct: ['studentId'] });
        const ids = members.map((m) => m.studentId);
        const elsewhere = await this.prisma.classMember.findMany({ where: { studentId: { in: ids }, classId: { notIn: soleIds } }, select: { studentId: true }, distinct: ['studentId'] });
        const keep = new Set(elsewhere.map((e) => e.studentId));
        classStudentIds = ids.filter((id) => !keep.has(id));
      }
    }
    const [assignments, questions, lessonPlans, practices, resources, files, submissions, attendance] = await Promise.all([
      teacherId ? this.prisma.assignment.count({ where: { teacherId } }) : 0,
      teacherId ? this.prisma.question.count({ where: { ownerTeacherId: teacherId } }) : 0,
      teacherId ? this.prisma.lessonPlan.count({ where: { teacherId } }) : 0,
      teacherId ? this.prisma.practiceExercise.count({ where: { ownerTeacherId: teacherId } }) : 0,
      this.prisma.resource.count({ where: { ownerId: userId } }),
      this.prisma.fileObject.count({ where: { ownerId: userId } }),
      user.student ? this.prisma.submission.count({ where: { studentId: user.student.id } }) : 0,
      user.student ? this.prisma.attendanceRecord.count({ where: { studentId: user.student.id } }) : 0,
    ]);
    return { user, teacherId, soleClasses, sharedClasses, classStudentIds, counts: { assignments, questions, lessonPlans, practices, resources, files, submissions, attendance } };
  }

  private async assertDeletable(actor: AuthUser, userId: string) {
    if (actor.id === userId) throw new BadRequestException('Không thể tự xoá tài khoản của chính mình');
    const s = await this.deletionScope(userId);
    if (s.user.roles.some((r) => r.role.code === 'SYSTEM_ADMIN')) {
      const admins = await this.prisma.user.count({ where: { id: { not: userId }, deletedAt: null, status: 'ACTIVE', roles: { some: { role: { code: 'SYSTEM_ADMIN' } } } } });
      if (admins === 0) throw new BadRequestException('Đây là tài khoản quản trị cuối cùng — không thể xoá');
    }
    return s;
  }

  async deletionPreview(actor: AuthUser, userId: string) {
    const s = await this.assertDeletable(actor, userId);
    return {
      id: s.user.id,
      fullName: s.user.profile?.fullName ?? null,
      login: s.user.email ?? s.user.username,
      roles: s.user.roles.map((r) => r.role.code),
      soleClasses: s.soleClasses,
      sharedClasses: s.sharedClasses,
      classOnlyStudents: s.classStudentIds.length,
      counts: s.counts,
    };
  }

  /**
   * Xoá VĨNH VIỄN tài khoản và toàn bộ dữ liệu gắn với nó (CSDL tự xoá dây chuyền), kèm các file đã tải lên.
   * Giáo viên: tuỳ chọn xoá luôn các lớp chỉ mình phụ trách và tài khoản học sinh chỉ học ở các lớp đó.
   */
  async deleteUser(actor: AuthUser, userId: string, dto: DeleteUserDto, meta: RequestMeta) {
    const s = await this.assertDeletable(actor, userId);
    const login = (s.user.email ?? s.user.username ?? '').toLowerCase();
    if (!login || dto.confirm.trim().toLowerCase() !== login) throw new BadRequestException('Gõ đúng email / tên đăng nhập của tài khoản để xác nhận xoá');

    const classIds = dto.deleteClasses ? s.soleClasses.map((c) => c.id) : [];
    const students = dto.deleteClasses && dto.deleteStudents ? await this.prisma.student.findMany({ where: { id: { in: s.classStudentIds } }, select: { userId: true } }) : [];
    const userIds = [userId, ...students.map((x) => x.userId)];
    const files = await this.prisma.fileObject.findMany({ where: { ownerId: { in: userIds } }, select: { id: true } });

    await this.prisma.$transaction(async (tx) => {
      if (classIds.length) await tx.class.deleteMany({ where: { id: { in: classIds } } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
      await this.audit.log(
        {
          actorId: actor.id,
          action: 'user.delete',
          entityType: 'user',
          entityId: userId,
          metadata: { login, roles: s.user.roles.map((r) => r.role.code), classes: classIds.length, students: students.length, ...s.counts, files: files.length },
          ip: meta.ip,
        },
        tx,
      );
    });
    // File trên đĩa: xoá sau khi CSDL đã xoá xong (lỗi đĩa không làm hỏng giao dịch)
    for (const f of files) await this.storage.remove(f.id).catch(() => undefined);
    return { deleted: userIds.length, classes: classIds.length, files: files.length };
  }

  /** Đổi email đăng nhập của chính mình (giáo viên/quản trị). Bắt buộc xác nhận mật khẩu hiện tại. */
  async changeMyEmail(actor: AuthUser, dto: ChangeEmailDto, meta: RequestMeta) {
    if (!actor.roles.some((r) => r === 'TEACHER' || r === 'SYSTEM_ADMIN' || r === 'OFFICE')) {
      throw new ForbiddenException('Học sinh đăng nhập bằng mã học sinh, không dùng email');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.id } });
    if (!(await this.passwords.verify(user.passwordHash, dto.currentPassword))) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }
    if (user.email?.toLowerCase() === dto.email) return this.auth.getSessionUser(actor.id);
    const taken = await this.prisma.user.findFirst({ where: { email: { equals: dto.email, mode: 'insensitive' }, id: { not: actor.id } }, select: { id: true } });
    if (taken) throw new ConflictException('Email này đã được dùng cho tài khoản khác');

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: actor.id }, data: { email: dto.email } });
      // Không ghi địa chỉ email vào nhật ký (hạn chế dữ liệu cá nhân trong log)
      await this.audit.log({ actorId: actor.id, action: 'user.change_email', entityType: 'user', entityId: actor.id, ip: meta.ip }, tx);
    });
    return this.auth.getSessionUser(actor.id);
  }

  async mySettings(actor: AuthUser) {
    const p = await this.prisma.profile.findUnique({ where: { userId: actor.id }, select: { preferences: true, phone: true } });
    return { settings: settingsOf(p?.preferences), phone: p?.phone ?? '' };
  }

  async updateMySettings(actor: AuthUser, { phone, ...dto }: UpdateSettingsDto) {
    // Học sinh chỉ chỉnh được giờ yên lặng
    const patch = actor.teacherId ? dto : { quiet: dto.quiet };
    const given = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    const p = await this.prisma.profile.findUnique({ where: { userId: actor.id }, select: { preferences: true } });
    if (!p) throw new NotFoundException('Không tìm thấy hồ sơ');
    const prefs = (p.preferences ?? {}) as Prisma.JsonObject;
    const settings = normalizeSettings({ ...settingsOf(prefs), ...given });
    await this.prisma.profile.update({
      where: { userId: actor.id },
      data: { preferences: { ...prefs, settings } as unknown as Prisma.InputJsonValue, ...(phone !== undefined && actor.teacherId ? { phone: phone.trim() || null } : {}) },
    });
    return this.mySettings(actor);
  }

  async updateMyProfile(actor: AuthUser, dto: UpdateMyProfileDto) {
    // Học sinh chỉ được đổi tên hiển thị; họ tên chính thức do giáo viên quản lý.
    const data: Prisma.ProfileUpdateInput = isStudent(actor) && actor.roles.length === 1
      ? { displayName: dto.displayName }
      : { fullName: dto.fullName, displayName: dto.displayName, title: dto.title, bio: dto.bio, phone: dto.phone };
    const profile = await this.prisma.profile.findUnique({ where: { userId: actor.id } });
    if (dto.schoolName !== undefined && actor.teacherId) data.preferences = withSchoolName(profile?.preferences, dto.schoolName);
    if (profile) {
      await this.prisma.profile.update({ where: { userId: actor.id }, data });
    } else {
      await this.prisma.profile.create({
        data: { userId: actor.id, fullName: dto.fullName ?? 'Người dùng', displayName: dto.displayName, title: dto.title, bio: dto.bio, phone: dto.phone },
      });
    }
    return this.auth.getSessionUser(actor.id);
  }
}
