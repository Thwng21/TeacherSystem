import { Injectable } from '@nestjs/common';
import { AuthUser, isAdmin } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  /** Danh sách giáo viên đang hoạt động (cùng trường với người gọi, trừ admin). */
  async list(user: AuthUser) {
    if (!isAdmin(user) && !user.schoolId) return [];
    const rows = await this.prisma.teacher.findMany({
      where: { deletedAt: null, user: { deletedAt: null, status: 'ACTIVE' }, ...(isAdmin(user) ? {} : { schoolId: user.schoolId! }) },
      include: {
        user: { select: { email: true, profile: { select: { fullName: true, displayName: true, title: true } } } },
        _count: { select: { classes: { where: { unassignedAt: null, class: { deletedAt: null } } } } },
      },
    });
    return rows
      .map((t) => ({
        id: t.id,
        schoolId: t.schoolId,
        email: t.user.email,
        fullName: t.user.profile?.fullName ?? t.user.email,
        displayName: t.user.profile?.displayName ?? null,
        title: t.user.profile?.title ?? null,
        subjects: t.subjects,
        activeClassCount: t._count.classes,
      }))
      .sort((a, b) => (a.fullName ?? '').localeCompare(b.fullName ?? '', 'vi'));
  }
}
