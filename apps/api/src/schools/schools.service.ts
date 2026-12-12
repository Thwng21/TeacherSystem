import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSchoolDto, UpdateSchoolDto } from './dto/schools.dto';

@Injectable()
export class SchoolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(user: AuthUser) {
    if (!isAdmin(user) && !user.schoolId) return [];
    return this.prisma.school.findMany({
      where: { deletedAt: null, ...(isAdmin(user) ? {} : { id: user.schoolId! }) },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, address: true, timezone: true },
    });
  }

  async create(actor: AuthUser, dto: CreateSchoolDto, meta: RequestMeta) {
    const school = await this.prisma.school.create({ data: dto });
    await this.audit.log({ actorId: actor.id, action: 'school.create', entityType: 'school', entityId: school.id, ip: meta.ip });
    return school;
  }

  async update(actor: AuthUser, id: string, dto: UpdateSchoolDto, meta: RequestMeta) {
    const exists = await this.prisma.school.findFirst({ where: { id, deletedAt: null } });
    if (!exists) throw new NotFoundException('Không tìm thấy trường');
    const school = await this.prisma.school.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: actor.id, action: 'school.update', entityType: 'school', entityId: id, ip: meta.ip });
    return school;
  }
}
