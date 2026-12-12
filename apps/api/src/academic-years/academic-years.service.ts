import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { AcademicYearsQueryDto, CreateAcademicYearDto, TermInputDto, UpdateAcademicYearDto } from './dto/academic-years.dto';

const toDate = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

@Injectable()
export class AcademicYearsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser, q: AcademicYearsQueryDto) {
    let schoolId = q.schoolId;
    if (!isAdmin(user)) {
      if (!user.schoolId) return [];
      if (schoolId && schoolId !== user.schoolId) throw new ForbiddenException('Không có quyền xem trường này');
      schoolId = user.schoolId;
    }
    return this.prisma.academicYear.findMany({
      where: { schoolId },
      orderBy: { startDate: 'desc' },
      include: { terms: { orderBy: { order: 'asc' } }, _count: { select: { classes: { where: { deletedAt: null } } } } },
    });
  }

  private validateRange(start: Date, end: Date, terms: TermInputDto[] = []): void {
    if (end <= start) throw new BadRequestException('Ngày kết thúc năm học phải sau ngày bắt đầu');
    const orders = new Set<number>();
    for (const t of terms) {
      const ts = toDate(t.startDate);
      const te = toDate(t.endDate);
      if (te <= ts) throw new BadRequestException(`${t.name}: ngày kết thúc phải sau ngày bắt đầu`);
      if (ts < start || te > end) throw new BadRequestException(`${t.name} phải nằm trong năm học`);
      if (orders.has(t.order)) throw new BadRequestException('Thứ tự học kỳ bị trùng');
      orders.add(t.order);
    }
  }

  async create(actor: AuthUser, dto: CreateAcademicYearDto, meta: RequestMeta) {
    const school = await this.prisma.school.findFirst({ where: { id: dto.schoolId, deletedAt: null } });
    if (!school) throw new NotFoundException('Không tìm thấy trường');
    const start = toDate(dto.startDate);
    const end = toDate(dto.endDate);
    this.validateRange(start, end, dto.terms);
    const dup = await this.prisma.academicYear.findUnique({ where: { schoolId_name: { schoolId: dto.schoolId, name: dto.name } } });
    if (dup) throw new ConflictException(`Năm học ${dto.name} đã tồn tại`);

    return this.prisma.$transaction(async (tx) => {
      if (dto.isCurrent) {
        await tx.academicYear.updateMany({ where: { schoolId: dto.schoolId, isCurrent: true }, data: { isCurrent: false } });
      }
      const year = await tx.academicYear.create({
        data: {
          schoolId: dto.schoolId,
          name: dto.name,
          startDate: start,
          endDate: end,
          isCurrent: dto.isCurrent ?? false,
          terms: {
            create: (dto.terms ?? []).map((t) => ({ name: t.name, order: t.order, startDate: toDate(t.startDate), endDate: toDate(t.endDate) })),
          },
        },
        include: { terms: { orderBy: { order: 'asc' } } },
      });
      await this.audit.log({ actorId: actor.id, action: 'academic_year.create', entityType: 'academic_year', entityId: year.id, ip: meta.ip }, tx);
      return year;
    });
  }

  async update(actor: AuthUser, id: string, dto: UpdateAcademicYearDto, meta: RequestMeta) {
    const year = await this.prisma.academicYear.findUnique({ where: { id }, include: { terms: true } });
    if (!year) throw new NotFoundException('Không tìm thấy năm học');
    const start = dto.startDate ? toDate(dto.startDate) : year.startDate;
    const end = dto.endDate ? toDate(dto.endDate) : year.endDate;
    this.validateRange(start, end);
    const updated = await this.prisma.academicYear.update({ where: { id }, data: { startDate: start, endDate: end } });
    await this.audit.log({ actorId: actor.id, action: 'academic_year.update', entityType: 'academic_year', entityId: id, ip: meta.ip });
    return updated;
  }

  async setCurrent(actor: AuthUser, id: string, meta: RequestMeta) {
    const year = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!year) throw new NotFoundException('Không tìm thấy năm học');
    return this.prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({ where: { schoolId: year.schoolId, isCurrent: true }, data: { isCurrent: false } });
      const updated = await tx.academicYear.update({ where: { id }, data: { isCurrent: true } });
      await this.audit.log({ actorId: actor.id, action: 'academic_year.set_current', entityType: 'academic_year', entityId: id, ip: meta.ip }, tx);
      return updated;
    });
  }
}
