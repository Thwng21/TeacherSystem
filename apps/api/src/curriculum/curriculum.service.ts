import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { AssignClassesDto, CreateCurriculumDto, SaveStructureDto, UpdateCurriculumDto } from './dto/curriculum.dto';
import { parseOutline } from './outline';

const todayVN = () => new Date(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10) + 'T00:00:00.000Z');

/**
 * Phân phối chương trình (kế hoạch dạy học theo năm):
 *  - Mỗi giáo viên tự tạo/sao chép bộ của mình (không cài cứng theo SGK).
 *  - Gán cho lớp → tiến độ lớp = các bài đã được đánh dấu "Đã dạy" trên thời khóa biểu (tiết có liên kết bài học).
 *  - Chậm tiến độ = bài có tuần dự kiến ≤ tuần hiện tại của năm học mà lớp chưa dạy.
 */
@Injectable()
export class CurriculumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private async getOwned(user: AuthUser, id: string) {
    const c = await this.prisma.curriculum.findFirst({ where: { id, deletedAt: null }, include: { academicYear: true } });
    if (!c || (c.ownerTeacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy phân phối chương trình');
    return c;
  }

  /** Tuần thứ mấy của năm học (1-based) */
  private async currentWeek(schoolId: string, academicYearId: string | null) {
    const year = academicYearId
      ? await this.prisma.academicYear.findUnique({ where: { id: academicYearId } })
      : await this.prisma.academicYear.findFirst({ where: { schoolId, isCurrent: true } });
    if (!year) return null;
    const diff = todayVN().getTime() - year.startDate.getTime();
    if (diff < 0) return 0;
    return Math.floor(diff / (7 * 86400_000)) + 1;
  }

  private async progressFor(curriculumId: string, classIds: string[]) {
    if (!classIds.length) return new Map<string, { taught: Set<string>; planned: Set<string> }>();
    const entries = await this.prisma.timetableEntry.findMany({
      where: { classId: { in: classIds }, curriculumLesson: { unit: { curriculumId } }, status: { in: ['TAUGHT', 'SCHEDULED', 'MAKEUP'] } },
      select: { classId: true, curriculumLessonId: true, status: true },
    });
    const map = new Map<string, { taught: Set<string>; planned: Set<string> }>();
    for (const id of classIds) map.set(id, { taught: new Set(), planned: new Set() });
    for (const e of entries) {
      const m = map.get(e.classId)!;
      if (e.status === 'TAUGHT') m.taught.add(e.curriculumLessonId!);
      else m.planned.add(e.curriculumLessonId!);
    }
    return map;
  }

  async list(user: AuthUser) {
    if (!user.teacherId) return [];
    const rows = await this.prisma.curriculum.findMany({
      where: { ownerTeacherId: user.teacherId, deletedAt: null },
      orderBy: [{ status: 'asc' }, { gradeLevel: 'asc' }, { updatedAt: 'desc' }],
      include: {
        academicYear: { select: { name: true } },
        classes: { include: { class: { select: { id: true, name: true, deletedAt: true } } } },
        units: { select: { lessons: { select: { id: true, periods: true } } } },
      },
    });
    const result = [];
    for (const c of rows) {
      const lessons = c.units.flatMap((u) => u.lessons);
      const classes = c.classes.filter((x) => !x.class.deletedAt);
      const prog = await this.progressFor(
        c.id,
        classes.map((x) => x.classId),
      );
      result.push({
        id: c.id,
        name: c.name,
        subject: c.subject,
        gradeLevel: c.gradeLevel,
        textbookSeries: c.textbookSeries,
        status: c.status,
        academicYear: c.academicYear?.name ?? null,
        units: c.units.length,
        lessons: lessons.length,
        periods: lessons.reduce((a, l) => a + l.periods, 0),
        classes: classes.map((x) => ({ id: x.class.id, name: x.class.name, taught: prog.get(x.classId)?.taught.size ?? 0 })),
        updatedAt: c.updatedAt,
      });
    }
    return result;
  }

  async get(user: AuthUser, id: string) {
    const c = await this.getOwned(user, id);
    const [units, classes] = await Promise.all([
      this.prisma.curriculumUnit.findMany({ where: { curriculumId: id }, orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } }),
      this.prisma.classCurriculum.findMany({ where: { curriculumId: id, class: { deletedAt: null } }, include: { class: { select: { id: true, name: true } } } }),
    ]);
    const prog = await this.progressFor(
      id,
      classes.map((x) => x.classId),
    );
    const week = await this.currentWeek(c.schoolId, c.academicYearId);
    const allLessons = units.flatMap((u) => u.lessons);
    return {
      id: c.id,
      name: c.name,
      subject: c.subject,
      gradeLevel: c.gradeLevel,
      textbookSeries: c.textbookSeries,
      framework: c.framework,
      status: c.status,
      academicYearId: c.academicYearId,
      academicYear: c.academicYear?.name ?? null,
      currentWeek: week,
      units: units.map((u) => ({
        id: u.id,
        code: u.code,
        title: u.title,
        lessons: u.lessons.map((l) => ({ id: l.id, title: l.title, periods: l.periods, plannedWeek: l.plannedWeek, objectives: l.objectives })),
      })),
      classes: classes.map((x) => {
        const p = prog.get(x.classId)!;
        const behind = week ? allLessons.filter((l) => l.plannedWeek && l.plannedWeek < week && !p.taught.has(l.id)).length : 0;
        return { id: x.class.id, name: x.class.name, taught: [...p.taught], planned: [...p.planned], behind };
      }),
    };
  }

  async create(user: AuthUser, dto: CreateCurriculumDto, meta: RequestMeta) {
    if (!user.teacherId || !user.schoolId) throw new ForbiddenException('Chỉ giáo viên mới tạo được phân phối chương trình');
    const yearId =
      dto.academicYearId ?? (await this.prisma.academicYear.findFirst({ where: { schoolId: user.schoolId, isCurrent: true }, select: { id: true } }))?.id ?? null;
    const outline = dto.outline ? parseOutline(dto.outline) : [];
    if (outline.length > 40) throw new BadRequestException('Tối đa 40 chủ đề');
    const c = await this.prisma.curriculum.create({
      data: {
        ownerTeacherId: user.teacherId,
        schoolId: user.schoolId,
        academicYearId: yearId,
        name: dto.name,
        gradeLevel: dto.gradeLevel,
        subject: dto.subject ?? 'Tin học',
        textbookSeries: dto.textbookSeries ?? null,
        status: 'ACTIVE',
        units: {
          create: outline.map((u, i) => ({
            order: i + 1,
            code: u.code,
            title: u.title,
            lessons: { create: u.lessons.slice(0, 80).map((l, k) => ({ order: k + 1, title: l.title, periods: l.periods, plannedWeek: l.plannedWeek })) },
          })),
        },
      },
    });
    await this.audit.log({ actorId: user.id, action: 'curriculum.create', entityType: 'curriculum', entityId: c.id, ip: meta.ip });
    return this.get(user, c.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateCurriculumDto) {
    await this.getOwned(user, id);
    await this.prisma.curriculum.update({
      where: { id },
      data: {
        name: dto.name,
        gradeLevel: dto.gradeLevel,
        subject: dto.subject,
        textbookSeries: dto.textbookSeries,
        academicYearId: dto.academicYearId,
        status: dto.status,
      },
    });
    return this.get(user, id);
  }

  /** Lưu toàn bộ cấu trúc chủ đề/bài học (thêm, sửa, xóa, sắp xếp lại) trong một giao dịch. */
  async saveStructure(user: AuthUser, id: string, dto: SaveStructureDto, meta: RequestMeta) {
    await this.getOwned(user, id);
    const totalLessons = dto.units.reduce((a, u) => a + u.lessons.length, 0);
    if (totalLessons > 300) throw new BadRequestException('Tối đa 300 bài học');
    await this.prisma.$transaction(
      async (tx) => {
        const existingUnits = await tx.curriculumUnit.findMany({ where: { curriculumId: id }, include: { lessons: { select: { id: true } } } });
        const unitIds = new Set(existingUnits.map((u) => u.id));
        const lessonIds = new Set(existingUnits.flatMap((u) => u.lessons.map((l) => l.id)));
        const keepUnits = new Set(dto.units.map((u) => u.id).filter((x): x is string => !!x && unitIds.has(x)));
        const keepLessons = new Set(dto.units.flatMap((u) => u.lessons.map((l) => l.id)).filter((x): x is string => !!x && lessonIds.has(x)));

        await tx.curriculumLesson.deleteMany({ where: { unit: { curriculumId: id }, id: { notIn: [...keepLessons] } } });
        await tx.curriculumUnit.deleteMany({ where: { curriculumId: id, id: { notIn: [...keepUnits] } } });
        // Đẩy thứ tự cũ ra số âm để tránh trùng (unique order) khi sắp xếp lại
        let n = 0;
        for (const uid of keepUnits) await tx.curriculumUnit.update({ where: { id: uid }, data: { order: -1000 - n++ } });
        for (const lid of keepLessons) await tx.curriculumLesson.update({ where: { id: lid }, data: { order: -1000 - n++ } });

        for (const [i, u] of dto.units.entries()) {
          const unit =
            u.id && keepUnits.has(u.id)
              ? await tx.curriculumUnit.update({ where: { id: u.id }, data: { order: i + 1, code: u.code ?? null, title: u.title } })
              : await tx.curriculumUnit.create({ data: { curriculumId: id, order: i + 1, code: u.code ?? null, title: u.title } });
          for (const [k, l] of u.lessons.entries()) {
            const data = { unitId: unit.id, order: k + 1, title: l.title, periods: l.periods, plannedWeek: l.plannedWeek ?? null, objectives: l.objectives?.trim() || null };
            if (l.id && keepLessons.has(l.id)) await tx.curriculumLesson.update({ where: { id: l.id }, data });
            else await tx.curriculumLesson.create({ data });
          }
        }
        await tx.curriculum.update({ where: { id }, data: { updatedAt: new Date() } });
      },
      { timeout: 30_000 },
    );
    await this.audit.log({ actorId: user.id, action: 'curriculum.structure', entityType: 'curriculum', entityId: id, metadata: { lessons: totalLessons }, ip: meta.ip });
    return this.get(user, id);
  }

  async appendOutline(user: AuthUser, id: string, outline: string) {
    await this.getOwned(user, id);
    const parsed = parseOutline(outline);
    if (!parsed.length) throw new BadRequestException('Không đọc được chủ đề/bài học nào từ nội dung dán');
    const last = await this.prisma.curriculumUnit.findFirst({ where: { curriculumId: id }, orderBy: { order: 'desc' }, select: { order: true } });
    let order = last?.order ?? 0;
    for (const u of parsed) {
      await this.prisma.curriculumUnit.create({
        data: {
          curriculumId: id,
          order: ++order,
          code: u.code,
          title: u.title,
          lessons: { create: u.lessons.slice(0, 80).map((l, k) => ({ order: k + 1, title: l.title, periods: l.periods, plannedWeek: l.plannedWeek })) },
        },
      });
    }
    return this.get(user, id);
  }

  async duplicate(user: AuthUser, id: string, meta: RequestMeta) {
    const src = await this.getOwned(user, id);
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới sao chép được');
    const units = await this.prisma.curriculumUnit.findMany({ where: { curriculumId: id }, orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } });
    const copy = await this.prisma.curriculum.create({
      data: {
        ownerTeacherId: user.teacherId,
        schoolId: src.schoolId,
        academicYearId: src.academicYearId,
        copiedFromId: src.id,
        name: `${src.name} (bản sao)`.slice(0, 200),
        subject: src.subject,
        gradeLevel: src.gradeLevel,
        framework: src.framework,
        textbookSeries: src.textbookSeries,
        status: 'DRAFT',
        units: {
          create: units.map((u) => ({
            order: u.order,
            code: u.code,
            title: u.title,
            description: u.description,
            lessons: { create: u.lessons.map((l) => ({ order: l.order, title: l.title, periods: l.periods, plannedWeek: l.plannedWeek, objectives: l.objectives, content: l.content })) },
          })),
        },
      },
    });
    await this.audit.log({ actorId: user.id, action: 'curriculum.duplicate', entityType: 'curriculum', entityId: copy.id, metadata: { from: id }, ip: meta.ip });
    return { id: copy.id };
  }

  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    await this.prisma.$transaction([
      this.prisma.classCurriculum.deleteMany({ where: { curriculumId: id } }),
      this.prisma.curriculum.update({ where: { id }, data: { deletedAt: new Date(), status: 'ARCHIVED' } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'curriculum.delete', entityType: 'curriculum', entityId: id, ip: meta.ip });
    return { ok: true };
  }

  async assignClasses(user: AuthUser, id: string, dto: AssignClassesDto) {
    await this.getOwned(user, id);
    for (const cid of dto.classIds) await this.access.assertCanManageClass(user, cid);
    await this.prisma.$transaction([
      this.prisma.classCurriculum.deleteMany({ where: { curriculumId: id, classId: { notIn: dto.classIds } } }),
      ...dto.classIds.map((classId) =>
        this.prisma.classCurriculum.upsert({ where: { classId_curriculumId: { classId, curriculumId: id } }, update: {}, create: { classId, curriculumId: id } }),
      ),
    ]);
    return this.get(user, id);
  }

  /** Bài học của các phân phối gán cho lớp — để chọn "bài dạy" khi xếp tiết. */
  async lessonsForClass(user: AuthUser, classId: string) {
    await this.access.assertCanManageClass(user, classId);
    const links = await this.prisma.classCurriculum.findMany({
      where: { classId, curriculum: { deletedAt: null, ...(user.teacherId ? { ownerTeacherId: user.teacherId } : {}) } },
      include: {
        curriculum: {
          select: {
            id: true,
            name: true,
            units: { orderBy: { order: 'asc' }, select: { code: true, title: true, lessons: { orderBy: { order: 'asc' }, select: { id: true, title: true, periods: true, plannedWeek: true } } } },
          },
        },
      },
    });
    const taught = await this.prisma.timetableEntry.groupBy({
      by: ['curriculumLessonId'],
      where: { classId, status: 'TAUGHT', curriculumLessonId: { not: null } },
      _count: { _all: true },
    });
    const count = new Map(taught.map((t) => [t.curriculumLessonId!, t._count._all]));
    return links.map((l) => ({
      id: l.curriculum.id,
      name: l.curriculum.name,
      units: l.curriculum.units.map((u) => ({
        code: u.code,
        title: u.title,
        lessons: u.lessons.map((x) => ({ ...x, taughtPeriods: count.get(x.id) ?? 0 })),
      })),
    }));
  }

  previewOutline(outline: string) {
    return parseOutline(outline);
  }
}

export type CurriculumDetail = Prisma.PromiseReturnType<CurriculumService['get']>;
