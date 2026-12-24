import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService, Tx } from '../../prisma/prisma.service';
import { AuthUser, isAdmin, isOffice } from '../types/auth-user';

/**
 * Phân quyền theo QUAN HỆ (resource-level), bổ sung cho RBAC theo vai trò.
 *  - SYSTEM_ADMIN: toàn quyền.
 *  - TEACHER: chỉ lớp có phân công còn hiệu lực (teacher_classes.unassignedAt IS NULL)
 *    và học sinh đang ACTIVE trong các lớp đó.
 *  - OFFICE (giáo vụ): mọi lớp và học sinh của trường mình, chỉ ở các chức năng mở cho vai trò này.
 *  - STUDENT: chỉ dữ liệu của chính mình (kiểm tra ở service tương ứng).
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** Danh sách classId giáo viên được phân công; null = không giới hạn (admin). */
  async manageableClassIds(user: AuthUser, db: PrismaService | Tx = this.prisma): Promise<string[] | null> {
    if (isAdmin(user)) return null;
    if (isOffice(user)) return (await db.class.findMany({ where: { schoolId: user.schoolId!, deletedAt: null }, select: { id: true } })).map((c) => c.id);
    if (!user.teacherId) return [];
    const rows = await db.teacherClass.findMany({
      where: { teacherId: user.teacherId, unassignedAt: null, class: { deletedAt: null } },
      select: { classId: true },
    });
    return [...new Set(rows.map((r) => r.classId))];
  }

  /** Ném 404 nếu lớp không tồn tại, 403 nếu không có quyền. Trả về lớp. */
  async assertCanManageClass(user: AuthUser, classId: string, db: PrismaService | Tx = this.prisma) {
    const klass = await db.class.findFirst({
      where: { id: classId, deletedAt: null },
      include: { academicYear: true, school: true },
    });
    if (!klass) throw new NotFoundException('Không tìm thấy lớp học');
    if (isAdmin(user) || (isOffice(user) && klass.schoolId === user.schoolId)) return klass;
    if (!user.teacherId) throw new ForbiddenException('Bạn không có quyền truy cập lớp này');
    const assignment = await db.teacherClass.findFirst({
      where: { teacherId: user.teacherId, classId, unassignedAt: null },
      select: { id: true },
    });
    if (!assignment) throw new ForbiddenException('Bạn không có quyền truy cập lớp này');
    return klass;
  }

  /** Giáo viên quản lý được học sinh khi học sinh đang ACTIVE trong ít nhất một lớp của giáo viên. */
  async assertCanManageStudent(user: AuthUser, studentId: string, db: PrismaService | Tx = this.prisma) {
    const student = await db.student.findFirst({
      where: { id: studentId, deletedAt: null },
      include: { user: { include: { profile: true } } },
    });
    if (!student) throw new NotFoundException('Không tìm thấy học sinh');
    if (isAdmin(user) || (isOffice(user) && student.schoolId === user.schoolId)) return student;
    const classIds = await this.manageableClassIds(user, db);
    const membership = await db.classMember.findFirst({
      where: { studentId, status: 'ACTIVE', classId: { in: classIds ?? [] } },
      select: { id: true },
    });
    // 404 thay vì 403: không tiết lộ sự tồn tại của học sinh ngoài phạm vi.
    if (!membership) throw new NotFoundException('Không tìm thấy học sinh');
    return student;
  }
}
