/**
 * Bàn làm việc của giáo vụ: dạy thay, đơn xin nghỉ, sổ văn bản, thu hồ sơ, chuyển đi chuyển đến.
 * Chạy trên PostgreSQL TEST như core-flows.e2e-spec.ts; tự tạo và tự dọn trường riêng.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { APP_CONFIG, AppConfig } from '../src/config/app-config';
import { setupApp } from '../src/setup-app';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ??= randomBytes(32).toString('hex');
process.env.SWAGGER_ENABLED = 'false';

const sfx = randomBytes(3).toString('hex').toUpperCase();
const PASSWORD = 'GiaoVu12345';
const day = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
const date = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);

describe('Giáo vụ (e2e)', () => {
  let app: INestApplication;
  const prisma = new PrismaClient();
  const schools: string[] = [];
  let hash: string;
  let office: string;
  let other: string;
  let teacher: string;
  const t: { id: string; userId: string }[] = [];
  const s: { id: string; userId: string }[] = [];
  const c: string[] = [];
  const e: string[] = [];

  const call = (token: string, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, body?: object) => {
    const r = request(app.getHttpServer())[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
  const login = async (kind: string, email: string) => (await request(app.getHttpServer()).post(`/api/v1/auth/login/${kind}`).send({ email, password: PASSWORD }).expect(200)).body.accessToken as string;
  const noticesOf = (userId: string) => prisma.notificationRecipient.findMany({ where: { userId }, include: { notification: true }, orderBy: { createdAt: 'asc' } });

  beforeAll(async () => {
    hash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
    const roles: Record<string, string> = {};
    for (const code of ['TEACHER', 'STUDENT', 'OFFICE'] as const) roles[code] = (await prisma.role.upsert({ where: { code }, update: {}, create: { code, name: code } })).id;
    for (const k of ['A', 'B']) {
      const school = await prisma.school.create({ data: { code: `${k}${sfx}`, name: `Trường ${k} ${sfx}` } });
      schools.push(school.id);
      await prisma.user.create({ data: { email: `gvu.${k}.${sfx}@e2e.test`.toLowerCase(), passwordHash: hash, profile: { create: { fullName: `Giáo vụ ${k}` } }, roles: { create: { roleId: roles.OFFICE } }, officeStaff: { create: { schoolId: school.id } } } });
    }
    const schoolId = schools[0];
    const year = await prisma.academicYear.create({ data: { schoolId, name: '2026-2027', startDate: date('2026-09-05'), endDate: date('2027-05-31'), isCurrent: true } });
    for (const n of ['An', 'Bình', 'Chi', 'Dũng']) {
      const u = await prisma.user.create({
        data: { email: `gv${t.length}.${sfx}@e2e.test`.toLowerCase(), passwordHash: hash, profile: { create: { fullName: `Cô ${n}` } }, roles: { create: { roleId: roles.TEACHER } }, teacher: { create: { schoolId } } },
        include: { teacher: true },
      });
      t.push({ id: u.teacher!.id, userId: u.id });
    }
    for (const name of ['8A1', '8A2']) c.push((await prisma.class.create({ data: { schoolId, academicYearId: year.id, code: `${name}-${sfx}`, name, gradeLevel: 8 } })).id);
    await prisma.teacherClass.create({ data: { teacherId: t[0].id, classId: c[0] } });
    for (let i = 0; i < 4; i++) {
      const u = await prisma.user.create({
        data: { username: `hs${i}${sfx}`.toLowerCase(), passwordHash: hash, profile: { create: { fullName: `Học sinh ${i}` } }, roles: { create: { roleId: roles.STUDENT } }, student: { create: { schoolId, studentCode: `HS${i}${sfx}` } } },
        include: { student: true },
      });
      s.push({ id: u.student!.id, userId: u.id });
      await prisma.classMember.create({ data: { classId: c[i < 3 ? 0 : 1], studentId: u.student!.id, studentNumber: i + 1 } });
    }
    // Ngày mai: An tiết 1, 2 lớp 8A1; Bình tiết 1 lớp 8A2; Chi cùng môn, rảnh; Dũng chưa có lịch
    const slot = async (who: number, klass: number, period: number, ymd: string, subject = 'Toán') =>
      e.push((await prisma.timetableEntry.create({ data: { teacherId: t[who].id, classId: c[klass], date: date(ymd), period, startTime: `0${6 + period}:00`, endTime: `0${6 + period}:45`, subject } })).id);
    await slot(0, 0, 1, day(1)); // 0
    await slot(0, 0, 2, day(1)); // 1
    await slot(1, 1, 1, day(1), 'Ngữ văn'); // 2
    await slot(2, 1, 3, day(1)); // 3
    await slot(0, 0, 1, day(2)); // 4
    await slot(0, 0, 1, day(0)); // 5

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app, app.get<AppConfig>(APP_CONFIG));
    await app.init();
    office = await login('staff', `gvu.a.${sfx}@e2e.test`.toLowerCase());
    other = await login('staff', `gvu.b.${sfx}@e2e.test`.toLowerCase());
    teacher = await login('teacher', `gv0.${sfx}@e2e.test`.toLowerCase());
  });

  afterAll(async () => {
    const users = (await prisma.user.findMany({ where: { OR: [{ teacher: { schoolId: { in: schools } } }, { student: { schoolId: { in: schools } } }, { officeStaff: { schoolId: { in: schools } } }] }, select: { id: true } })).map((u) => u.id);
    await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
    await prisma.notification.deleteMany({ where: { senderId: { in: users } } });
    await prisma.class.deleteMany({ where: { schoolId: { in: schools } } });
    await prisma.student.deleteMany({ where: { schoolId: { in: schools } } });
    await prisma.teacher.deleteMany({ where: { schoolId: { in: schools } } });
    await prisma.officeStaff.deleteMany({ where: { schoolId: { in: schools } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.academicYear.deleteMany({ where: { schoolId: { in: schools } } });
    await prisma.school.deleteMany({ where: { id: { in: schools } } });
    await prisma.$disconnect();
    await app?.close();
  });

  it('giáo viên không vào được chức năng của giáo vụ', async () => {
    for (const p of ['/office/cover', '/office/student-leaves?from=2026-12-01&to=2026-12-31', '/office/documents?kind=IN&year=2026', '/office/collections', '/office/moves?from=2026-12-01&to=2026-12-31']) await call(teacher, 'get', p).expect(403);
  });

  describe('dạy thay', () => {
    let leaveId: string;
    const leave = (over = {}) => ({ teacherId: t[0].id, kind: 'SICK', fromDate: day(1), toDate: day(2), periods: [], reason: '', ...over });
    const lesson = async (id: string) => (await call(office, 'get', `/office/cover?date=${day(1)}`).expect(200)).body.lessons.find((l: { id: string }) => l.id === id);

    it('ghi nghỉ, từ chối ghi trùng và ngày ngược', async () => {
      await call(office, 'post', '/office/cover/leaves', leave({ fromDate: day(2), toDate: day(1) })).expect(400);
      await call(other, 'post', '/office/cover/leaves', leave()).expect(404);
      leaveId = (await call(office, 'post', '/office/cover/leaves', leave()).expect(201)).body.id;
      await call(office, 'post', '/office/cover/leaves', leave({ fromDate: day(2), toDate: day(3), periods: [1] })).expect(409);
    });

    it('gợi ý người rảnh cùng môn trước, người bận sau', async () => {
      const l = await lesson(e[0]);
      expect(l.candidates.map((x: { name: string }) => x.name)).toEqual(['Cô Chi', 'Cô Dũng', 'Cô Bình']);
      expect(l.candidates[0]).toMatchObject({ busy: null, sameSubject: true, planned: true });
      expect(l.candidates[1].planned).toBe(false);
      expect(l.candidates[2].busy).toBe('đang dạy 8A2');
    });

    it('chặn người bận trừ khi cố ý, báo cho người dạy thay', async () => {
      const put = (id: string, body: object) => call(office, 'put', `/office/cover/lessons/${id}`, body);
      await put(e[0], { substituteId: t[1].id }).expect(409);
      await put(e[0], { substituteId: t[0].id }).expect(400);
      await put(e[3], { substituteId: t[1].id }).expect(400);
      await call(other, 'put', `/office/cover/lessons/${e[0]}`, { substituteId: t[2].id }).expect(404);
      await put(e[0], { substituteId: t[2].id, note: 'Làm bài trang 45' }).expect(200);
      await put(e[0], { substituteId: t[2].id, note: 'Làm bài trang 45' }).expect(200);
      expect((await noticesOf(t[2].userId)).map((n) => n.notification.title)).toEqual(['Dạy thay lớp 8A1']);
      await put(e[0], { substituteId: t[1].id, force: true }).expect(200);
      expect((await noticesOf(t[2].userId)).map((n) => n.notification.title)).toEqual(['Dạy thay lớp 8A1', 'Không cần dạy thay nữa']);
      await put(e[0], { substituteId: t[2].id }).expect(200);
      await put(e[1], { substituteId: null, note: 'Cô tổng phụ trách trông' }).expect(200);
      expect((await lesson(e[1])).cover).toMatchObject({ substituteId: null, problem: null });
    });

    it('người dạy thay điểm danh được đúng tiết đó, không xem được gì khác của lớp', async () => {
      const sub = await login('teacher', `gv2.${sfx}@e2e.test`.toLowerCase());
      const path = `/attendance/classes/${c[0]}?date=${day(1)}`;
      expect((await call(sub, 'get', `${path}&timetableEntryId=${e[0]}`).expect(200)).body.students).toHaveLength(3);
      await call(sub, 'get', path).expect(403);
      await call(sub, 'get', `${path}&timetableEntryId=${e[1]}`).expect(403);
      await call(sub, 'get', `/attendance/classes/${c[0]}?date=${day(0)}&timetableEntryId=${e[0]}`).expect(403);
      await call(sub, 'get', `/attendance/classes/${c[0]}/summary`).expect(403);
      await call(sub, 'get', `/classes/${c[0]}`).expect(403);
      // Tiết hôm nay: lưu được, và bỏ phân công thì mất quyền
      const today = (await call(office, 'post', '/office/cover/leaves', leave({ fromDate: day(0), toDate: day(0) })).expect(201)).body.id;
      await call(office, 'put', `/office/cover/lessons/${e[5]}`, { substituteId: t[2].id }).expect(200);
      const body = { date: day(0), timetableEntryId: e[5], records: [{ studentId: s[2].id, status: 'PRESENT' }] };
      await call(sub, 'put', `/attendance/classes/${c[0]}`, body).expect(200);
      await call(office, 'delete', `/office/cover/leaves/${today}`).expect(200);
      await call(sub, 'put', `/attendance/classes/${c[0]}`, body).expect(403);
      await prisma.attendanceSession.deleteMany({ where: { classId: c[0] } });
    });

    it('báo khi người dạy thay cũng nghỉ', async () => {
      const id = (await call(office, 'post', '/office/cover/leaves', leave({ teacherId: t[2].id, toDate: day(1), periods: [1] })).expect(201)).body.id;
      expect((await lesson(e[0])).cover.problem).toBe('Người dạy thay cũng nghỉ');
      expect((await lesson(e[0])).candidates.some((x: { id: string }) => x.id === t[2].id)).toBe(false);
      await call(office, 'delete', `/office/cover/leaves/${id}`).expect(200);
      expect((await lesson(e[0])).cover.problem).toBeNull();
    });

    it('đếm tiết còn phải xếp và tổng hợp', async () => {
      const up = (await call(office, 'get', '/office/cover/upcoming').expect(200)).body;
      expect(up).toEqual([expect.objectContaining({ lessons: 3, open: 1, openDays: [day(2)] })]);
      const sum = (await call(office, 'get', `/office/cover/summary?from=${day(0)}&to=${day(3)}`).expect(200)).body;
      expect(sum).toMatchObject({ open: 1, self: 1 });
      expect(sum.teachers.find((x: { name: string }) => x.name === 'Cô Chi')).toMatchObject({ taught: 1, missed: 0 });
      await call(office, 'get', `/office/cover/summary/export?from=${day(0)}&to=${day(3)}`).expect(200);
      const today = (await call(office, 'get', `/office/day?date=${day(1)}`).expect(200)).body;
      expect(today.lessons.map((l: { cover: string | null }) => l.cover)).toEqual(expect.arrayContaining(['Cô Chi', '', null]));
    });

    it('đi dạy lại sớm: bỏ người dạy thay ở các tiết không còn nghỉ', async () => {
      const r = await call(office, 'put', `/office/cover/leaves/${leaveId}`, leave({ toDate: day(1), periods: [1] })).expect(200);
      expect(r.body.released).toBe(1);
      expect((await call(office, 'delete', `/office/cover/leaves/${leaveId}`).expect(200)).body.released).toBe(1);
      expect(await prisma.lessonSubstitute.count({ where: { schoolId: schools[0] } })).toBe(0);
    });
  });

  describe('đơn xin nghỉ học', () => {
    const body = (over = {}) => ({ studentId: s[0].id, fromDate: day(0), toDate: day(0), periods: [], reason: 'Ốm', reportedBy: 'Mẹ', ...over });
    const attendance = async (entry?: string) => (await call(teacher, 'get', `/attendance/classes/${c[0]}?date=${day(0)}${entry ? `&timetableEntryId=${entry}` : ''}`)).body;

    it('đơn vào sau khi đã ghi không phép thì báo giáo viên', async () => {
      await prisma.attendanceSession.create({ data: { classId: c[0], teacherId: t[0].id, date: date(day(0)), timetableEntryId: e[5], records: { create: [{ studentId: s[0].id, status: 'UNEXCUSED_ABSENT' }, { studentId: s[1].id, status: 'PRESENT' }] } } });
      const before = (await noticesOf(t[0].userId)).length;
      const r = await call(office, 'post', '/office/student-leaves', body()).expect(201);
      expect(r.body.told).toBe(1);
      expect((await noticesOf(t[0].userId)).length).toBe(before + 1);
      await call(office, 'post', '/office/student-leaves', body({ periods: [2] })).expect(409);
      await call(office, 'post', '/office/student-leaves', body({ studentId: s[1].id, reason: ' ' })).expect(400);
      await call(other, 'post', '/office/student-leaves', body()).expect(404);
      await call(office, 'post', '/office/student-leaves', body({ studentId: s[1].id })).expect(201);
      await call(office, 'post', '/office/student-leaves', body({ studentId: s[2].id, periods: [2] })).expect(201);
      const list = (await call(office, 'get', `/office/student-leaves?from=${day(0)}&to=${day(0)}`).expect(200)).body.items;
      const of = (i: number) => list.find((x: { studentId: string }) => x.studentId === s[i].id);
      expect([of(0).unexcused, of(1).present, of(2).unexcused + of(2).present]).toEqual([1, 1, 0]);
      expect((await call(office, 'get', `/office/day?date=${day(0)}`).expect(200)).body).toMatchObject({ leaves: 3, absences: [{ leave: 'Ốm', unexcused: true }] });
    });

    it('giáo viên thấy đơn khi điểm danh, chỉ điền sẵn đúng tiết', async () => {
      const whole = await attendance();
      const leave = (d: { students: { id: string; leave: unknown }[] }, i: number) => d.students.find((x) => x.id === s[i].id)!.leave;
      expect(leave(whole, 0)).toMatchObject({ reason: 'Ốm', prefill: true });
      expect(leave(whole, 2)).toMatchObject({ periods: [2], prefill: false });
      expect(leave(await attendance(e[5]), 2)).toBeNull();
    });
  });

  describe('sổ văn bản', () => {
    const doc = (over = {}) => ({ kind: 'OUT', date: day(0), title: 'Quyết định khen thưởng', ...over });
    const post = (over = {}) => call(office, 'post', '/office/documents', doc(over));

    it('đánh số tiếp, chèn số, chặn trùng, giữ số đã hủy', async () => {
      expect((await post({ number: 57 }).expect(201)).body.number).toBe(57);
      const last = (await post().expect(201)).body;
      expect(last.number).toBe(58);
      expect((await post({ kind: 'IN', signedOn: null, dueDate: day(3) }).expect(201)).body.number).toBe(1);
      await post({ number: 57 }).expect(409);
      const extra = (await post({ number: 57, suffix: 'a' }).expect(201)).body;
      await post({ suffix: 'b' }).expect(400);
      await post({ date: day(1) }).expect(400);
      const year = Number(day(0).slice(0, 4));
      const list = async () => (await call(office, 'get', `/office/documents?kind=OUT&year=${year}`).expect(200)).body;
      expect((await list()).items.map((x: { number: number; suffix: string }) => `${x.number}${x.suffix}`)).toEqual(['58', '57a', '57']);
      const first = (await list()).items[2].id;
      await call(office, 'delete', `/office/documents/${first}`).expect(400);
      await call(office, 'patch', `/office/documents/${first}/state`, { action: 'void' }).expect(200);
      await call(office, 'patch', `/office/documents/${first}/state`, { action: 'done' }).expect(400);
      await call(office, 'delete', `/office/documents/${extra.id}`).expect(200);
      await call(office, 'delete', `/office/documents/${last.id}`).expect(200);
      expect(await list()).toMatchObject({ next: 58, due: [{ kind: 'IN' }], items: [{ number: 57, voided: true }] });
      await call(other, 'delete', `/office/documents/${first}`).expect(404);
      await call(office, 'get', `/office/documents/export?kind=IN&year=${year}`).expect(200);
    });

    it('hai lần ghi cùng lúc không trùng số', async () => {
      const r = await Promise.all([1, 2, 3].map(() => post({ kind: 'PAPER', title: 'Giấy xác nhận' })));
      expect(r.map((x) => x.body.number).sort()).toEqual([1, 2, 3]);
    });
  });

  describe('thu hồ sơ', () => {
    let id: string;
    let items: { id: string; name: string }[];
    const get = async () => (await call(office, 'get', `/office/collections/${id}`).expect(200)).body;
    const mark = (studentIds: string[], itemId: string, state: string) => call(office, 'post', `/office/collections/${id}/marks`, { studentIds, itemId, state });

    it('đánh dấu, miễn, nhắc đúng món còn thiếu', async () => {
      await call(office, 'post', '/office/collections', { title: 'Nhập học', items: [{ name: 'Học bạ' }, { name: 'học bạ' }], classIds: c }).expect(400);
      id = (await call(office, 'post', '/office/collections', { title: 'Nhập học', items: [{ name: 'Khai sinh' }, { name: 'Học bạ' }], classIds: c, dueDate: null }).expect(201)).body.id;
      items = (await get()).items;
      await mark([s[0].id, s[1].id], items[0].id, 'DONE').expect(200);
      await mark([s[0].id], items[1].id, 'EXEMPT').expect(200);
      await mark([s[0].id], items[1].id, 'EXEMPT').expect(200);
      await mark([s[0].id], 'saimon', 'DONE').expect(400);
      expect((await call(office, 'get', '/office/collections').expect(200)).body[0]).toMatchObject({ students: 4, complete: 1 });
      expect((await call(office, 'post', `/office/collections/${id}/remind`, {}).expect(200)).body.sent).toBe(3);
      expect((await noticesOf(s[1].userId)).at(-1)!.notification.body).toContain('Em chưa nộp: Học bạ.');
      expect(await noticesOf(s[0].userId)).toHaveLength(0);
      await call(office, 'get', `/office/collections/${id}/export`).expect(200);
      await call(other, 'get', `/office/collections/${id}`).expect(404);
    });

    it('đổi tên giữ dấu, bỏ món thì mất dấu, khóa thì không sửa được', async () => {
      await call(office, 'put', `/office/collections/${id}`, { title: 'Nhập học', items: [{ id: items[0].id, name: 'Giấy khai sinh' }, { name: 'Ảnh thẻ' }], classIds: c }).expect(200);
      const d = await get();
      expect(d.items[0]).toEqual({ id: items[0].id, name: 'Giấy khai sinh' });
      expect(d.students.find((x: { id: string }) => x.id === s[0].id).marks).toEqual({ [items[0].id]: 'DONE' });
      await call(office, 'post', `/office/collections/${id}/state`, { action: 'close' }).expect(200);
      await mark([s[2].id], items[0].id, 'DONE').expect(400);
    });
  });

  describe('chuyển đi, quay lại', () => {
    const move = (over = {}) => ({ studentId: s[3].id, kind: 'OUT', date: day(0), place: 'THCS Khác', reason: '', ...over });
    const active = () => prisma.classMember.count({ where: { studentId: s[3].id, status: 'ACTIVE' } });
    const status = async () => (await prisma.user.findUniqueOrThrow({ where: { id: s[3].userId } })).status;

    it('rời trường: ra khỏi lớp, khóa tài khoản; quay lại: về lớp cũ', async () => {
      await call(office, 'post', '/office/moves', move({ place: '' })).expect(400);
      await call(office, 'post', '/office/moves', move({ date: day(1) })).expect(400);
      await call(other, 'post', '/office/moves', move()).expect(404);
      const id = (await call(office, 'post', '/office/moves', move()).expect(201)).body.id;
      expect([await active(), await status()]).toEqual([0, 'INACTIVE']);
      await call(office, 'post', '/office/moves', move()).expect(400);
      expect((await call(office, 'post', `/office/moves/${id}/return`).expect(200)).body.classes).toEqual(['8A2']);
      expect([await active(), await status()]).toEqual([1, 'ACTIVE']);
      await call(office, 'post', `/office/moves/${id}/return`).expect(409);
      // Xóa dòng của em đã quay lại không đụng tới lớp
      await call(office, 'delete', `/office/moves/${id}`).expect(200);
      expect(await active()).toBe(1);
    });

    it('ghi nhầm rồi xóa thì em về lớp cũ; chuyển đến không đổi lớp', async () => {
      const id = (await call(office, 'post', '/office/moves', move({ kind: 'DROP', place: '' })).expect(201)).body.id;
      expect(await active()).toBe(0);
      expect((await call(office, 'delete', `/office/moves/${id}`).expect(200)).body.classes).toEqual(['8A2']);
      expect([await active(), await status()]).toEqual([1, 'ACTIVE']);
      const inId = (await call(office, 'post', '/office/moves', move({ kind: 'IN' })).expect(201)).body.id;
      await call(office, 'post', '/office/moves', move({ kind: 'IN' })).expect(409);
      await call(office, 'put', `/office/moves/${inId}`, move({ kind: 'OUT' })).expect(400);
      expect((await call(office, 'get', `/office/moves?from=${day(-1)}&to=${day(0)}`).expect(200)).body).toHaveLength(1);
      await call(office, 'get', `/office/moves/export?from=${day(-1)}&to=${day(0)}`).expect(200);
      expect(await active()).toBe(1);
    });
  });
});
