/**
 * Quản trị cấp lại mật khẩu cho mọi loại tài khoản.
 * Chạy trên PostgreSQL TEST như core-flows.e2e-spec.ts; tự tạo và tự dọn trường riêng.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, type RoleCode } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG, AppConfig } from '../src/config/app-config';
import { setupApp } from '../src/setup-app';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString('hex');
process.env.SWAGGER_ENABLED = 'false';

const sfx = randomBytes(3).toString('hex').toLowerCase();
const OLD = 'MatKhauCu123';

describe('Quản trị cấp lại mật khẩu (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  let schoolId: string;
  const id: Record<string, string> = {};
  const email = (k: string) => `${k}.${sfx}@e2e.test`;

  const http = () => request(app.getHttpServer());
  const login = (kind: string, body: object) => http().post(`/api/v1/auth/login/${kind}`).send(body);
  const reset = (token: string, ids: string[]) => http().post('/api/v1/admin/passwords/reset').set('Authorization', `Bearer ${token}`).send({ ids });
  let admin: string;

  beforeAll(async () => {
    const hash = await argon2.hash(OLD, { type: argon2.argon2id });
    schoolId = (await prisma.school.create({ data: { code: `P${sfx}`, name: `Trường ${sfx}` } })).id;
    const make = async (k: string, roles: RoleCode[], extra: object = {}) => {
      const roleIds: string[] = [];
      for (const code of roles) roleIds.push((await prisma.role.upsert({ where: { code }, update: {}, create: { code, name: code } })).id);
      id[k] = (await prisma.user.create({ data: { email: email(k), passwordHash: hash, profile: { create: { fullName: `${k} ${sfx}` } }, roles: { create: roleIds.map((roleId) => ({ roleId })) }, ...extra } })).id;
    };
    await make('admin', ['SYSTEM_ADMIN']);
    await make('admin2', ['SYSTEM_ADMIN']);
    await make('gv', ['TEACHER'], { teacher: { create: { schoolId } }, failedLoginCount: 5, lockedUntil: new Date(Date.now() + 3600_000) });
    await make('gvu', ['OFFICE'], { officeStaff: { create: { schoolId } } });
    await make('hs', ['STUDENT'], { email: null, username: `hs${sfx}`, student: { create: { schoolId, studentCode: `HS${sfx.toUpperCase()}` } } });
    await make('nghi', ['TEACHER'], { status: 'INACTIVE', teacher: { create: { schoolId } } });
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    setupApp(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    admin = (await login('admin', { email: email('admin'), password: OLD }).expect(200)).body.accessToken;
  }, 60_000);

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { actorId: { in: Object.values(id) } } });
    await prisma.student.deleteMany({ where: { schoolId } });
    await prisma.teacher.deleteMany({ where: { schoolId } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(id) } } });
    await prisma.school.delete({ where: { id: schoolId } });
    await app?.close();
    await prisma.$disconnect();
  });

  it('chỉ quản trị dùng được', async () => {
    const office = (await login('staff', { email: email('gvu'), password: OLD }).expect(200)).body.accessToken;
    await reset(office, [id.gv]).expect(403);
    await http().post('/api/v1/admin/passwords/reset').send({ ids: [id.gv] }).expect(401);
    await reset(admin, []).expect(400);
    await reset(admin, Array.from({ length: 26 }, (_, i) => `00000000-0000-4000-8000-0000000000${String(i + 10)}`)).expect(400);
  });

  it('danh sách chọn tất cả: đúng bộ lọc, không có chính mình và tài khoản ngừng kích hoạt', async () => {
    const get = async (q: string) => (await http().get(`/api/v1/admin/passwords/targets?${q}`).set('Authorization', `Bearer ${admin}`).expect(200)).body.map((x: { id: string }) => x.id).sort();
    expect(await get(`search=${sfx}`)).toEqual([id.admin2, id.gv, id.gvu, id.hs].sort());
    expect(await get(`search=${sfx}&role=OFFICE`)).toEqual([id.gvu]);
  });

  it('cấp cho mọi loại tài khoản, bỏ qua chính mình và tài khoản ngừng kích hoạt', async () => {
    await prisma.passwordResetToken.create({ data: { userId: id.gv, tokenHash: `t${sfx}`, expiresAt: new Date(Date.now() + 3600_000) } });
    const before = (await login('staff', { email: email('gvu'), password: OLD }).expect(200)).body.accessToken;
    const r = (await reset(admin, [id.gv, id.gvu, id.hs, id.admin2, id.nghi, id.admin]).expect(200)).body;
    expect(r.skipped.sort()).toEqual([id.nghi, id.admin].sort());
    expect(JSON.stringify(r)).not.toMatch(/passwordHash|argon2/);
    const pw = Object.fromEntries(r.credentials.map((c: { id: string; temporaryPassword: string }) => [c.id, c.temporaryPassword]));
    expect(new Set(Object.values(pw)).size).toBe(4);

    await login('teacher', { email: email('gv'), password: OLD }).expect(401);
    // Mở khóa luôn, và bắt đổi mật khẩu
    const gv = (await login('teacher', { email: email('gv'), password: pw[id.gv] }).expect(200)).body;
    expect(gv.user.mustChangePassword).toBe(true);
    await login('staff', { email: email('gvu'), password: pw[id.gvu] }).expect(200);
    await login('admin', { email: email('admin2'), password: pw[id.admin2] }).expect(200);
    const hs = r.credentials.find((c: { id: string }) => c.id === id.hs);
    expect(hs.login).toBe(`HS${sfx.toUpperCase()}`);
    // Thiết bị đang mở không dùng tiếp được
    await http().get('/api/v1/office/day').set('Authorization', `Bearer ${before}`).expect(403);
    // Liên kết quên mật khẩu cũ hết tác dụng; quản trị vẫn vào được bằng mật khẩu cũ của mình
    expect((await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: id.gv } })).usedAt).not.toBeNull();
    await login('admin', { email: email('admin'), password: OLD }).expect(200);
    // Nhật ký có ghi, không lộ mật khẩu
    const log = await prisma.auditLog.findFirstOrThrow({ where: { actorId: id.admin, action: 'admin.reset_password' } });
    for (const p of Object.values(pw)) expect(JSON.stringify(log)).not.toContain(p);
  });
});
