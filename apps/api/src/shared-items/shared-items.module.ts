import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { gameItemCount, type GameData, type GameTemplate, withoutSignatures } from '@teacheros/shared';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import { paginate, PaginationQueryDto, skipTake } from '../common/dto/pagination.dto';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export const SHARED_KINDS = ['EXAM', 'GAME', 'LESSON_PLAN'] as const;
type SharedKind = (typeof SHARED_KINDS)[number];
const KIND_NAME: Record<SharedKind, string> = { EXAM: 'đề', GAME: 'trò chơi', LESSON_PLAN: 'giáo án' };
const EXAM_TYPES = ['QUIZ', 'EXERCISE', 'PAPER'] as const;

export class SharedQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(SHARED_KINDS)
  kind?: SharedKind;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number;

  @IsOptional()
  @IsIn(['others', 'mine'])
  scope?: 'others' | 'mine';

  @IsOptional()
  @IsIn(['new', 'popular'])
  sort?: 'new' | 'popular';
}

export class ShareMetaDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  subject?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number | null;

  /** Rỗng = mọi giáo viên trong trường */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  teacherIds?: string[];

  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}

export class ShareItemDto extends ShareMetaDto {
  @IsIn(SHARED_KINDS)
  kind: SharedKind;

  @IsUUID()
  itemId: string;
}

/** Bỏ mã liên kết tới ngân hàng câu hỏi riêng của người chia sẻ. */
const withoutBankId = (v: Prisma.JsonValue | null) => (Array.isArray(v) ? v.map((q) => (q && typeof q === 'object' && !Array.isArray(q) ? { ...q, bankId: undefined } : q)) : v);

/** Chia sẻ đề, trò chơi, giáo án giữa giáo viên cùng trường. Người nhận xem trước và chép về, bản gốc không đổi. */
@Injectable()
export class SharedItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private me(user: AuthUser) {
    if (!user.teacherId || !user.schoolId) throw new ForbiddenException('Chỉ giáo viên mới dùng kho chia sẻ');
    return { teacherId: user.teacherId, schoolId: user.schoolId };
  }

  private visible(user: AuthUser): Prisma.SharedItemWhereInput {
    const { teacherId, schoolId } = this.me(user);
    return { OR: [{ ownerId: teacherId }, { owner: { schoolId, deletedAt: null }, OR: [{ teacherIds: { isEmpty: true } }, { teacherIds: { has: teacherId } }] }] };
  }

  async teachers(user: AuthUser) {
    const { teacherId, schoolId } = this.me(user);
    const rows = await this.prisma.teacher.findMany({
      where: { schoolId, deletedAt: null, id: { not: teacherId }, user: { status: 'ACTIVE', deletedAt: null } },
      select: { id: true, subjects: true, user: { select: { profile: { select: { fullName: true } } } } },
    });
    return rows.map((t) => ({ id: t.id, fullName: t.user.profile?.fullName ?? 'Giáo viên', subjects: t.subjects })).sort((a, b) => a.fullName.localeCompare(b.fullName, 'vi'));
  }

  /** Bản gốc còn tồn tại hay không, theo từng loại. */
  private async sources(items: { kind: string; itemId: string }[]) {
    const ids = (k: SharedKind) => items.filter((i) => i.kind === k).map((i) => i.itemId);
    const work = [...ids('EXAM'), ...ids('GAME')];
    const plans = ids('LESSON_PLAN');
    const a = work.length ? await this.prisma.assignment.findMany({ where: { id: { in: work }, deletedAt: null }, select: { id: true, title: true, questionData: true, gameTemplate: true, gameData: true, type: true, timeLimitMinutes: true } }) : [];
    const p = plans.length ? await this.prisma.lessonPlan.findMany({ where: { id: { in: plans }, deletedAt: null }, select: { id: true, title: true, durationMinutes: true, _count: { select: { activities: true } } } }) : [];
    const out = new Map<string, { title: string; info: string }>();
    for (const x of a) {
      const n = x.gameTemplate ? gameItemCount(x.gameTemplate as GameTemplate, x.gameData as unknown as GameData) : Array.isArray(x.questionData) ? x.questionData.length : 0;
      out.set(x.id, { title: x.title, info: [n ? `${n} câu` : '', x.timeLimitMinutes ? `${x.timeLimitMinutes} phút` : '', x.type === 'PAPER' ? 'làm trên giấy' : ''].filter(Boolean).join(' · ') });
    }
    for (const x of p) out.set(x.id, { title: x.title, info: `${x._count.activities} hoạt động · ${x.durationMinutes} phút` });
    return out;
  }

  async list(user: AuthUser, q: SharedQueryDto) {
    const { teacherId } = this.me(user);
    const where: Prisma.SharedItemWhereInput = {
      AND: [
        this.visible(user),
        q.scope === 'mine' ? { ownerId: teacherId } : q.scope === 'others' ? { ownerId: { not: teacherId } } : {},
        q.kind ? { kind: q.kind } : {},
        q.gradeLevel ? { gradeLevel: q.gradeLevel } : {},
        q.search?.trim()
          ? { OR: [{ title: { contains: q.search.trim(), mode: 'insensitive' } }, { description: { contains: q.search.trim(), mode: 'insensitive' } }, { subject: { contains: q.search.trim(), mode: 'insensitive' } }] }
          : {},
      ],
    };
    const [rows, total] = await Promise.all([
      this.prisma.sharedItem.findMany({
        where,
        orderBy: q.sort === 'popular' ? [{ copyCount: 'desc' }, { createdAt: 'desc' }] : [{ createdAt: 'desc' }, { id: 'desc' }],
        ...skipTake(q),
        include: { owner: { select: { id: true, user: { select: { profile: { select: { fullName: true } } } } } } },
      }),
      this.prisma.sharedItem.count({ where }),
    ]);
    const src = await this.sources(rows);
    return paginate(
      rows.map((r) => ({
        id: r.id,
        kind: r.kind as SharedKind,
        itemId: r.ownerId === teacherId ? r.itemId : undefined,
        title: src.get(r.itemId)?.title ?? r.title,
        info: src.get(r.itemId)?.info ?? '',
        missing: !src.has(r.itemId),
        description: r.description,
        subject: r.subject,
        gradeLevel: r.gradeLevel,
        owner: r.owner.user.profile?.fullName ?? '',
        mine: r.ownerId === teacherId,
        teacherIds: r.ownerId === teacherId ? r.teacherIds : [],
        everyone: !r.teacherIds.length,
        copyCount: r.copyCount,
        createdAt: r.createdAt,
      })),
      total,
      q,
    );
  }

  private async source(kind: string, itemId: string, ownerId: string) {
    if (kind === 'LESSON_PLAN') {
      const plan = await this.prisma.lessonPlan.findFirst({ where: { id: itemId, teacherId: ownerId, deletedAt: null }, include: { activities: { orderBy: { order: 'asc' } } } });
      return plan ? { plan, work: null } : null;
    }
    const work = await this.prisma.assignment.findFirst({
      where: { id: itemId, teacherId: ownerId, deletedAt: null, ...(kind === 'GAME' ? { gameTemplate: { not: null } } : { gameTemplate: null, type: { in: [...EXAM_TYPES] } }) },
    });
    return work ? { plan: null, work } : null;
  }

  private async open(user: AuthUser, id: string) {
    const s = await this.prisma.sharedItem.findFirst({ where: { AND: [{ id }, this.visible(user)] }, include: { owner: { select: { userId: true, user: { select: { profile: { select: { fullName: true } } } } } } } });
    if (!s) throw new NotFoundException('Không tìm thấy nội dung chia sẻ');
    const src = await this.source(s.kind, s.itemId, s.ownerId);
    if (!src) throw new NotFoundException('Người chia sẻ đã xóa bản gốc');
    return { s, ...src };
  }

  /** Xem trước đầy đủ nội dung trước khi chép về. */
  async preview(user: AuthUser, id: string) {
    const { s, plan, work } = await this.open(user, id);
    return {
      id: s.id,
      kind: s.kind as SharedKind,
      title: plan?.title ?? work!.title,
      description: s.description,
      owner: s.owner.user.profile?.fullName ?? '',
      exam:
        work && !work.gameTemplate
          ? { instructions: work.description, totalPoints: Number(work.totalPoints), timeLimitMinutes: work.timeLimitMinutes, questions: (withoutBankId(work.questionData) ?? []) as Prisma.JsonValue }
          : null,
      game: work?.gameTemplate ? { template: work.gameTemplate, data: work.gameData, instructions: work.description } : null,
      plan: plan
        ? {
            subject: plan.subject,
            gradeLevel: plan.gradeLevel,
            durationMinutes: plan.durationMinutes,
            objectives: plan.objectives,
            knowledge: plan.knowledge,
            competencies: plan.competencies,
            qualities: plan.qualities,
            equipment: plan.equipment,
            materials: plan.materials,
            activities: plan.activities.map((a) => ({ phase: a.phase, title: a.title, objective: a.objective, content: a.content, organization: a.organization, product: a.product, assessment: a.assessment, durationMinutes: a.durationMinutes })),
          }
        : null,
    };
  }

  private async checkTeachers(schoolId: string, teacherId: string, ids: string[] | undefined) {
    const list = [...new Set(ids ?? [])].filter((id) => id !== teacherId);
    if (ids?.length && !list.length) throw new BadRequestException('Hãy chọn ít nhất một đồng nghiệp');
    if (list.length && (await this.prisma.teacher.count({ where: { id: { in: list }, schoolId, deletedAt: null } })) !== list.length) throw new BadRequestException('Có giáo viên không thuộc trường của thầy cô');
    return list;
  }

  private async tell(user: AuthUser, id: string, kind: SharedKind, title: string, teacherIds: string[]) {
    if (!teacherIds.length) return;
    const [to, me] = await Promise.all([
      this.prisma.teacher.findMany({ where: { id: { in: teacherIds } }, select: { userId: true } }),
      this.prisma.teacher.findUnique({ where: { id: user.teacherId! }, select: { user: { select: { profile: { select: { fullName: true } } } } } }),
    ]);
    await this.notifications.notify({
      type: 'SYSTEM',
      title: `${me?.user.profile?.fullName ?? 'Đồng nghiệp'} chia sẻ ${KIND_NAME[kind]} với thầy cô`,
      body: title,
      link: `/teacher/shared?open=${id}`,
      senderId: user.id,
      userIds: to.map((t) => t.userId),
      key: `share:${id}`,
    });
  }

  async share(user: AuthUser, dto: ShareItemDto, m: RequestMeta) {
    const { teacherId, schoolId } = this.me(user);
    const src = await this.source(dto.kind, dto.itemId, teacherId);
    if (!src) throw new NotFoundException('Không tìm thấy nội dung cần chia sẻ');
    if (dto.kind === 'EXAM' && !(Array.isArray(src.work!.questionData) && src.work!.questionData.length)) throw new BadRequestException('Đề chưa có câu hỏi nào');
    const teacherIds = await this.checkTeachers(schoolId, teacherId, dto.teacherIds);
    const title = src.plan?.title ?? src.work!.title;
    const data = {
      title,
      description: dto.description?.trim() || null,
      subject: dto.subject?.trim() || src.plan?.subject || 'Tin học',
      gradeLevel: dto.gradeLevel ?? src.plan?.gradeLevel ?? null,
      teacherIds,
    };
    const s = await this.prisma.sharedItem.upsert({ where: { kind_itemId: { kind: dto.kind, itemId: dto.itemId } }, create: { kind: dto.kind, itemId: dto.itemId, ownerId: teacherId, ...data }, update: data });
    await this.audit.log({ actorId: user.id, action: 'shared.create', entityType: 'shared_item', entityId: s.id, metadata: { kind: dto.kind, to: teacherIds.length }, ip: m.ip });
    if (dto.notify !== false) await this.tell(user, s.id, dto.kind, title, teacherIds);
    return { id: s.id };
  }

  async update(user: AuthUser, id: string, dto: ShareMetaDto) {
    const { teacherId, schoolId } = this.me(user);
    const s = await this.prisma.sharedItem.findFirst({ where: { id, ownerId: teacherId } });
    if (!s) throw new NotFoundException('Không tìm thấy nội dung chia sẻ');
    const teacherIds = dto.teacherIds ? await this.checkTeachers(schoolId, teacherId, dto.teacherIds) : undefined;
    await this.prisma.sharedItem.update({
      where: { id },
      data: {
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.subject?.trim() ? { subject: dto.subject.trim() } : {}),
        ...(dto.gradeLevel !== undefined ? { gradeLevel: dto.gradeLevel } : {}),
        ...(teacherIds ? { teacherIds } : {}),
      },
    });
    const added = teacherIds?.filter((t) => !s.teacherIds.includes(t)) ?? [];
    if (dto.notify !== false) await this.tell(user, id, s.kind as SharedKind, s.title, added);
    return { id };
  }

  async remove(user: AuthUser, id: string, m: RequestMeta) {
    const { teacherId } = this.me(user);
    const r = await this.prisma.sharedItem.deleteMany({ where: { id, ownerId: teacherId } });
    if (!r.count) throw new NotFoundException('Không tìm thấy nội dung chia sẻ');
    await this.audit.log({ actorId: user.id, action: 'shared.remove', entityType: 'shared_item', entityId: id, ip: m.ip });
  }

  async copy(user: AuthUser, id: string, m: RequestMeta) {
    const { teacherId } = this.me(user);
    const { s, plan, work } = await this.open(user, id);
    if (s.ownerId === teacherId) throw new BadRequestException('Đây là nội dung của thầy cô, hãy dùng nút Nhân bản ở trang gốc');
    const from = s.owner.user.profile?.fullName;
    let copyId: string;
    if (plan) {
      const c = await this.prisma.lessonPlan.create({
        data: {
          teacherId,
          title: plan.title,
          subject: plan.subject,
          gradeLevel: plan.gradeLevel,
          durationMinutes: plan.durationMinutes,
          objectives: plan.objectives,
          knowledge: plan.knowledge,
          competencies: plan.competencies,
          qualities: plan.qualities,
          equipment: plan.equipment,
          materials: plan.materials,
          activities: {
            create: plan.activities.map(({ phase, order, title, objective, content, organization, product, assessment, durationMinutes }) => ({ phase, order, title, objective, content, organization, product, assessment, durationMinutes })),
          },
        },
      });
      copyId = c.id;
    } else {
      const w = work!;
      const c = await this.prisma.assignment.create({
        data: {
          teacherId,
          title: w.title,
          description: w.description,
          type: w.type,
          status: 'DRAFT',
          assessmentKind: w.assessmentKind,
          totalPoints: w.totalPoints,
          timeLimitMinutes: w.timeLimitMinutes,
          maxAttempts: w.maxAttempts,
          resultVisibility: w.resultVisibility,
          shuffleQuestions: w.shuffleQuestions,
          shuffleOptions: w.shuffleOptions,
          gameTemplate: w.gameTemplate,
          gameData: (w.gameData as Prisma.InputJsonValue) ?? Prisma.DbNull,
          questionData: (withoutBankId(w.questionData) as Prisma.InputJsonValue) ?? Prisma.DbNull,
          paperLayout: (withoutSignatures(w.paperLayout) as Prisma.InputJsonValue) ?? Prisma.DbNull,
        },
      });
      copyId = c.id;
    }
    await this.prisma.sharedItem.update({ where: { id }, data: { copyCount: { increment: 1 }, updatedAt: s.updatedAt } });
    await this.audit.log({ actorId: user.id, action: 'shared.copy', entityType: 'shared_item', entityId: id, metadata: { kind: s.kind, copyId }, ip: m.ip });
    return { kind: s.kind as SharedKind, id: copyId, from };
  }
}

@ApiTags('Shared items')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('shared')
export class SharedItemsController {
  constructor(private readonly shared: SharedItemsService) {}

  @Get()
  @ApiOperation({ summary: 'Kho đề, trò chơi, giáo án được chia sẻ trong trường' })
  list(@CurrentUser() user: AuthUser, @Query() q: SharedQueryDto) {
    return this.shared.list(user, q);
  }

  @Get('teachers')
  teachers(@CurrentUser() user: AuthUser) {
    return this.shared.teachers(user);
  }

  @Get(':id')
  preview(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shared.preview(user, id);
  }

  @Post()
  share(@CurrentUser() user: AuthUser, @Body() dto: ShareItemDto, @ReqMeta() m: RequestMeta) {
    return this.shared.share(user, dto, m);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShareMetaDto) {
    return this.shared.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() m: RequestMeta) {
    return this.shared.remove(user, id, m);
  }

  @Post(':id/copy')
  copy(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() m: RequestMeta) {
    return this.shared.copy(user, id, m);
  }
}

@Module({ controllers: [SharedItemsController], providers: [SharedItemsService] })
export class SharedItemsModule {}
