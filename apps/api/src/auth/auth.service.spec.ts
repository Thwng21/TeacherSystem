import { ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { loadConfig } from '../config/app-config';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

/**
 * Unit test nghiệp vụ xác thực với Prisma giả lập (jest.fn). Luồng chạy trên DB thật
 * nằm ở test/auth.e2e-spec.ts.
 */
const config = loadConfig({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://x:y@localhost:5432/z',
  JWT_ACCESS_SECRET: 'x'.repeat(40),
  LOGIN_MAX_FAILED_ATTEMPTS: '3',
  LOGIN_LOCK_MINUTES: '15',
});

function makePrisma() {
  const prisma = {
    user: { findFirst: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    refreshToken: { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    passwordResetToken: { findFirst: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === 'function' ? (arg as (tx: unknown) => unknown)(prisma) : Promise.all(arg as Promise<unknown>[]),
  );
  return prisma;
}

describe('AuthService', () => {
  const passwords = new PasswordService();
  const tokens = new TokenService(new JwtService(), config);
  const audit = { log: jest.fn() };
  const mail = { sendPasswordReset: jest.fn() };
  const meta = { ip: '127.0.0.1', userAgent: 'jest' };
  let prisma: ReturnType<typeof makePrisma>;
  let service: AuthService;
  let hash: string;

  beforeAll(async () => {
    hash = await passwords.hash('MatKhau123');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = makePrisma();
    service = new AuthService(prisma as never, passwords, tokens, audit as never, mail as never, config);
    jest.spyOn(service, 'getSessionUser').mockResolvedValue({ id: 'u1' } as never);
  });

  const teacherUser = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    email: 'thay@example.edu.vn',
    passwordHash: hash,
    status: 'ACTIVE',
    failedLoginCount: 0,
    lockedUntil: null,
    roles: [{ role: { code: 'TEACHER' } }],
    ...over,
  });

  it('logs a teacher in, resets counters and stores only the refresh token hash', async () => {
    prisma.user.findFirst.mockResolvedValue(teacherUser({ failedLoginCount: 2 }));
    const session = await service.loginTeacher('THAY@example.edu.vn', 'MatKhau123', meta);

    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ email: 'thay@example.edu.vn' }) }));
    expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ failedLoginCount: 0, lockedUntil: null }) }));
    const stored = prisma.refreshToken.create.mock.calls[0][0].data;
    expect(stored.tokenHash).toBe(TokenService.hash(session.refreshToken));
    expect(stored.tokenHash).not.toBe(session.refreshToken);
    expect(session.accessToken.split('.')).toHaveLength(3);
  });

  it('rejects unknown accounts with the generic message', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.loginTeacher('x@y.vn', 'abc', meta)).rejects.toThrow('Thông tin đăng nhập không đúng');
  });

  it('does not let a student account use the teacher login', async () => {
    prisma.user.findFirst.mockResolvedValue(teacherUser({ roles: [{ role: { code: 'STUDENT' } }] }));
    await expect(service.loginTeacher('thay@example.edu.vn', 'MatKhau123', meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('counts failed attempts and locks at the threshold', async () => {
    prisma.user.findFirst.mockResolvedValue(teacherUser({ failedLoginCount: 1 }));
    await expect(service.loginTeacher('thay@example.edu.vn', 'sai', meta)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.update).toHaveBeenLastCalledWith({ where: { id: 'u1' }, data: { failedLoginCount: 2 } });

    prisma.user.findFirst.mockResolvedValue(teacherUser({ failedLoginCount: 2 }));
    await expect(service.loginTeacher('thay@example.edu.vn', 'sai', meta)).rejects.toBeInstanceOf(UnauthorizedException);
    const data = prisma.user.update.mock.calls.at(-1)[0].data;
    expect(data.failedLoginCount).toBe(0);
    expect(data.lockedUntil.getTime()).toBeGreaterThan(Date.now() + 14 * 60000);
  });

  it('refuses login while locked, even with the right password', async () => {
    prisma.user.findFirst.mockResolvedValue(teacherUser({ lockedUntil: new Date(Date.now() + 5 * 60000) }));
    const err = await service.loginTeacher('thay@example.edu.vn', 'MatKhau123', meta).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(423);
  });

  it('refuses deactivated accounts only after a correct password', async () => {
    prisma.user.findFirst.mockResolvedValue(teacherUser({ status: 'INACTIVE' }));
    await expect(service.loginTeacher('thay@example.edu.vn', 'MatKhau123', meta)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.loginTeacher('thay@example.edu.vn', 'sai', meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rotates a valid refresh token', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', familyId: 'f1', revokedAt: null, expiresAt: new Date(Date.now() + 60000) });
    prisma.user.findFirst.mockResolvedValue({ status: 'ACTIVE' });
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prisma.refreshToken.create.mockResolvedValue({ id: 'r2' });

    const session = await service.refresh('old-token', meta);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'r1', revokedAt: null } }));
    expect(prisma.refreshToken.create.mock.calls[0][0].data.familyId).toBe('f1');
    expect(prisma.refreshToken.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { replacedById: 'r2' } });
    expect(session.refreshToken).not.toBe('old-token');
  });

  it('revokes the whole family when a rotated token is reused', async () => {
    prisma.refreshToken.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', familyId: 'f1', revokedAt: new Date(), expiresAt: new Date(Date.now() + 60000) });
    await expect(service.refresh('stolen', meta)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({ where: { familyId: 'f1', revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.refresh_reuse_detected' }));
  });

  it('rejects expired refresh tokens and missing cookies', async () => {
    await expect(service.refresh(undefined, meta)).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.refreshToken.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', familyId: 'f1', revokedAt: null, expiresAt: new Date(Date.now() - 1) });
    await expect(service.refresh('t', meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('forgot-password is silent for unknown emails', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(service.forgotPassword('ai@do.vn', meta)).resolves.toBeUndefined();
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('reset-password rejects used or expired tokens', async () => {
    prisma.passwordResetToken.findUnique.mockResolvedValue({ id: 'p', userId: 'u1', usedAt: new Date(), expiresAt: new Date(Date.now() + 1000) });
    await expect(service.resetPassword('t'.repeat(64), 'MoiMoi123', meta)).rejects.toBeInstanceOf(HttpException);
    prisma.passwordResetToken.findUnique.mockResolvedValue({ id: 'p', userId: 'u1', usedAt: null, expiresAt: new Date(Date.now() - 1000) });
    await expect(service.resetPassword('t'.repeat(64), 'MoiMoi123', meta)).rejects.toBeInstanceOf(HttpException);
  });

  it('forgot-password sends at most one email per account every 2 minutes, silently', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'u1', email: 'thay@example.edu.vn' });
    prisma.passwordResetToken.findFirst.mockResolvedValue({ id: 'recent' });
    await service.forgotPassword('thay@example.edu.vn', meta);
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    prisma.passwordResetToken.findFirst.mockResolvedValue(null);
    await service.forgotPassword('thay@example.edu.vn', meta);
    expect(mail.sendPasswordReset).toHaveBeenCalledTimes(1);
  });

  describe('đăng ký giáo viên', () => {
    const run = async (teachers: number) => {
      // Đặt false trong môi trường cũng không bỏ qua được bước duyệt
      const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://x:y@localhost:5432/z', JWT_ACCESS_SECRET: 'x'.repeat(40), REGISTRATION_REQUIRES_APPROVAL: 'false' });
      const create = jest.fn().mockResolvedValue({ id: 'u9' });
      const p = Object.assign(makePrisma(), {
        $executeRaw: jest.fn(),
        school: { findFirst: jest.fn().mockResolvedValue({ id: 's1' }) },
        role: { findMany: jest.fn().mockResolvedValue([{ id: 'r1' }]) },
      });
      Object.assign(p.user, { create, count: jest.fn().mockResolvedValue(teachers) });
      p.user.findFirst.mockResolvedValue(null);
      const svc = new AuthService(p as never, passwords, tokens, audit as never, mail as never, cfg);
      jest.spyOn(svc, 'getSessionUser').mockResolvedValue({ id: 'u9' } as never);
      const res = await svc.registerTeacher({ fullName: 'Cô Mới', email: 'moi@example.edu.vn', password: 'MatKhau123' }, meta);
      return { res, p, status: create.mock.calls[0][0].data.status };
    };

    it('tài khoản mới phải chờ quản trị duyệt, không được cấp phiên', async () => {
      const { res, p, status } = await run(1);
      expect(res).toEqual({ pending: true });
      expect(status).toBe('PENDING');
      expect(p.refreshToken.create).not.toHaveBeenCalled();
    });

    it('tài khoản đầu tiên của hệ thống dùng được ngay', async () => {
      const { res, status } = await run(0);
      expect(status).toBe('ACTIVE');
      expect(res).toHaveProperty('accessToken');
    });

    it('chờ duyệt thì đúng mật khẩu cũng không vào được', async () => {
      prisma.user.findFirst.mockResolvedValue(teacherUser({ status: 'PENDING' }));
      await expect(service.loginTeacher('thay@example.edu.vn', 'MatKhau123', meta)).rejects.toThrow('chờ quản trị duyệt');
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });
  });

  describe('admin portal', () => {
    const keyed = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://x:y@localhost:5432/z', JWT_ACCESS_SECRET: 'x'.repeat(40), ADMIN_SETUP_KEY: 'k'.repeat(24) });
    const admin = () => {
      const p = makePrisma() as ReturnType<typeof makePrisma> & { role: { findUnique: jest.Mock }; user: { create: jest.Mock } };
      p.role = { findUnique: jest.fn().mockResolvedValue({ id: 'r-admin' }) };
      p.user.create = jest.fn().mockResolvedValue({ id: 'new' });
      const svc = new AuthService(p as never, passwords, tokens, audit as never, mail as never, keyed);
      jest.spyOn(svc, 'getSessionUser').mockResolvedValue({ id: 'u1' } as never);
      return { p, svc };
    };
    const dto = { fullName: 'Quan Tri', email: 'Admin@Example.edu.vn', password: 'MatKhau123', setupKey: 'k'.repeat(24) };

    it('admin login accepts only SYSTEM_ADMIN; teacher login rejects admin-only accounts', async () => {
      prisma.user.findFirst.mockResolvedValue(teacherUser());
      await expect(service.loginAdmin('thay@example.edu.vn', 'MatKhau123', meta)).rejects.toBeInstanceOf(UnauthorizedException);
      prisma.user.findFirst.mockResolvedValue(teacherUser({ roles: [{ role: { code: 'SYSTEM_ADMIN' } }] }));
      await expect(service.loginTeacher('thay@example.edu.vn', 'MatKhau123', meta)).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(service.loginAdmin('thay@example.edu.vn', 'MatKhau123', meta)).resolves.toMatchObject({ refreshToken: expect.any(String) });
    });

    it('is disabled without ADMIN_SETUP_KEY and rejects a wrong key', async () => {
      expect(service.adminRegistrationEnabled()).toBe(false);
      await expect(service.registerAdmin(dto, meta)).rejects.toBeInstanceOf(ForbiddenException);
      const { p, svc } = admin();
      await expect(svc.registerAdmin({ ...dto, setupKey: 'sai' }, meta)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(p.user.create).not.toHaveBeenCalled();
    });

    it('creates an admin-only account with the right key', async () => {
      const { p, svc } = admin();
      p.user.findFirst.mockResolvedValue(null);
      await svc.registerAdmin(dto, meta);
      expect(p.user.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ email: 'admin@example.edu.vn', status: 'ACTIVE', roles: { create: { roleId: 'r-admin' } } }) }),
      );
    });

    it('upgrades an existing account only with its correct password', async () => {
      const { p, svc } = admin();
      p.user.findFirst.mockResolvedValue({ ...teacherUser({ status: 'PENDING' }), roles: [{ roleId: 'r-teacher' }] });
      await expect(svc.registerAdmin({ ...dto, password: 'SaiMatKhau1' }, meta)).rejects.toThrow('Email này đã có tài khoản');
      expect(p.user.update).not.toHaveBeenCalled();
      await svc.registerAdmin(dto, meta);
      expect(p.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE', roles: { create: { roleId: 'r-admin' } } }) }));
    });
  });
});
