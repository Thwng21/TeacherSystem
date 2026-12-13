import { BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';

const meta = { ip: '127.0.0.1', userAgent: 'jest' };
const admin = { id: 'admin-1', roles: ['SYSTEM_ADMIN'] } as never;

function setup(target: Record<string, unknown>) {
  const tx = {
    class: { deleteMany: jest.fn() },
    user: { deleteMany: jest.fn() },
  };
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(target), count: jest.fn().mockResolvedValue(1) },
    teacherClass: {
      findMany: jest.fn().mockResolvedValue([
        { class: { id: 'c-solo', name: '6A1', _count: { teachers: 1, members: 2 } } },
        { class: { id: 'c-shared', name: '7A1', _count: { teachers: 2, members: 30 } } },
      ]),
    },
    classMember: {
      findMany: jest
        .fn()
        .mockResolvedValueOnce([{ studentId: 's-only' }, { studentId: 's-also' }]) // học sinh của lớp 6A1
        .mockResolvedValueOnce([{ studentId: 's-also' }]), // s-also còn học lớp khác
    },
    student: { findMany: jest.fn().mockResolvedValue([{ userId: 'u-s-only' }]) },
    fileObject: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([{ id: 'f1' }]) },
    assignment: { count: jest.fn().mockResolvedValue(3) },
    question: { count: jest.fn().mockResolvedValue(0) },
    lessonPlan: { count: jest.fn().mockResolvedValue(0) },
    practiceExercise: { count: jest.fn().mockResolvedValue(0) },
    resource: { count: jest.fn().mockResolvedValue(0) },
    submission: { count: jest.fn().mockResolvedValue(0) },
    attendanceRecord: { count: jest.fn().mockResolvedValue(0) },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { log: jest.fn() };
  const storage = { remove: jest.fn().mockResolvedValue(undefined) };
  const service = new UsersService(prisma as never, {} as never, {} as never, audit as never, storage as never);
  return { service, prisma, tx, audit, storage };
}

const teacher = {
  id: 'u-teacher',
  email: 'gv@example.edu.vn',
  username: null,
  profile: { fullName: 'GV' },
  roles: [{ role: { code: 'TEACHER' } }],
  teacher: { id: 't1' },
  student: null,
};

describe('UsersService.deleteUser', () => {
  it('refuses to delete yourself', async () => {
    const { service } = setup(teacher);
    await expect(service.deleteUser({ id: 'u-teacher' } as never, 'u-teacher', { confirm: 'gv@example.edu.vn' }, meta)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to delete the last active admin', async () => {
    const { service, prisma } = setup({ ...teacher, roles: [{ role: { code: 'SYSTEM_ADMIN' } }] });
    prisma.user.count.mockResolvedValue(0);
    await expect(service.deleteUser(admin, 'u-teacher', { confirm: 'gv@example.edu.vn' }, meta)).rejects.toThrow('quản trị cuối cùng');
  });

  it('requires typing the login exactly', async () => {
    const { service, tx } = setup(teacher);
    await expect(service.deleteUser(admin, 'u-teacher', { confirm: 'sai@example.edu.vn' }, meta)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes the teacher, their sole classes and students who study only there; keeps shared classes', async () => {
    const { service, tx, audit, storage } = setup(teacher);
    const r = await service.deleteUser(admin, 'u-teacher', { confirm: 'GV@example.edu.vn ', deleteClasses: true, deleteStudents: true }, meta);
    expect(tx.class.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['c-solo'] } } });
    expect(tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['u-teacher', 'u-s-only'] } } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'user.delete', entityId: 'u-teacher' }), tx);
    expect(storage.remove).toHaveBeenCalledWith('f1');
    expect(r).toEqual({ deleted: 2, classes: 1, files: 1 });
  });

  it('keeps classes and students when not asked to delete them', async () => {
    const { service, tx } = setup(teacher);
    await service.deleteUser(admin, 'u-teacher', { confirm: 'gv@example.edu.vn' }, meta);
    expect(tx.class.deleteMany).not.toHaveBeenCalled();
    expect(tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['u-teacher'] } } });
  });
});
