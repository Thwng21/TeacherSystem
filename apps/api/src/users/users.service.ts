import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import { AuthUser, isStudent, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { ChangeEmailDto, CreateTeacherDto, UpdateMyProfileDto, UpdateUserStatusDto, UsersQueryDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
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

  /** Đổi email đăng nhập của chính mình (giáo viên/quản trị). Bắt buộc xác nhận mật khẩu hiện tại. */
  async changeMyEmail(actor: AuthUser, dto: ChangeEmailDto, meta: RequestMeta) {
    if (!actor.roles.some((r) => r === 'TEACHER' || r === 'SYSTEM_ADMIN')) {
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

  async updateMyProfile(actor: AuthUser, dto: UpdateMyProfileDto) {
    // Học sinh chỉ được đổi tên hiển thị; họ tên chính thức do giáo viên quản lý.
    const data: Prisma.ProfileUpdateInput = isStudent(actor) && actor.roles.length === 1
      ? { displayName: dto.displayName }
      : { fullName: dto.fullName, displayName: dto.displayName, title: dto.title, bio: dto.bio, phone: dto.phone };
    const profile = await this.prisma.profile.findUnique({ where: { userId: actor.id } });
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
