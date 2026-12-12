import { Inject, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuditQueryDto } from '../audit/dto/audit-query.dto';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { PrismaService } from '../prisma/prisma.service';

const TEACHER_ROLE = { roles: { some: { role: { code: { in: ['TEACHER', 'SYSTEM_ADMIN'] as ('TEACHER' | 'SYSTEM_ADMIN')[] } } } } };

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Số liệu tổng quan cho trang quản trị — đếm trực tiếp từ database, không ước lượng. */
  async overview() {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);

    const [teachersActive, pendingCount, studentsActive, studentsNeverLoggedIn, classesCurrent, lockedNow, loginsWeek, currentYears, pending] =
      await Promise.all([
        this.prisma.user.count({ where: { deletedAt: null, status: 'ACTIVE', ...TEACHER_ROLE } }),
        this.prisma.user.count({ where: { deletedAt: null, status: 'PENDING' } }),
        this.prisma.student.count({ where: { deletedAt: null, user: { status: 'ACTIVE', deletedAt: null } } }),
        this.prisma.student.count({ where: { deletedAt: null, user: { status: 'ACTIVE', deletedAt: null, lastLoginAt: null } } }),
        this.prisma.class.count({ where: { deletedAt: null, academicYear: { isCurrent: true } } }),
        this.prisma.user.count({ where: { deletedAt: null, lockedUntil: { gt: now } } }),
        this.prisma.auditLog.count({ where: { action: 'auth.login', createdAt: { gte: weekAgo } } }),
        this.prisma.academicYear.findMany({
          where: { isCurrent: true },
          select: { id: true, name: true, school: { select: { name: true, code: true } } },
        }),
        this.prisma.user.findMany({
          where: { deletedAt: null, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
          take: 50,
          select: { id: true, email: true, createdAt: true, profile: { select: { fullName: true } } },
        }),
      ]);

    const recent = await this.audit.list(Object.assign(new AuditQueryDto(), { page: 1, pageSize: 8, sortOrder: 'desc' as const }));

    return {
      registration: { enabled: this.config.registrationEnabled, requiresApproval: this.config.registrationRequiresApproval },
      counts: { teachersActive, pending: pendingCount, studentsActive, studentsNeverLoggedIn, classesCurrent, lockedNow, loginsWeek },
      currentYears: currentYears.map((y) => ({ id: y.id, name: y.name, school: y.school.name, schoolCode: y.school.code })),
      pending: pending.map((u) => ({ id: u.id, email: u.email, fullName: u.profile?.fullName ?? null, createdAt: u.createdAt })),
      recentActivity: recent.items,
    };
  }
}
