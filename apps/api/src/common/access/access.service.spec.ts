import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../types/auth-user';
import { AccessService } from './access.service';

const teacher: AuthUser = { id: 'u1', roles: ['TEACHER'], teacherId: 't1', studentId: null, schoolId: 's1', mustChangePassword: false };
const admin: AuthUser = { ...teacher, id: 'a1', roles: ['SYSTEM_ADMIN'], teacherId: null };
const student: AuthUser = { id: 'u2', roles: ['STUDENT'], teacherId: null, studentId: 'st1', schoolId: 's1', mustChangePassword: false };

function prismaMock() {
  return {
    class: { findFirst: jest.fn() },
    teacherClass: { findFirst: jest.fn(), findMany: jest.fn() },
    student: { findFirst: jest.fn() },
    classMember: { findFirst: jest.fn() },
  };
}

describe('AccessService', () => {
  it('admin manages every class without an assignment', async () => {
    const prisma = prismaMock();
    prisma.class.findFirst.mockResolvedValue({ id: 'c1' });
    const svc = new AccessService(prisma as never);
    await expect(svc.assertCanManageClass(admin, 'c1')).resolves.toEqual({ id: 'c1' });
    expect(prisma.teacherClass.findFirst).not.toHaveBeenCalled();
    await expect(svc.manageableClassIds(admin)).resolves.toBeNull();
  });

  it('teacher needs an active assignment', async () => {
    const prisma = prismaMock();
    prisma.class.findFirst.mockResolvedValue({ id: 'c1' });
    prisma.teacherClass.findFirst.mockResolvedValue(null);
    const svc = new AccessService(prisma as never);
    await expect(svc.assertCanManageClass(teacher, 'c1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.teacherClass.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teacherId: 't1', classId: 'c1', unassignedAt: null } }),
    );
  });

  it('students can never manage classes', async () => {
    const prisma = prismaMock();
    prisma.class.findFirst.mockResolvedValue({ id: 'c1' });
    const svc = new AccessService(prisma as never);
    await expect(svc.assertCanManageClass(student, 'c1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.manageableClassIds(student)).resolves.toEqual([]);
  });

  it('missing or soft-deleted class is a 404', async () => {
    const prisma = prismaMock();
    prisma.class.findFirst.mockResolvedValue(null);
    const svc = new AccessService(prisma as never);
    await expect(svc.assertCanManageClass(admin, 'c1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides students outside the teacher classes behind a 404', async () => {
    const prisma = prismaMock();
    prisma.student.findFirst.mockResolvedValue({ id: 'st9' });
    prisma.teacherClass.findMany.mockResolvedValue([{ classId: 'c1' }]);
    prisma.classMember.findFirst.mockResolvedValue(null);
    const svc = new AccessService(prisma as never);
    await expect(svc.assertCanManageStudent(teacher, 'st9')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.classMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { studentId: 'st9', status: 'ACTIVE', classId: { in: ['c1'] } } }),
    );
  });
});
