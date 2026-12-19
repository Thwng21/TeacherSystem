import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { gameItemCount, gradeGame, validateGameData, type GameData, type GameResult, type GameTemplate } from '@teacheros/shared';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { isTargeted, setClassTargets, splitTargets, targetsStudent, targetUserIds } from '../common/targeting';
import { PrismaService } from '../prisma/prisma.service';
import { AssignGameDto, CreateGameDto, SubmitGameDto, UpdateGameDto } from './dto/games.dto';

const isGame = { gameTemplate: { not: null }, deletedAt: null } satisfies Prisma.AssignmentWhereInput;

/**
 * Trò chơi học tập = Assignment có gameTemplate.
 *  - Giao cho lớp qua AssignmentClass (mỗi lớp một hạn riêng).
 *  - Mỗi lượt chơi là một Submission; điểm do MÁY CHỦ chấm lại bằng gradeGame() dùng chung với web.
 *  - maxAttempts = 0: không giới hạn lượt (trò chơi luyện tập). Điểm ghi nhận = điểm cao nhất.
 */
@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private assertData(template: GameTemplate, data: unknown): void {
    const errors = validateGameData(template, data);
    if (errors.length) throw new BadRequestException(errors);
  }

  private async getOwned(user: AuthUser, id: string) {
    const game = await this.prisma.assignment.findFirst({ where: { id, ...isGame } });
    if (!game || (game.teacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy trò chơi');
    return game;
  }

  // ───────────────────────── Giáo viên ─────────────────────────

  async list(user: AuthUser) {
    if (!user.teacherId) return [];
    const games = await this.prisma.assignment.findMany({
      where: { teacherId: user.teacherId, ...isGame },
      orderBy: { updatedAt: 'desc' },
      include: {
        classes: { include: { class: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
        _count: { select: { submissions: true } },
      },
    });
    const players = await this.prisma.submission.groupBy({
      by: ['assignmentId', 'studentId'],
      where: { assignmentId: { in: games.map((g) => g.id) } },
    });
    const playerCount = new Map<string, number>();
    for (const p of players) playerCount.set(p.assignmentId, (playerCount.get(p.assignmentId) ?? 0) + 1);
    return games.map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description,
      template: g.gameTemplate as GameTemplate,
      status: g.status,
      itemCount: gameItemCount(g.gameTemplate as GameTemplate, g.gameData as unknown as GameData),
      classes: g.classes.map((c) => ({ id: c.class.id, name: c.class.name, dueAt: c.dueAt })),
      plays: g._count.submissions,
      players: playerCount.get(g.id) ?? 0,
      updatedAt: g.updatedAt,
    }));
  }

  async get(user: AuthUser, id: string) {
    const g = await this.getOwned(user, id);
    const classes = await this.prisma.assignmentClass.findMany({
      where: { assignmentId: id },
      include: { class: { select: { id: true, name: true, gradeLevel: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return {
      id: g.id,
      title: g.title,
      description: g.description,
      template: g.gameTemplate as GameTemplate,
      data: g.gameData,
      status: g.status,
      maxAttempts: g.maxAttempts,
      showAnswers: g.resultVisibility === 'FULL_IMMEDIATE',
      classes: classes.map((c) => ({ id: c.class.id, name: c.class.name, gradeLevel: c.class.gradeLevel, dueAt: c.dueAt, allowLate: c.allowLate, studentIds: c.studentIds })),
      createdAt: g.createdAt,
      updatedAt: g.updatedAt,
    };
  }

  async create(user: AuthUser, dto: CreateGameDto, meta: RequestMeta) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được trò chơi');
    this.assertData(dto.template, dto.data);
    const g = await this.prisma.assignment.create({
      data: {
        teacherId: user.teacherId,
        title: dto.title,
        description: dto.description?.trim() || null,
        type: 'QUIZ',
        status: 'DRAFT',
        gameTemplate: dto.template,
        gameData: dto.data as Prisma.InputJsonValue,
        maxAttempts: dto.maxAttempts ?? 0,
        resultVisibility: dto.showAnswers === false ? 'SCORE_ONLY' : 'FULL_IMMEDIATE',
        totalPoints: 10,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'game.create', entityType: 'assignment', entityId: g.id, metadata: { template: dto.template }, ip: meta.ip });
    return this.get(user, g.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateGameDto, meta: RequestMeta) {
    const g = await this.getOwned(user, id);
    if (dto.data) this.assertData(g.gameTemplate as GameTemplate, dto.data);
    if (dto.status === 'PUBLISHED') {
      const n = await this.prisma.assignmentClass.count({ where: { assignmentId: id } });
      if (!n) throw new BadRequestException('Hãy giao trò chơi cho ít nhất một lớp trước khi mở');
    }
    await this.prisma.assignment.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description === undefined ? undefined : dto.description.trim() || null,
        gameData: dto.data as Prisma.InputJsonValue | undefined,
        maxAttempts: dto.maxAttempts,
        resultVisibility: dto.showAnswers === undefined ? undefined : dto.showAnswers ? 'FULL_IMMEDIATE' : 'SCORE_ONLY',
        status: dto.status,
        publishedAt: dto.status === 'PUBLISHED' && !g.publishedAt ? new Date() : undefined,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'game.update', entityType: 'assignment', entityId: id, metadata: { fields: Object.keys(dto) }, ip: meta.ip });
    return this.get(user, id);
  }

  async duplicate(user: AuthUser, id: string, meta: RequestMeta) {
    const g = await this.getOwned(user, id);
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới tạo được trò chơi');
    const copy = await this.prisma.assignment.create({
      data: {
        teacherId: user.teacherId,
        title: `${g.title} (bản sao)`.slice(0, 200),
        description: g.description,
        type: 'QUIZ',
        status: 'DRAFT',
        gameTemplate: g.gameTemplate,
        gameData: g.gameData as Prisma.InputJsonValue,
        maxAttempts: g.maxAttempts,
        resultVisibility: g.resultVisibility,
      },
    });
    await this.audit.log({ actorId: user.id, action: 'game.duplicate', entityType: 'assignment', entityId: copy.id, metadata: { from: id }, ip: meta.ip });
    return this.get(user, copy.id);
  }

  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    await this.prisma.assignment.update({ where: { id }, data: { deletedAt: new Date(), status: 'CLOSED' } });
    await this.audit.log({ actorId: user.id, action: 'game.delete', entityType: 'assignment', entityId: id, ip: meta.ip });
  }

  async assign(user: AuthUser, id: string, dto: AssignGameDto, meta: RequestMeta) {
    await this.getOwned(user, id);
    for (const classId of dto.classIds) await this.access.assertCanManageClass(user, classId);
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (dueAt && dueAt < new Date()) throw new BadRequestException('Hạn chơi phải ở tương lai');
    // Giao riêng từng học sinh: lớp có em được chọn → chỉ các em đó; lớp không chọn em nào → cả lớp
    const { byClass, unknown } = await splitTargets(this.prisma, [...new Set(dto.classIds)], dto.studentIds);
    if (unknown.length) throw new BadRequestException('Có học sinh không thuộc lớp đã chọn');
    await this.prisma.$transaction(async (tx) => {
      for (const [classId, studentIds] of byClass) {
        await tx.assignmentClass.upsert({
          where: { assignmentId_classId: { assignmentId: id, classId } },
          create: { assignmentId: id, classId, dueAt, allowLate: dto.allowLate ?? true, studentIds },
          update: { dueAt, allowLate: dto.allowLate ?? true, studentIds },
        });
      }
      await tx.assignment.update({ where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date() } });
      await this.audit.log({ actorId: user.id, action: 'game.assign', entityType: 'assignment', entityId: id, metadata: { classes: dto.classIds.length, students: dto.studentIds?.length ?? 0 }, ip: meta.ip }, tx);
    });
    const g = await this.prisma.assignment.findUnique({ where: { id }, select: { title: true } });
    await this.notifications.notify({
      userIds: await targetUserIds(this.prisma, byClass),
      type: 'ASSIGNMENT_NEW',
      title: `Trò chơi mới: ${g?.title ?? ''}`,
      body: 'Vào chơi để ôn bài và ghi điểm cao nhé!',
      link: `/student/games/${id}`,
      senderId: user.id,
      key: `game:${id}:${dueAt?.toISOString() ?? ''}`,
    });
    return this.get(user, id);
  }

  /** Đổi người nhận của lớp đã giao (cả lớp ↔ từng em); em mới được giao nhận thông báo. */
  async setTargets(user: AuthUser, id: string, classId: string, studentIds: string[], meta: RequestMeta) {
    const g = await this.getOwned(user, id);
    await this.access.assertCanManageClass(user, classId);
    const ac = await this.prisma.assignmentClass.findUnique({ where: { assignmentId_classId: { assignmentId: id, classId } } });
    if (!ac) throw new NotFoundException('Trò chơi chưa được giao cho lớp này');
    const r = await setClassTargets(this.prisma, ac, studentIds);
    if (r.unknown.length) throw new BadRequestException('Có học sinh không thuộc lớp này');
    await this.audit.log({ actorId: user.id, action: 'game.targets', entityType: 'assignment', entityId: id, metadata: { classId, students: studentIds.length }, ip: meta.ip });
    if (r.newUserIds.length)
      await this.notifications.notify({ userIds: r.newUserIds, type: 'ASSIGNMENT_NEW', title: `Trò chơi mới: ${g.title}`, body: 'Vào chơi để ôn bài và ghi điểm cao nhé!', link: `/student/games/${id}`, senderId: user.id });
    return this.get(user, id);
  }

  async unassign(user: AuthUser, id: string, classId: string, meta: RequestMeta) {
    await this.getOwned(user, id);
    const ac = await this.prisma.assignmentClass.findUnique({ where: { assignmentId_classId: { assignmentId: id, classId } } });
    if (!ac) throw new NotFoundException('Trò chơi chưa được giao cho lớp này');
    await this.prisma.assignmentClass.delete({ where: { id: ac.id } });
    const left = await this.prisma.assignmentClass.count({ where: { assignmentId: id } });
    if (!left) await this.prisma.assignment.update({ where: { id }, data: { status: 'DRAFT' } });
    await this.audit.log({ actorId: user.id, action: 'game.unassign', entityType: 'assignment', entityId: id, metadata: { classId }, ip: meta.ip });
    return this.get(user, id);
  }

  /** Kết quả theo lớp: điểm cao nhất của từng học sinh + tỉ lệ đúng từng câu (dựa trên lượt tốt nhất). */
  async results(user: AuthUser, id: string) {
    const g = await this.getOwned(user, id);
    const acs = await this.prisma.assignmentClass.findMany({
      where: { assignmentId: id },
      include: { class: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const subs = await this.prisma.submission.findMany({
      where: { assignmentId: id },
      select: { id: true, studentId: true, assignmentClassId: true, autoScore: true, submittedAt: true, durationSeconds: true, isLate: true, result: true, attemptNo: true },
      orderBy: { submittedAt: 'asc' },
    });

    const classes = [];
    const itemCorrect: number[] = [];
    const itemSeen: number[] = [];
    for (const ac of acs) {
      const members = await this.prisma.classMember.findMany({
        where: { classId: ac.classId, status: 'ACTIVE', student: { deletedAt: null } },
        orderBy: [{ studentNumber: 'asc' }],
        select: { studentNumber: true, student: { select: { id: true, studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } },
      });
      // Trò chơi giao riêng một số em: bảng kết quả chỉ gồm các em đó
      const rows = members.filter((m) => isTargeted(ac, m.student.id)).map((m) => {
        const mine = subs.filter((s) => s.studentId === m.student.id && s.assignmentClassId === ac.id);
        const best = mine.reduce<(typeof mine)[number] | null>((b, s) => (!b || Number(s.autoScore ?? 0) > Number(b.autoScore ?? 0) ? s : b), null);
        if (best?.result) {
          (best.result as unknown as GameResult).items?.forEach((it, i) => {
            itemSeen[i] = (itemSeen[i] ?? 0) + 1;
            itemCorrect[i] = (itemCorrect[i] ?? 0) + (it.correct ? 1 : 0);
          });
        }
        return {
          studentId: m.student.id,
          studentNumber: m.studentNumber,
          studentCode: m.student.studentCode,
          fullName: m.student.user.profile?.fullName ?? '',
          attempts: mine.length,
          bestScore: best ? Number(best.autoScore) : null,
          lastPlayedAt: mine.length ? mine[mine.length - 1].submittedAt : null,
          totalSeconds: mine.reduce((t, s) => t + (s.durationSeconds ?? 0), 0),
          late: mine.some((s) => s.isLate),
        };
      });
      const played = rows.filter((r) => r.bestScore !== null);
      classes.push({
        classId: ac.class.id,
        className: ac.class.name,
        dueAt: ac.dueAt,
        students: rows,
        summary: {
          total: rows.length,
          played: played.length,
          average: played.length ? Math.round((played.reduce((t, r) => t + (r.bestScore ?? 0), 0) / played.length) * 100) / 100 : null,
        },
      });
    }

    const data = g.gameData as unknown as GameData;
    const sampleItems = gradeGame(g.gameTemplate as GameTemplate, data, null).items;
    return {
      classes,
      items: sampleItems.map((it, i) => ({
        index: i,
        expected: it.expected,
        seen: itemSeen[i] ?? 0,
        correctRate: itemSeen[i] ? Math.round(((itemCorrect[i] ?? 0) / itemSeen[i]) * 100) : null,
      })),
    };
  }

  // ───────────────────────── Học sinh ─────────────────────────

  private async studentClassIds(user: AuthUser): Promise<string[]> {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const ms = await this.prisma.classMember.findMany({
      where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } },
      select: { classId: true },
    });
    return ms.map((m) => m.classId);
  }

  async studentList(user: AuthUser) {
    const classIds = await this.studentClassIds(user);
    const acs = await this.prisma.assignmentClass.findMany({
      where: { classId: { in: classIds }, ...targetsStudent(user.studentId!), assignment: { ...isGame, status: { in: ['PUBLISHED', 'CLOSED'] } } },
      include: {
        class: { select: { name: true } },
        assignment: { select: { id: true, title: true, description: true, gameTemplate: true, gameData: true, status: true, maxAttempts: true, publishedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const subs = await this.prisma.submission.findMany({
      where: { studentId: user.studentId!, assignmentClassId: { in: acs.map((a) => a.id) } },
      select: { assignmentClassId: true, autoScore: true, submittedAt: true },
    });
    const now = new Date();
    return acs.map((ac) => {
      const mine = subs.filter((s) => s.assignmentClassId === ac.id);
      const a = ac.assignment;
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        template: a.gameTemplate as GameTemplate,
        itemCount: gameItemCount(a.gameTemplate as GameTemplate, a.gameData as unknown as GameData),
        className: ac.class.name,
        dueAt: ac.dueAt,
        overdue: !!ac.dueAt && ac.dueAt < now,
        closed: a.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate),
        maxAttempts: a.maxAttempts,
        attempts: mine.length,
        bestScore: mine.length ? Math.max(...mine.map((s) => Number(s.autoScore ?? 0))) : null,
      };
    });
  }

  private async studentAccess(user: AuthUser, id: string) {
    const classIds = await this.studentClassIds(user);
    const ac = await this.prisma.assignmentClass.findFirst({
      where: { assignmentId: id, classId: { in: classIds }, ...targetsStudent(user.studentId!), assignment: { ...isGame, status: { in: ['PUBLISHED', 'CLOSED'] } } },
      include: { assignment: true, class: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    if (!ac) throw new NotFoundException('Không tìm thấy trò chơi');
    return ac;
  }

  async studentGet(user: AuthUser, id: string) {
    const ac = await this.studentAccess(user, id);
    const a = ac.assignment;
    const attempts = await this.prisma.submission.findMany({
      where: { assignmentClassId: ac.id, studentId: user.studentId! },
      orderBy: { attemptNo: 'asc' },
      select: { attemptNo: true, autoScore: true, submittedAt: true, durationSeconds: true },
    });
    const now = new Date();
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      template: a.gameTemplate as GameTemplate,
      data: a.gameData,
      className: ac.class.name,
      dueAt: ac.dueAt,
      closed: a.status === 'CLOSED' || (!!ac.dueAt && ac.dueAt < now && !ac.allowLate),
      maxAttempts: a.maxAttempts,
      showAnswers: a.resultVisibility === 'FULL_IMMEDIATE',
      attempts: attempts.map((s) => ({ ...s, autoScore: Number(s.autoScore ?? 0) })),
    };
  }

  async submit(user: AuthUser, id: string, dto: SubmitGameDto, meta: RequestMeta) {
    const ac = await this.studentAccess(user, id);
    const a = ac.assignment;
    const now = new Date();
    if (a.status === 'CLOSED') throw new BadRequestException('Trò chơi đã đóng');
    const late = !!ac.dueAt && ac.dueAt < now;
    if (late && !ac.allowLate) throw new BadRequestException('Đã hết hạn chơi');
    const used = await this.prisma.submission.count({ where: { assignmentId: id, studentId: user.studentId! } });
    if (a.maxAttempts > 0 && used >= a.maxAttempts) throw new BadRequestException(`Em đã dùng hết ${a.maxAttempts} lượt chơi`);

    const result = gradeGame(a.gameTemplate as GameTemplate, a.gameData as unknown as GameData, dto.answers);
    for (let i = 0; i < 3; i++) {
      try {
        await this.prisma.submission.create({
          data: {
            assignmentId: id,
            assignmentClassId: ac.id,
            studentId: user.studentId!,
            attemptNo: used + 1 + i,
            status: 'SUBMITTED',
            submittedAt: now,
            isLate: late,
            autoScore: result.score,
            result: result as unknown as Prisma.InputJsonValue,
            durationSeconds: dto.durationSeconds ?? null,
          },
        });
        break;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && i < 2) continue;
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw new ConflictException('Lượt chơi bị gửi trùng, hãy tải lại trang');
        throw err;
      }
    }
    await this.audit.log({ actorId: user.id, action: 'game.play', entityType: 'assignment', entityId: id, metadata: { score: result.score }, ip: meta.ip });
    const showAnswers = a.resultVisibility === 'FULL_IMMEDIATE';
    return showAnswers ? { ...result, showAnswers } : { score: result.score, correct: result.correct, total: result.total, items: [], showAnswers };
  }
}
