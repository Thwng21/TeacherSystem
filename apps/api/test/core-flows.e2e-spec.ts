/**
 * E2E: chạy trên PostgreSQL THẬT (DATABASE_URL của môi trường test, đã `prisma migrate deploy`).
 * Tự tạo dữ liệu riêng với tiền tố ngẫu nhiên và dọn dẹp khi kết thúc.
 *
 *   DATABASE_URL=postgresql://…/teacheros_test npm run test:e2e -w @teacheros/api
 *
 * Bao phủ: đăng nhập GV, RBAC, FLOW 1 (tạo lớp → nhập HS → cấp tài khoản → HS đăng nhập
 * → bắt buộc đổi mật khẩu → HS chỉ thấy dữ liệu của mình), refresh xoay vòng & phát hiện
 * tái sử dụng, logout.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import * as ExcelJS from 'exceljs';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG, AppConfig } from '../src/config/app-config';
import { setupApp } from '../src/setup-app';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString('hex');
process.env.SWAGGER_ENABLED = 'false';

const suffix = randomBytes(3).toString('hex').toUpperCase();
const SCHOOL_CODE = `E2E${suffix}`.slice(0, 10);
const TEACHER_EMAIL = `gv.${suffix.toLowerCase()}@e2e.teacheros.test`;
const TEACHER_PASSWORD = 'GiaoVien123';
const REGISTER_EMAIL = `dk.${suffix.toLowerCase()}@e2e.teacheros.test`;

describe('TeacherOS core flows (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  let schoolId: string;
  let yearId: string;
  let teacherToken: string;
  let teacherCookie: string;
  let classId: string;
  let otherClassId: string;
  let studentCredential: { studentId: string; studentCode: string; temporaryPassword: string };

  const api = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    for (const code of ['SYSTEM_ADMIN', 'TEACHER', 'STUDENT'] as const) {
      await prisma.role.upsert({ where: { code }, update: {}, create: { code, name: code } });
    }
    const school = await prisma.school.create({ data: { code: SCHOOL_CODE, name: `Trường E2E ${suffix}` } });
    schoolId = school.id;
    const year = await prisma.academicYear.create({
      data: { schoolId, name: '2026-2027', startDate: new Date('2026-09-05'), endDate: new Date('2027-05-31'), isCurrent: true },
    });
    yearId = year.id;
    const teacherRole = await prisma.role.findUniqueOrThrow({ where: { code: 'TEACHER' } });
    await prisma.user.create({
      data: {
        email: TEACHER_EMAIL,
        passwordHash: await argon2.hash(TEACHER_PASSWORD, { type: argon2.argon2id }),
        profile: { create: { fullName: 'Thương', displayName: 'Thầy Thương' } },
        roles: { create: { roleId: teacherRole.id } },
        teacher: { create: { schoolId } },
      },
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
  });

  afterAll(async () => {
    // Dọn dữ liệu test theo trường (thứ tự tôn trọng khóa ngoại)
    const users = await prisma.user.findMany({
      where: { OR: [{ teacher: { schoolId } }, { student: { schoolId } }] },
      select: { id: true },
    });
    const registered = await prisma.user.findMany({ where: { email: REGISTER_EMAIL }, select: { id: true } });
    const userIds = [...users, ...registered].map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.class.deleteMany({ where: { schoolId } });
    await prisma.student.deleteMany({ where: { schoolId } });
    await prisma.teacher.deleteMany({ where: { schoolId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.academicYear.deleteMany({ where: { schoolId } });
    await prisma.school.delete({ where: { id: schoolId } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('health check reaches the database', async () => {
    await api().get('/api/v1/health').expect(200).expect(({ body }) => expect(body.db).toBe('up'));
  });

  it('rejects unauthenticated access', async () => {
    await api().get('/api/v1/classes').expect(401);
  });

  it('teacher logs in with email and receives an httpOnly refresh cookie', async () => {
    const res = await api().post('/api/v1/auth/login/teacher').send({ email: TEACHER_EMAIL.toUpperCase(), password: TEACHER_PASSWORD }).expect(200);
    teacherToken = res.body.accessToken;
    teacherCookie = (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    expect(res.body.user.roles).toEqual(['TEACHER']);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('tos_rt=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Path=/api/v1/auth');
  });

  it('wrong password gives the generic message', async () => {
    const res = await api().post('/api/v1/auth/login/teacher').send({ email: TEACHER_EMAIL, password: 'SaiMatKhau1' }).expect(401);
    expect(res.body.message).toBe('Thông tin đăng nhập không đúng');
  });

  it('teacher self-registration: usable immediately, TEACHER role only (not admin)', async () => {
    const info = await api().get('/api/v1/auth/registration').expect(200);
    expect(info.body).toEqual({ enabled: true, firstAccount: false, requiresApproval: false });

    const body = { fullName: 'Giáo Viên Đăng Ký', email: REGISTER_EMAIL, password: 'DangKy12345' };
    const res = await api().post('/api/v1/auth/register/teacher').send(body).expect(201);
    expect(res.body.pending).toBe(false);
    expect(res.body.user.roles).toEqual(['TEACHER']);
    expect(res.body.user.mustChangePassword).toBe(false);
    expect(String(res.headers['set-cookie'])).toContain('tos_rt=');
    const newToken: string = res.body.accessToken;

    await api().post('/api/v1/auth/register/teacher').send({ ...body, email: REGISTER_EMAIL.toUpperCase() }).expect(409);

    // Không phải quản trị: không xem được danh sách tài khoản, chưa có lớp nào
    await api().get('/api/v1/users').set(auth(newToken)).expect(403);
    const classes = await api().get('/api/v1/classes').set(auth(newToken)).expect(200);
    expect(classes.body.items).toEqual([]);
  });

  it('teacher changes login email only with the correct current password', async () => {
    const newEmail = `moi.${suffix.toLowerCase()}@e2e.teacheros.test`;
    await api().patch('/api/v1/users/me/email').set(auth(teacherToken)).send({ email: newEmail, currentPassword: 'SaiMatKhau1' }).expect(400);
    await api().patch('/api/v1/users/me/email').set(auth(teacherToken)).send({ email: REGISTER_EMAIL, currentPassword: TEACHER_PASSWORD }).expect(409);
    const res = await api().patch('/api/v1/users/me/email').set(auth(teacherToken)).send({ email: newEmail.toUpperCase(), currentPassword: TEACHER_PASSWORD }).expect(200);
    expect(res.body.email).toBe(newEmail);
    // Đổi lại để các test sau đăng nhập bằng email cũ
    await api().patch('/api/v1/users/me/email').set(auth(teacherToken)).send({ email: TEACHER_EMAIL, currentPassword: TEACHER_PASSWORD }).expect(200);
  });

  it('FLOW 1 — teacher creates a class and is auto-assigned', async () => {
    const res = await api().post('/api/v1/classes').set(auth(teacherToken)).send({ academicYearId: yearId, name: '6a1', gradeLevel: 6, room: 'Phòng Tin 1' }).expect(201);
    classId = res.body.id;
    // Tên lớp tự do: giữ nguyên chữ thầy cô nhập; trùng lặp so sánh không phân biệt hoa thường
    expect(res.body.name).toBe('6a1');
    expect(res.body.code).toMatch(/^[A-Z2-9]{6}$/);
    await api().post('/api/v1/classes').set(auth(teacherToken)).send({ academicYearId: yearId, name: '6A1', gradeLevel: 6 }).expect(409);
    const list = await api().get('/api/v1/classes').set(auth(teacherToken)).expect(200);
    expect(list.body.items.map((c: { id: string }) => c.id)).toContain(classId);
  });

  it('FLOW 1 — imports students from Excel with dry-run preview, then creates accounts', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('DS');
    ws.addRow(['STT', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'Mã học sinh']);
    ws.addRow([1, 'Nguyễn Văn An', '21/03/2014', 'Nam', '']);
    ws.addRow([2, 'Trần Thị Bình', '02/11/2014', 'Nữ', '']);
    const file = Buffer.from(await wb.xlsx.writeBuffer());

    const preview = await api()
      .post(`/api/v1/classes/${classId}/students/import?dryRun=true`)
      .set(auth(teacherToken))
      .attach('file', file, 'ds.xlsx')
      .expect(200);
    expect(preview.body.validRows).toHaveLength(2);
    expect(await prisma.classMember.count({ where: { classId } })).toBe(0);

    const res = await api().post(`/api/v1/classes/${classId}/students/import`).set(auth(teacherToken)).attach('file', file, 'ds.xlsx').expect(200);
    const creds = res.body.result.credentials;
    expect(creds).toHaveLength(2);
    expect(creds[0].studentCode).toMatch(new RegExp(`^${SCHOOL_CODE}26\\d{4}$`));
    studentCredential = creds.find((c: { fullName: string }) => c.fullName === 'Nguyễn Văn An');

    // Mật khẩu không bao giờ lưu dạng rõ
    const user = await prisma.user.findFirstOrThrow({ where: { username: studentCredential.studentCode } });
    expect(user.passwordHash).not.toContain(studentCredential.temporaryPassword);
    expect(user.mustChangePassword).toBe(true);
  });

  it('FLOW 1 — student logs in with student code, must change password first', async () => {
    const login = await api()
      .post('/api/v1/auth/login/student')
      .send({ studentCode: studentCredential.studentCode.toLowerCase(), password: studentCredential.temporaryPassword })
      .expect(200);
    let token = login.body.accessToken;
    expect(login.body.user.mustChangePassword).toBe(true);

    await api().get('/api/v1/dashboard/student').set(auth(token)).expect(403);
    const changed = await api()
      .post('/api/v1/auth/change-password')
      .set(auth(token))
      .send({ currentPassword: studentCredential.temporaryPassword, newPassword: 'HocSinh2026' })
      .expect(200);
    token = changed.body.accessToken;

    const dash = await api().get('/api/v1/dashboard/student').set(auth(token)).expect(200);
    expect(dash.body.classes.map((c: { id: string }) => c.id)).toEqual([classId]);

    // RBAC: học sinh không vào được API giáo viên, không xem học sinh khác
    await api().get('/api/v1/classes').set(auth(token)).expect(403);
    await api().get(`/api/v1/students/${studentCredential.studentId}`).set(auth(token)).expect(403);
    const me = await api().get('/api/v1/students/me').set(auth(token)).expect(200);
    expect(me.body.studentCode).toBe(studentCredential.studentCode);
  });

  it('teacher cannot touch a class they are not assigned to', async () => {
    const other = await prisma.class.create({ data: { schoolId, academicYearId: yearId, name: '7A9', gradeLevel: 7, code: `X${suffix}`.slice(0, 6) } });
    otherClassId = other.id;
    await api().get(`/api/v1/classes/${otherClassId}`).set(auth(teacherToken)).expect(403);
    await api().get(`/api/v1/classes/${otherClassId}/students`).set(auth(teacherToken)).expect(403);
  });

  it('teacher resets a student password and deactivates the account', async () => {
    const reset = await api().post(`/api/v1/students/${studentCredential.studentId}/reset-password`).set(auth(teacherToken)).expect(200);
    expect(reset.body.temporaryPassword).toHaveLength(10);
    await api().post(`/api/v1/students/${studentCredential.studentId}/deactivate`).set(auth(teacherToken)).expect(200);
    await api()
      .post('/api/v1/auth/login/student')
      .send({ studentCode: studentCredential.studentCode, password: reset.body.temporaryPassword })
      .expect(403);
    await api().post(`/api/v1/students/${studentCredential.studentId}/activate`).set(auth(teacherToken)).expect(200);
  });

  it('refresh rotates the token and reuse revokes the family', async () => {
    const login = await api().post('/api/v1/auth/login/teacher').send({ email: TEACHER_EMAIL, password: TEACHER_PASSWORD }).expect(200);
    const firstCookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

    const rotated = await api().post('/api/v1/auth/refresh').set('Cookie', firstCookie).expect(200);
    const secondCookie = (rotated.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    expect(secondCookie).not.toBe(firstCookie);

    await api().post('/api/v1/auth/refresh').set('Cookie', firstCookie).expect(401); // tái sử dụng
    await api().post('/api/v1/auth/refresh').set('Cookie', secondCookie).expect(401); // cả family bị thu hồi
  });

  it('logout revokes the refresh token', async () => {
    await api().post('/api/v1/auth/logout').set('Cookie', teacherCookie).expect(204);
    await api().post('/api/v1/auth/refresh').set('Cookie', teacherCookie).expect(401);
  });

  it('account is locked after repeated wrong passwords, even for the right one', async () => {
    // Không giới hạn theo IP (cả trường chung một địa chỉ mạng): bảo vệ bằng khóa từng tài khoản.
    const max = app.get<AppConfig>(APP_CONFIG).loginMaxFailedAttempts;
    const login = (password: string) => api().post('/api/v1/auth/login/teacher').send({ email: REGISTER_EMAIL, password });
    for (let i = 0; i < max; i++) await login('SaiMatKhau1').expect(401);
    await login(TEACHER_PASSWORD).expect(423);
    // Tài khoản khác trên cùng mạng không bị ảnh hưởng
    await api().post('/api/v1/auth/login/teacher').send({ email: TEACHER_EMAIL, password: TEACHER_PASSWORD }).expect(200);
  });
});
