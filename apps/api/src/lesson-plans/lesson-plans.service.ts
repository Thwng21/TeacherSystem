import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LessonPhase, Prisma } from '@prisma/client';
import { schoolNameOf } from '../common/school-name';
import { AuditService } from '../audit/audit.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLessonPlanDto, LessonPlanQueryDto, SaveLessonPlanDto } from './dto/lesson-plans.dto';

export const PHASE_LABEL: Record<LessonPhase, string> = {
  WARM_UP: 'Mở đầu (Khởi động)',
  EXPLORE: 'Hình thành kiến thức mới',
  PRACTICE: 'Luyện tập',
  APPLY: 'Vận dụng',
  SUMMARY: 'Tổng kết, giao nhiệm vụ',
};

/** Khung 4 hoạt động theo Công văn 5512/BGDĐT-GDTrH (mỗi hoạt động: mục tiêu, nội dung, sản phẩm, tổ chức thực hiện). */
const CV5512: Prisma.LessonActivityCreateWithoutLessonPlanInput[] = [
  {
    phase: 'WARM_UP',
    order: 1,
    title: 'Hoạt động 1: Mở đầu',
    objective: 'Tạo hứng thú, huy động kiến thức đã có, xác định vấn đề cần giải quyết.',
    organization: 'Bước 1. Chuyển giao nhiệm vụ:\nBước 2. Thực hiện nhiệm vụ:\nBước 3. Báo cáo, thảo luận:\nBước 4. Kết luận, nhận định:',
    durationMinutes: 5,
  },
  {
    phase: 'EXPLORE',
    order: 2,
    title: 'Hoạt động 2: Hình thành kiến thức mới',
    organization: 'Bước 1. Chuyển giao nhiệm vụ:\nBước 2. Thực hiện nhiệm vụ:\nBước 3. Báo cáo, thảo luận:\nBước 4. Kết luận, nhận định:',
    durationMinutes: 20,
  },
  {
    phase: 'PRACTICE',
    order: 3,
    title: 'Hoạt động 3: Luyện tập',
    organization: 'Bước 1. Chuyển giao nhiệm vụ:\nBước 2. Thực hiện nhiệm vụ:\nBước 3. Báo cáo, thảo luận:\nBước 4. Kết luận, nhận định:',
    durationMinutes: 12,
  },
  {
    phase: 'APPLY',
    order: 4,
    title: 'Hoạt động 4: Vận dụng',
    organization: 'Bước 1. Chuyển giao nhiệm vụ:\nBước 2. Thực hiện nhiệm vụ:\nBước 3. Báo cáo, thảo luận:\nBước 4. Kết luận, nhận định:',
    durationMinutes: 8,
  },
];

const fullInclude = {
  activities: { orderBy: { order: 'asc' } },
  curriculumLesson: { select: { id: true, title: true, unit: { select: { title: true, code: true, curriculum: { select: { id: true, name: true } } } } } },
  versions: { orderBy: { version: 'desc' }, take: 20, select: { id: true, version: true, createdAt: true } },
} satisfies Prisma.LessonPlanInclude;

const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br/>');

/**
 * Giáo án:
 *  - Tạo theo khung CV 5512 hoặc để trống; gắn bài trong phân phối chương trình.
 *  - Lưu tự động (PUT) cập nhật bản hiện hành; "Lưu phiên bản" chụp lại toàn bộ để khôi phục sau.
 *  - Tải về Word (.doc) đúng bố cục giáo án để in/nộp tổ chuyên môn.
 */
@Injectable()
export class LessonPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async getOwned(user: AuthUser, id: string) {
    const p = await this.prisma.lessonPlan.findFirst({ where: { id, deletedAt: null }, include: fullInclude });
    if (!p || (p.teacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy giáo án');
    return p;
  }

  private async assertLesson(user: AuthUser, curriculumLessonId: string | null | undefined) {
    if (!curriculumLessonId) return;
    const ok = await this.prisma.curriculumLesson.findFirst({
      where: { id: curriculumLessonId, unit: { curriculum: { ownerTeacherId: user.teacherId ?? '', deletedAt: null } } },
      select: { id: true },
    });
    if (!ok) throw new BadRequestException('Bài học không thuộc phân phối chương trình của thầy cô');
  }

  async list(user: AuthUser, q: LessonPlanQueryDto) {
    if (!user.teacherId) return [];
    const rows = await this.prisma.lessonPlan.findMany({
      where: {
        teacherId: user.teacherId,
        deletedAt: null,
        gradeLevel: q.gradeLevel,
        ...(q.search ? { title: { contains: q.search, mode: 'insensitive' } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
      include: {
        curriculumLesson: { select: { title: true } },
        _count: { select: { activities: true, timetableEntries: true } },
      },
    });
    return rows.map((p) => ({
      id: p.id,
      title: p.title,
      subject: p.subject,
      gradeLevel: p.gradeLevel,
      durationMinutes: p.durationMinutes,
      status: p.status,
      isTemplate: p.isTemplate,
      version: p.version,
      curriculumLesson: p.curriculumLesson?.title ?? null,
      activities: p._count.activities,
      usedInLessons: p._count.timetableEntries,
      updatedAt: p.updatedAt,
    }));
  }

  get(user: AuthUser, id: string) {
    return this.getOwned(user, id);
  }

  async create(user: AuthUser, dto: CreateLessonPlanDto, meta: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới soạn giáo án');
    await this.assertLesson(user, dto.curriculumLessonId);
    const p = await this.prisma.lessonPlan.create({
      data: {
        teacherId: user.teacherId,
        title: dto.title,
        gradeLevel: dto.gradeLevel,
        durationMinutes: dto.durationMinutes ?? 45,
        curriculumLessonId: dto.curriculumLessonId ?? null,
        activities: { create: dto.template === 'BLANK' ? [] : CV5512 },
      },
    });
    await this.audit.log({ actorId: user.id, action: 'lesson_plan.create', entityType: 'lesson_plan', entityId: p.id, ip: meta.ip });
    return this.getOwned(user, p.id);
  }

  async save(user: AuthUser, id: string, dto: SaveLessonPlanDto) {
    await this.getOwned(user, id);
    await this.assertLesson(user, dto.curriculumLessonId);
    const t = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() ? v : null);
    await this.prisma.$transaction(async (tx) => {
      await tx.lessonPlan.update({
        where: { id },
        data: {
          title: dto.title,
          subject: dto.subject,
          gradeLevel: dto.gradeLevel,
          durationMinutes: dto.durationMinutes,
          curriculumLessonId: dto.curriculumLessonId,
          objectives: t(dto.objectives),
          knowledge: t(dto.knowledge),
          competencies: t(dto.competencies),
          qualities: t(dto.qualities),
          equipment: t(dto.equipment),
          materials: t(dto.materials),
          status: dto.status,
          isTemplate: dto.isTemplate,
        },
      });
      if (dto.activities) {
        await tx.lessonActivity.deleteMany({ where: { lessonPlanId: id } });
        if (dto.activities.length) {
          await tx.lessonActivity.createMany({
            data: dto.activities.map((a, i) => ({
              lessonPlanId: id,
              order: i + 1,
              phase: a.phase,
              title: a.title,
              objective: t(a.objective) ?? null,
              content: t(a.content) ?? null,
              organization: t(a.organization) ?? null,
              product: t(a.product) ?? null,
              assessment: t(a.assessment) ?? null,
              durationMinutes: a.durationMinutes,
            })),
          });
        }
      }
    });
    return this.getOwned(user, id);
  }

  private snapshot(p: Awaited<ReturnType<LessonPlansService['getOwned']>>) {
    const { versions: _v, curriculumLesson: _c, ...rest } = p;
    return JSON.parse(JSON.stringify(rest)) as Prisma.InputJsonValue;
  }

  async saveVersion(user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    const next = p.version + 1;
    await this.prisma.$transaction([
      this.prisma.lessonPlanVersion.create({ data: { lessonPlanId: id, version: p.version, snapshot: this.snapshot(p), createdById: user.id } }),
      this.prisma.lessonPlan.update({ where: { id }, data: { version: next } }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'lesson_plan.version', entityType: 'lesson_plan', entityId: id, metadata: { version: p.version }, ip: meta.ip });
    return this.getOwned(user, id);
  }

  async restoreVersion(user: AuthUser, id: string, versionId: string) {
    const current = await this.getOwned(user, id);
    const v = await this.prisma.lessonPlanVersion.findFirst({ where: { id: versionId, lessonPlanId: id } });
    if (!v) throw new NotFoundException('Không tìm thấy phiên bản');
    const s = v.snapshot as unknown as Record<string, unknown> & { activities?: Record<string, unknown>[] };
    // Lưu bản hiện tại trước khi khôi phục để không mất gì
    await this.prisma.lessonPlanVersion.upsert({
      where: { lessonPlanId_version: { lessonPlanId: id, version: current.version } },
      update: { snapshot: this.snapshot(current), createdById: user.id },
      create: { lessonPlanId: id, version: current.version, snapshot: this.snapshot(current), createdById: user.id },
    });
    const str = (k: string) => (typeof s[k] === 'string' ? (s[k] as string) : null);
    return this.save(user, id, {
      title: str('title') ?? current.title,
      objectives: str('objectives'),
      knowledge: str('knowledge'),
      competencies: str('competencies'),
      qualities: str('qualities'),
      equipment: str('equipment'),
      materials: str('materials'),
      activities: (s.activities ?? []).map((a) => ({
        phase: a.phase as LessonPhase,
        title: String(a.title ?? 'Hoạt động'),
        objective: (a.objective as string) ?? null,
        content: (a.content as string) ?? null,
        organization: (a.organization as string) ?? null,
        product: (a.product as string) ?? null,
        assessment: (a.assessment as string) ?? null,
        durationMinutes: Number(a.durationMinutes ?? 5),
      })),
    });
  }

  async duplicate(user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.getOwned(user, id);
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới sao chép được');
    const copy = await this.prisma.lessonPlan.create({
      data: {
        teacherId: user.teacherId,
        copiedFromId: p.id,
        curriculumLessonId: p.curriculumLessonId,
        title: `${p.title} (bản sao)`.slice(0, 200),
        subject: p.subject,
        gradeLevel: p.gradeLevel,
        durationMinutes: p.durationMinutes,
        objectives: p.objectives,
        knowledge: p.knowledge,
        competencies: p.competencies,
        qualities: p.qualities,
        equipment: p.equipment,
        materials: p.materials,
        activities: {
          create: p.activities.map((a) => ({
            phase: a.phase,
            order: a.order,
            title: a.title,
            objective: a.objective,
            content: a.content,
            organization: a.organization,
            product: a.product,
            assessment: a.assessment,
            durationMinutes: a.durationMinutes,
          })),
        },
      },
    });
    await this.audit.log({ actorId: user.id, action: 'lesson_plan.duplicate', entityType: 'lesson_plan', entityId: copy.id, metadata: { from: id }, ip: meta.ip });
    return { id: copy.id };
  }

  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    await this.prisma.lessonPlan.update({ where: { id }, data: { deletedAt: new Date(), status: 'ARCHIVED' } });
    await this.prisma.timetableEntry.updateMany({ where: { lessonPlanId: id }, data: { lessonPlanId: null } });
    await this.audit.log({ actorId: user.id, action: 'lesson_plan.delete', entityType: 'lesson_plan', entityId: id, ip: meta.ip });
    return { ok: true };
  }

  /** Giáo án dạng Word (HTML mà Word mở được) — bố cục theo CV 5512. */
  async exportDoc(user: AuthUser, id: string) {
    const p = await this.getOwned(user, id);
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: p.teacherId },
      select: { user: { select: { profile: { select: { fullName: true, preferences: true } } } } },
    });
    const section = (title: string, body: string | null) => (body ? `<p><b>${title}</b></p><p>${esc(body)}</p>` : '');
    const acts = p.activities
      .map(
        (a) => `
      <h3>${esc(a.title)} <span style="font-weight:normal">(${a.durationMinutes} phút)</span></h3>
      ${section('a) Mục tiêu:', a.objective)}
      ${section('b) Nội dung:', a.content)}
      ${section('c) Sản phẩm:', a.product)}
      ${section('d) Tổ chức thực hiện:', a.organization)}
      ${section('Đánh giá:', a.assessment)}`,
      )
      .join('');
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(p.title)}</title>
<style>
@page { size: 21cm 29.7cm; margin: 2cm 2cm 2cm 3cm; }
body { font-family: 'Times New Roman', serif; font-size: 13pt; line-height: 1.4; }
h1 { font-size: 15pt; text-align: center; text-transform: uppercase; margin: 6pt 0; }
h2 { font-size: 13pt; margin: 12pt 0 4pt; }
h3 { font-size: 13pt; margin: 10pt 0 4pt; }
p { margin: 2pt 0; }
.meta { text-align: center; font-style: italic; }
table.head { width: 100%; border-collapse: collapse; }
table.head td { vertical-align: top; width: 50%; }
</style></head><body>
<table class="head"><tr><td><b>${esc(schoolNameOf(teacher?.user.profile?.preferences) || 'Trường: ………………')}</b><br/>Tổ: ………………</td><td style="text-align:right">Họ và tên giáo viên:<br/><b>${esc(teacher?.user.profile?.fullName ?? '')}</b></td></tr></table>
<h1>${esc(p.title)}</h1>
<p class="meta">Môn học: ${esc(p.subject)}; lớp: ${p.gradeLevel}<br/>Thời gian thực hiện: ${p.durationMinutes} phút</p>
<h2>I. MỤC TIÊU</h2>
${section('1. Mục tiêu chung / Yêu cầu cần đạt:', p.objectives)}
${section('2. Về kiến thức:', p.knowledge)}
${section('3. Về năng lực:', p.competencies)}
${section('4. Về phẩm chất:', p.qualities)}
<h2>II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU</h2>
${section('1. Thiết bị dạy học:', p.equipment)}
${section('2. Học liệu:', p.materials)}
<h2>III. TIẾN TRÌNH DẠY HỌC</h2>
${acts || '<p>(Chưa có hoạt động)</p>'}
</body></html>`;
    const safe = p.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'giao-an';
    return { buffer: Buffer.from('\ufeff' + html, 'utf8'), filename: `${safe}.doc` };
  }
}
