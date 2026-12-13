import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ResourceType } from '@prisma/client';
import { getLibLesson, LIB_FILE_EXTENSIONS, LIB_MAX_FILE_MB } from '@teacheros/shared';
import { extname } from 'node:path';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { StorageService } from '../files/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateResourceDto, ShareDto, UpdateResourceDto } from './dto/library.dto';

const TYPE_BY_EXT: Record<string, ResourceType> = {
  '.pdf': 'PDF',
  '.doc': 'DOCX',
  '.docx': 'DOCX',
  '.ppt': 'PPTX',
  '.pptx': 'PPTX',
  '.png': 'IMAGE',
  '.jpg': 'IMAGE',
  '.jpeg': 'IMAGE',
  '.gif': 'IMAGE',
  '.webp': 'IMAGE',
  '.mp4': 'VIDEO',
  '.sb3': 'SCRATCH',
};

const withRefs = {
  file: { select: { originalName: true, sizeBytes: true, mimeType: true } },
  shares: { where: { class: { deletedAt: null } }, include: { class: { select: { id: true, name: true } } }, orderBy: { sharedAt: 'asc' } },
} satisfies Prisma.ResourceInclude;
type ResourceRow = Prisma.ResourceGetPayload<{ include: typeof withRefs }>;

/**
 * Kho học liệu.
 *  - Bài trong danh mục (LIB_LESSONS) giao cho lớp = một Resource(type=LESSON, lessonKey) + resource_shares.
 *  - Tài liệu riêng của giáo viên (file hoặc link), có thể gắn vào một bài (lessonKey) và/hoặc giao thẳng cho lớp.
 *  - Học sinh thấy tài liệu được giao cho lớp mình đang học; bài được giao kèm luôn tài liệu thầy gắn vào bài đó.
 */
@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
  ) {}

  private shape(r: ResourceRow) {
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      type: r.type,
      url: r.url,
      lessonKey: r.lessonKey,
      gradeLevel: r.gradeLevel,
      file: r.file ? { name: r.file.originalName, size: r.file.sizeBytes, mime: r.file.mimeType } : null,
      classes: r.shares.map((s) => ({ id: s.class.id, name: s.class.name, sharedAt: s.sharedAt })),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private async getOwned(user: AuthUser, id: string) {
    const r = await this.prisma.resource.findFirst({ where: { id, deletedAt: null }, include: withRefs });
    if (!r || (r.ownerId !== user.id && !isAdmin(user))) throw new NotFoundException('Không tìm thấy tài liệu');
    return r;
  }

  private checkLesson(key: string | undefined | null) {
    if (!key) return null;
    const l = getLibLesson(key);
    if (!l) throw new BadRequestException('Bài học không có trong danh mục');
    return l;
  }

  async list(user: AuthUser, lessonKey?: string) {
    const rows = await this.prisma.resource.findMany({
      where: { ownerId: user.id, deletedAt: null, ...(lessonKey ? { lessonKey } : {}) },
      include: withRefs,
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => this.shape(r));
  }

  async create(user: AuthUser, dto: CreateResourceDto, file: Express.Multer.File | undefined, meta: RequestMeta) {
    const lesson = this.checkLesson(dto.lessonKey);
    if (!file && !dto.url) throw new BadRequestException('Chọn file để tải lên hoặc nhập đường link');
    let fileId: string | null = null;
    let type: ResourceType = 'LINK';
    if (file) {
      const saved = await this.storage.save(file, user.id, LIB_FILE_EXTENSIONS, LIB_MAX_FILE_MB * 1024 * 1024, 'lib/');
      fileId = saved.id;
      type = TYPE_BY_EXT[extname(saved.storageKey).toLowerCase()] ?? 'OTHER';
    }
    const r = await this.prisma.resource.create({
      data: {
        ownerId: user.id,
        title: dto.title,
        description: dto.description?.trim() || null,
        type,
        url: file ? null : dto.url,
        fileId,
        lessonKey: lesson?.slug ?? null,
        gradeLevel: dto.gradeLevel ?? lesson?.grade ?? null,
      },
      include: withRefs,
    });
    await this.audit.log({ actorId: user.id, action: 'library.create', entityType: 'resource', entityId: r.id, metadata: { type }, ip: meta.ip });
    return this.shape(r);
  }

  async update(user: AuthUser, id: string, dto: UpdateResourceDto) {
    const r = await this.getOwned(user, id);
    const next = await this.prisma.resource.update({
      where: { id: r.id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.gradeLevel !== undefined ? { gradeLevel: dto.gradeLevel } : {}),
      },
      include: withRefs,
    });
    return this.shape(next);
  }

  /** Xoá tài liệu (và thu hồi khỏi mọi lớp). File trên đĩa được xoá luôn. */
  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    const r = await this.getOwned(user, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.resourceShare.deleteMany({ where: { resourceId: r.id } });
      await tx.resource.update({ where: { id: r.id }, data: { deletedAt: new Date(), fileId: null } });
      await this.audit.log({ actorId: user.id, action: 'library.delete', entityType: 'resource', entityId: r.id, ip: meta.ip }, tx);
    });
    await this.storage.remove(r.fileId);
  }

  async ownerFile(user: AuthUser, id: string) {
    const r = await this.getOwned(user, id);
    if (!r.fileId) throw new NotFoundException('Tài liệu này không có file');
    return this.storage.stream(r.fileId);
  }

  private async addShares(user: AuthUser, resourceId: string, classIds: string[], meta: RequestMeta) {
    const ids = [...new Set(classIds)];
    for (const classId of ids) await this.access.assertCanManageClass(user, classId);
    await this.prisma.resourceShare.createMany({ data: ids.map((classId) => ({ resourceId, classId })), skipDuplicates: true });
    await this.prisma.resource.update({ where: { id: resourceId }, data: { visibility: 'CLASSES' } });
    await this.audit.log({ actorId: user.id, action: 'library.share', entityType: 'resource', entityId: resourceId, metadata: { classes: ids.length }, ip: meta.ip });
    const r = await this.prisma.resource.findUnique({ where: { id: resourceId }, select: { title: true } });
    await this.notifications.notifyClasses(ids, {
      type: 'TEACHER_ANNOUNCEMENT',
      title: `Tài liệu mới: ${r?.title ?? ''}`,
      body: 'Thầy/cô vừa chia sẻ tài liệu cho lớp em.',
      link: `/student/library/${resourceId}`,
      senderId: user.id,
      key: `share:${resourceId}`,
    });
  }

  /** Giao một bài trong danh mục cho lớp (tạo bản ghi “bài được giao” nếu chưa có). */
  async shareLesson(user: AuthUser, slug: string, dto: ShareDto, meta: RequestMeta) {
    const lesson = this.checkLesson(slug)!;
    let r = await this.prisma.resource.findFirst({ where: { ownerId: user.id, type: 'LESSON', lessonKey: lesson.slug, deletedAt: null } });
    r ??= await this.prisma.resource.create({
      data: {
        ownerId: user.id,
        type: 'LESSON',
        lessonKey: lesson.slug,
        gradeLevel: lesson.grade,
        title: `Tin học ${lesson.grade}${lesson.no ? ` – Bài ${lesson.no}` : ''}: ${lesson.title}`,
      },
    });
    if (dto.note !== undefined) await this.prisma.resource.update({ where: { id: r.id }, data: { description: dto.note.trim() || null } });
    await this.addShares(user, r.id, dto.classIds, meta);
    return this.shape(await this.getOwned(user, r.id));
  }

  async share(user: AuthUser, id: string, dto: ShareDto, meta: RequestMeta) {
    const r = await this.getOwned(user, id);
    if (dto.note !== undefined) await this.prisma.resource.update({ where: { id: r.id }, data: { description: dto.note.trim() || null } });
    await this.addShares(user, r.id, dto.classIds, meta);
    return this.shape(await this.getOwned(user, r.id));
  }

  async unshare(user: AuthUser, id: string, classId: string, meta: RequestMeta) {
    const r = await this.getOwned(user, id);
    await this.access.assertCanManageClass(user, classId);
    await this.prisma.resourceShare.deleteMany({ where: { resourceId: r.id, classId } });
    await this.audit.log({ actorId: user.id, action: 'library.unshare', entityType: 'resource', entityId: r.id, metadata: { classId }, ip: meta.ip });
    return this.shape(await this.getOwned(user, r.id));
  }

  // ─────────────────────────── Học sinh ───────────────────────────

  private async studentClasses(user: AuthUser) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({
      where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } },
      select: { classId: true, class: { select: { name: true } } },
    });
    return ms;
  }

  private ownerName(ownerId: string) {
    return this.prisma.profile.findUnique({ where: { userId: ownerId }, select: { fullName: true, displayName: true } }).then((p) => p?.displayName || p?.fullName || null);
  }

  async studentList(user: AuthUser) {
    const ms = await this.studentClasses(user);
    const shares = await this.prisma.resourceShare.findMany({
      where: { classId: { in: ms.map((m) => m.classId) }, resource: { deletedAt: null } },
      include: { resource: { include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true } } } } },
      orderBy: { sharedAt: 'desc' },
    });
    const seen = new Set<string>();
    return shares
      .filter((s) => !seen.has(s.resourceId) && seen.add(s.resourceId))
      .map((s) => ({
        id: s.resource.id,
        title: s.resource.title,
        description: s.resource.description,
        type: s.resource.type,
        url: s.resource.url,
        lessonKey: s.resource.lessonKey,
        gradeLevel: s.resource.gradeLevel,
        file: s.resource.file ? { name: s.resource.file.originalName, size: s.resource.file.sizeBytes, mime: s.resource.file.mimeType } : null,
        className: ms.find((m) => m.classId === s.classId)?.class.name ?? '',
        sharedAt: s.sharedAt,
      }));
  }

  /**
   * Học sinh được xem tài liệu khi: tài liệu được giao cho lớp em đang học,
   * hoặc tài liệu được thầy cô gắn vào một bài (cùng lessonKey) mà bài đó đã được giao cho lớp em.
   * Trả về tài liệu được giao (gốc) và tài liệu yêu cầu.
   */
  private async visibleTo(user: AuthUser, id: string) {
    const ms = await this.studentClasses(user);
    const classIds = ms.map((m) => m.classId);
    const r = await this.prisma.resource.findFirst({ where: { id, deletedAt: null }, include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true } } } });
    if (!r) throw new NotFoundException('Không tìm thấy tài liệu');
    const direct = await this.prisma.resourceShare.findFirst({ where: { resourceId: id, classId: { in: classIds } }, include: { class: { select: { name: true } } } });
    if (direct) return { r, share: direct };
    if (r.lessonKey) {
      const viaLesson = await this.prisma.resourceShare.findFirst({
        where: { classId: { in: classIds }, resource: { ownerId: r.ownerId, type: 'LESSON', lessonKey: r.lessonKey, deletedAt: null } },
        include: { class: { select: { name: true } } },
      });
      if (viaLesson) return { r, share: viaLesson };
    }
    throw new NotFoundException('Không tìm thấy tài liệu');
  }

  async studentGet(user: AuthUser, id: string) {
    const { r, share } = await this.visibleTo(user, id);
    const attachments =
      r.type === 'LESSON' && r.lessonKey
        ? await this.prisma.resource.findMany({
            where: { ownerId: r.ownerId, lessonKey: r.lessonKey, type: { not: 'LESSON' }, deletedAt: null },
            include: { file: { select: { originalName: true, sizeBytes: true, mimeType: true } } },
            orderBy: { createdAt: 'asc' },
          })
        : [];
    const f = (x: typeof r) => ({
      id: x.id,
      title: x.title,
      description: x.description,
      type: x.type,
      url: x.url,
      lessonKey: x.lessonKey,
      gradeLevel: x.gradeLevel,
      file: x.file ? { name: x.file.originalName, size: x.file.sizeBytes, mime: x.file.mimeType } : null,
    });
    return { ...f(r), className: share.class.name, sharedAt: share.sharedAt, teacherName: await this.ownerName(r.ownerId), attachments: attachments.map(f) };
  }

  async studentFile(user: AuthUser, id: string) {
    const { r } = await this.visibleTo(user, id);
    if (!r.fileId) throw new NotFoundException('Tài liệu này không có file');
    return this.storage.stream(r.fileId);
  }
}
