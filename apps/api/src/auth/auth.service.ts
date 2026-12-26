import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { RoleCode } from '@prisma/client';
import { settingsOf, type AuthResponse, type RegistrationInfo, type SessionUser } from '@teacheros/shared';
import { schoolNameOf } from '../common/school-name';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types/auth-user';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { MailService } from './mail.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

const INVALID_CREDENTIALS = 'Thông tin đăng nhập không đúng';
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export interface IssuedSession extends AuthResponse {
  refreshToken: string;
  refreshExpiresAt: Date;
}

type LoginKind = 'teacher' | 'student' | 'admin' | 'staff';

const ALLOWED_ROLES: Record<LoginKind, RoleCode[]> = { teacher: ['TEACHER'], student: ['STUDENT'], admin: ['SYSTEM_ADMIN'], staff: ['OFFICE'] };

/** So sánh chuỗi bí mật không lộ thời gian (băm trước để cùng độ dài). */
function secretEquals(a: string, b: string): boolean {
  const h = (s: string) => createHash('sha256').update(s, 'utf8').digest();
  return timingSafeEqual(h(a), h(b));
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  // ───────────────────────── Đăng nhập ─────────────────────────

  loginTeacher(email: string, password: string, meta: RequestMeta): Promise<IssuedSession> {
    return this.login('teacher', { email: email.toLowerCase() }, password, meta);
  }

  loginStudent(studentCode: string, password: string, meta: RequestMeta): Promise<IssuedSession> {
    return this.login('student', { username: studentCode.toUpperCase() }, password, meta);
  }

  /** Nhân viên nhà trường (giáo vụ) */
  loginStaff(email: string, password: string, meta: RequestMeta): Promise<IssuedSession> {
    return this.login('staff', { email: email.toLowerCase() }, password, meta);
  }

  /** Cổng đăng nhập riêng của quản trị: chỉ tài khoản có vai trò SYSTEM_ADMIN. */
  loginAdmin(email: string, password: string, meta: RequestMeta): Promise<IssuedSession> {
    return this.login('admin', { email: email.toLowerCase() }, password, meta);
  }

  // ───────────────────────── Tạo tài khoản quản trị ─────────────────────────

  adminRegistrationEnabled(): boolean {
    return !!this.config.adminSetupKey;
  }

  /**
   * Tạo tài khoản quản trị — bắt buộc đúng ADMIN_SETUP_KEY (chỉ người giữ máy chủ biết).
   * Email đã có tài khoản: phải nhập đúng mật khẩu của tài khoản đó → được thêm vai trò quản trị (và kích hoạt nếu đang chờ duyệt).
   */
  async registerAdmin(dto: { fullName: string; email: string; password: string; setupKey: string }, meta: RequestMeta): Promise<IssuedSession> {
    const key = this.config.adminSetupKey;
    if (!key) throw new ForbiddenException('Chức năng tạo quản trị đang tắt. Đặt ADMIN_SETUP_KEY trong apps/api/.env rồi khởi động lại máy chủ.');
    if (!secretEquals(dto.setupKey, key)) {
      await this.audit.log({ actorId: null, action: 'auth.admin_register_denied', entityType: 'user', metadata: { email: dto.email.toLowerCase() }, ip: meta.ip });
      throw new UnauthorizedException('Mã thiết lập không đúng');
    }
    const email = dto.email.toLowerCase();
    const adminRole = await this.prisma.role.findUnique({ where: { code: 'SYSTEM_ADMIN' } });
    if (!adminRole) throw new ServiceUnavailableException('Hệ thống chưa được khởi tạo. Chạy "npm run db:seed" trước.');

    const existing = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null }, include: { roles: true } });
    let userId: string;
    let upgraded = false;
    if (existing) {
      if (!(await this.passwords.verify(existing.passwordHash, dto.password))) {
        throw new ConflictException('Email này đã có tài khoản. Nhập đúng mật khẩu của tài khoản đó để cấp quyền quản trị, hoặc dùng email khác.');
      }
      if (existing.status === 'INACTIVE' || existing.status === 'LOCKED') throw new ForbiddenException('Tài khoản này đang bị khoá hoặc ngừng kích hoạt. Liên hệ quản trị khác để mở lại.');
      await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          status: existing.status === 'PENDING' ? 'ACTIVE' : existing.status,
          failedLoginCount: 0,
          lockedUntil: null,
          ...(existing.roles.some((r) => r.roleId === adminRole.id) ? {} : { roles: { create: { roleId: adminRole.id } } }),
        },
      });
      userId = existing.id;
      upgraded = true;
    } else {
      const user = await this.prisma.user.create({
        data: {
          email,
          passwordHash: await this.passwords.hash(dto.password),
          status: 'ACTIVE',
          passwordChangedAt: new Date(),
          profile: { create: { fullName: dto.fullName, title: 'Quản trị hệ thống' } },
          roles: { create: { roleId: adminRole.id } },
        },
      });
      userId = user.id;
    }
    await this.audit.log({ actorId: userId, action: 'auth.admin_register', entityType: 'user', entityId: userId, metadata: { upgraded }, ip: meta.ip });
    await this.prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
    return this.issueSession(userId, meta);
  }

  private async login(
    kind: LoginKind,
    where: { email: string } | { username: string },
    password: string,
    meta: RequestMeta,
  ): Promise<IssuedSession> {
    const allowed = ALLOWED_ROLES[kind];
    const user = await this.prisma.user.findFirst({
      where: { ...where, deletedAt: null },
      include: { roles: { include: { role: true } } },
    });

    // Không có tài khoản, hoặc sai cổng đăng nhập → vẫn tốn thời gian hash như bình thường.
    if (!user || !user.roles.some((r) => allowed.includes(r.role.code))) {
      await this.passwords.verifyAgainstDummy(password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
      throw new HttpException(
        `Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ${minutes} phút.`,
        HttpStatus.LOCKED,
      );
    }

    const ok = await this.passwords.verify(user.passwordHash, password);
    if (!ok) {
      await this.registerFailedLogin(user.id, user.failedLoginCount, meta);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (user.status === 'PENDING') {
      throw new ForbiddenException('Tài khoản đang chờ quản trị duyệt. Thầy/cô sẽ đăng nhập được sau khi được duyệt.');
    }
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException(
        kind === 'student'
          ? 'Tài khoản đã ngừng kích hoạt. Em hãy liên hệ giáo viên.'
          : 'Tài khoản đã ngừng kích hoạt. Liên hệ quản trị hệ thống.',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
    });
    await this.audit.log({ actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, metadata: { kind }, ip: meta.ip });
    return this.issueSession(user.id, meta);
  }

  // ───────────────────────── Giáo viên tự đăng ký ─────────────────────────

  async registrationInfo(): Promise<RegistrationInfo> {
    const requiresApproval = this.config.registrationRequiresApproval;
    if (!this.config.registrationEnabled) return { enabled: false, firstAccount: false, requiresApproval };
    return { enabled: true, firstAccount: (await this.countTeachers(this.prisma)) === 0, requiresApproval };
  }

  private countTeachers(db: Tx | PrismaService): Promise<number> {
    return db.user.count({ where: { deletedAt: null, roles: { some: { role: { code: { in: ['TEACHER', 'SYSTEM_ADMIN'] } } } } } });
  }

  /**
   * Tài khoản giáo viên ĐẦU TIÊN của hệ thống → Giáo viên + Quản trị.
   * Các tài khoản sau → chỉ vai trò Giáo viên (chỉ thấy lớp mình tạo/được phân công).
   * Luôn ở trạng thái PENDING cho tới khi quản trị duyệt, chưa đăng nhập được.
   */
  async registerTeacher(dto: { fullName: string; email: string; password: string }, meta: RequestMeta): Promise<IssuedSession | { pending: true }> {
    if (!this.config.registrationEnabled) throw new ForbiddenException('Hệ thống đang tắt chức năng tự đăng ký. Liên hệ quản trị để được cấp tài khoản.');
    const email = dto.email.toLowerCase();
    const passwordHash = await this.passwords.hash(dto.password);

    const result = await this.prisma.$transaction(async (tx) => {
      // Khóa tuần tự hóa: hai người đăng ký cùng lúc không thể cùng trở thành "tài khoản đầu tiên".
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('teacheros:teacher_registration'))`;
      const exists = await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } });
      if (exists) throw new ConflictException('Email này đã được đăng ký. Thầy/cô hãy đăng nhập hoặc dùng "Quên mật khẩu".');

      const school = await tx.school.findFirst({ where: { deletedAt: null }, orderBy: { createdAt: 'asc' } });
      if (!school) throw new ServiceUnavailableException('Hệ thống chưa được khởi tạo (chưa có trường). Chạy "npm run db:seed" trước.');

      const first = (await this.countTeachers(tx)) === 0;
      const pending = !first && this.config.registrationRequiresApproval;
      const roleCodes: RoleCode[] = first ? ['TEACHER', 'SYSTEM_ADMIN'] : ['TEACHER'];
      const roles = await tx.role.findMany({ where: { code: { in: roleCodes } } });
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          status: pending ? 'PENDING' : 'ACTIVE',
          passwordChangedAt: new Date(),
          profile: { create: { fullName: dto.fullName, title: 'Giáo viên Tin học' } },
          roles: { create: roles.map((r) => ({ roleId: r.id })) },
          teacher: { create: { schoolId: school.id } },
        },
      });
      await this.audit.log(
        { actorId: user.id, action: 'auth.register', entityType: 'user', entityId: user.id, metadata: { roles: roleCodes, pending }, ip: meta.ip },
        tx,
      );
      return { userId: user.id, pending };
    });

    if (result.pending) return { pending: true };
    await this.prisma.user.update({ where: { id: result.userId }, data: { lastLoginAt: new Date() } });
    return this.issueSession(result.userId, meta);
  }

  /** Tăng bộ đếm sai; đạt ngưỡng → khóa tạm và đặt lại bộ đếm. */
  async registerFailedLogin(userId: string, currentCount: number, meta: RequestMeta): Promise<void> {
    const next = currentCount + 1;
    const lock = next >= this.config.loginMaxFailedAttempts;
    await this.prisma.user.update({
      where: { id: userId },
      data: lock
        ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + this.config.loginLockMinutes * 60000) }
        : { failedLoginCount: next },
    });
    if (lock) {
      await this.audit.log({ actorId: null, action: 'auth.locked', entityType: 'user', entityId: userId, ip: meta.ip });
    }
  }

  // ───────────────────────── Phiên & refresh token ─────────────────────────

  async issueSession(userId: string, meta: RequestMeta, familyId: string = randomUUID()): Promise<IssuedSession> {
    const { token, hash } = this.tokens.generateOpaqueToken();
    const refreshExpiresAt = new Date(Date.now() + this.tokens.refreshTtlMs);
    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: hash, familyId, expiresAt: refreshExpiresAt, userAgent: meta.userAgent, ipAddress: meta.ip },
    });
    return {
      accessToken: await this.tokens.signAccess(userId),
      expiresIn: this.tokens.accessTtlSeconds,
      user: await this.getSessionUser(userId),
      refreshToken: token,
      refreshExpiresAt,
    };
  }

  /**
   * Xoay vòng refresh token. Token đã thu hồi mà bị dùng lại → khả năng bị đánh cắp:
   * thu hồi toàn bộ family và buộc đăng nhập lại.
   */
  async refresh(rawToken: string | undefined, meta: RequestMeta): Promise<IssuedSession> {
    if (!rawToken) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash: TokenService.hash(rawToken) } });
    if (!record) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');

    const now = new Date();
    if (record.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: record.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      await this.audit.log({
        actorId: record.userId,
        action: 'auth.refresh_reuse_detected',
        entityType: 'user',
        entityId: record.userId,
        ip: meta.ip,
      });
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
    }
    if (record.expiresAt <= now) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');

    const user = await this.prisma.user.findFirst({ where: { id: record.userId, deletedAt: null }, select: { status: true } });
    if (!user || user.status !== 'ACTIVE') {
      await this.prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: now } });
      throw new UnauthorizedException('Tài khoản không còn hoạt động');
    }

    const { token, hash } = this.tokens.generateOpaqueToken();
    const refreshExpiresAt = new Date(Date.now() + this.tokens.refreshTtlMs);
    await this.prisma.$transaction(async (tx) => {
      // Điều kiện revokedAt: null bảo đảm chỉ một request đồng thời xoay vòng thành công.
      const revoked = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count !== 1) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
      const created = await tx.refreshToken.create({
        data: {
          userId: record.userId,
          tokenHash: hash,
          familyId: record.familyId,
          expiresAt: refreshExpiresAt,
          userAgent: meta.userAgent,
          ipAddress: meta.ip,
        },
      });
      await tx.refreshToken.update({ where: { id: record.id }, data: { replacedById: created.id } });
    });

    return {
      accessToken: await this.tokens.signAccess(record.userId),
      expiresIn: this.tokens.accessTtlSeconds,
      user: await this.getSessionUser(record.userId),
      refreshToken: token,
      refreshExpiresAt,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: TokenService.hash(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Các thiết bị đang đăng nhập. Mỗi lần đăng nhập là một family; token còn hiệu lực là lần dùng gần nhất. */
  async listSessions(userId: string, rawToken: string | undefined) {
    const active = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      distinct: ['familyId'],
      take: 50,
      select: { familyId: true, tokenHash: true, userAgent: true, createdAt: true },
    });
    const hash = rawToken ? TokenService.hash(rawToken) : null;
    return active
      .map((s) => ({ id: s.familyId, current: s.tokenHash === hash, userAgent: s.userAgent, lastUsedAt: s.createdAt }))
      .sort((a, b) => Number(b.current) - Number(a.current));
  }

  async revokeSession(userId: string, familyId: string): Promise<void> {
    const r = await this.prisma.refreshToken.updateMany({ where: { userId, familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (!r.count) throw new NotFoundException('Thiết bị này đã đăng xuất rồi');
  }

  /** Đăng xuất mọi thiết bị trừ máy đang dùng. */
  async revokeOtherSessions(userId: string, rawToken: string | undefined): Promise<{ count: number }> {
    const mine = rawToken ? await this.prisma.refreshToken.findFirst({ where: { tokenHash: TokenService.hash(rawToken), userId }, select: { familyId: true } }) : null;
    if (!mine) throw new BadRequestException('Không nhận ra máy đang dùng. Hãy tải lại trang rồi thử lại.');
    const others = await this.prisma.refreshToken.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() }, familyId: { not: mine.familyId } }, distinct: ['familyId'], select: { familyId: true } });
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null, familyId: { not: mine.familyId } }, data: { revokedAt: new Date() } });
    return { count: others.length };
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  // ───────────────────────── Mật khẩu ─────────────────────────

  async changePassword(userId: string, currentPassword: string, newPassword: string, meta: RequestMeta): Promise<IssuedSession> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.passwords.verify(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException('Mật khẩu hiện tại không đúng');
    }
    if (currentPassword === newPassword) {
      throw new HttpException('Mật khẩu mới phải khác mật khẩu hiện tại', HttpStatus.BAD_REQUEST);
    }
    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ actorId: userId, action: 'auth.change_password', entityType: 'user', entityId: userId, ip: meta.ip });
    // Phiên mới cho thiết bị hiện tại; các thiết bị khác bị đăng xuất.
    return this.issueSession(userId, meta);
  }

  /** Luôn kết thúc "thành công" để không lộ email nào có tài khoản. Chỉ áp dụng cho giáo viên/quản trị. */
  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null, status: 'ACTIVE' },
      select: { id: true, email: true },
    });
    if (!user?.email) return;
    // Chống gửi thư liên tục: mỗi tài khoản tối đa 1 thư / 2 phút (im lặng, không báo lỗi).
    const recent = await this.prisma.passwordResetToken.findFirst({ where: { userId: user.id, createdAt: { gt: new Date(Date.now() - 2 * 60_000) } }, select: { id: true } });
    if (recent) return;

    const { token, hash } = this.tokens.generateOpaqueToken();
    await this.prisma.$transaction([
      // Vô hiệu các link cũ chưa dùng
      this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hash, expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
      }),
    ]);
    await this.audit.log({ actorId: null, action: 'auth.forgot_password', entityType: 'user', entityId: user.id, ip: meta.ip });
    const url = `${this.config.webOrigin}/reset-password?token=${encodeURIComponent(token)}`;
    await this.mail.sendPasswordReset(user.email, url);
  }

  async resetPassword(rawToken: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: TokenService.hash(rawToken) } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new HttpException('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', HttpStatus.BAD_REQUEST);
    }
    const passwordHash = await this.passwords.hash(newPassword);
    const now = new Date();
    // Đánh dấu đã dùng một cách nguyên tử: hai yêu cầu đồng thời với cùng token chỉ một yêu cầu thành công.
    const consumed = await this.prisma.passwordResetToken.updateMany({ where: { id: record.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (consumed.count !== 1) throw new HttpException('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', HttpStatus.BAD_REQUEST);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, passwordChangedAt: now, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null },
      }),
      this.prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now } }),
    ]);
    await this.audit.log({ actorId: record.userId, action: 'auth.reset_password', entityType: 'user', entityId: record.userId, ip: meta.ip });
  }

  // ───────────────────────── Hồ sơ phiên ─────────────────────────

  async getSessionUser(userId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        profile: true,
        roles: { include: { role: true } },
        teacher: { select: { id: true, schoolId: true, deletedAt: true } },
        student: { select: { id: true, schoolId: true, deletedAt: true } },
        officeStaff: { select: { schoolId: true } },
      },
    });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    const teacher = user.teacher && !user.teacher.deletedAt ? user.teacher : null;
    const student = user.student && !user.student.deletedAt ? user.student : null;
    const settings = settingsOf(user.profile?.preferences);
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      roles: user.roles.map((r) => r.role.code),
      mustChangePassword: user.mustChangePassword,
      fullName: user.profile?.fullName ?? user.email ?? user.username ?? '',
      displayName: user.profile?.displayName ?? null,
      title: user.profile?.title ?? null,
      schoolName: teacher ? schoolNameOf(user.profile?.preferences) : '',
      ...(teacher ? { startPage: settings.startPage, hiddenNav: settings.hiddenNav } : {}),
      avatarUrl: user.profile?.avatarUrl ?? null,
      teacherId: teacher?.id ?? null,
      studentId: student?.id ?? null,
      schoolId: teacher?.schoolId ?? student?.schoolId ?? user.officeStaff?.schoolId ?? null,
    };
  }
}
