import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  countAnswered,
  gameItemCount,
  gradeGame,
  isLiveTemplate,
  LIVE_COUNTDOWN_SECONDS,
  mergeLiveAnswers,
  rankPlayers,
  type GameData,
  type GameResult,
  type GameTemplate,
  type LiveEvent,
  type LivePlayer,
  type LiveSessionSummary,
  type LiveState,
  type LiveStatus,
} from '@teacheros/shared';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin, RequestMeta } from '../common/types/auth-user';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateLiveDto } from './live.dto';

interface RosterEntry {
  studentId: string;
  userId: string;
  fullName: string;
  studentNumber: number | null;
}

interface Player extends RosterEntry {
  answers: unknown;
  correct: number;
  total: number;
  answered: number;
  score: number;
  reachedSec: number | null;
  finished: boolean;
  finishedAt: number | null;
  conns: number;
  joinedAt: number;
}

interface Subscriber {
  studentId: string | null;
  write: (e: LiveEvent) => void;
}

interface Session {
  id: string;
  gameId: string;
  teacherId: string | null;
  ownerUserId: string;
  classId: string;
  assignmentClassId: string;
  className: string;
  title: string;
  template: GameTemplate;
  data: GameData;
  showAnswers: boolean;
  status: LiveStatus;
  durationSeconds: number;
  startsAt: number | null;
  endsAt: number | null;
  createdAt: number;
  endedAt: number | null;
  roster: Map<string, RosterEntry>;
  players: Map<string, Player>;
  subs: Set<Subscriber>;
  endTimer: NodeJS.Timeout | null;
  flushTimer: NodeJS.Timeout | null;
  saved: boolean;
}

/** Phòng đã kết thúc giữ lại để xem bảng vinh danh; phòng chờ bỏ dở cũng tự dọn sau thời gian này. */
const KEEP_MS = 3 * 60 * 60 * 1000;
/** Học sinh vẫn thấy phòng vừa kết thúc trong danh sách để mở lại bảng vinh danh. */
const RECENT_MS = 15 * 60 * 1000;
/** Gom các thay đổi trong khoảng này rồi mới phát một lần (40 em bấm cùng lúc chỉ tốn vài lần gửi). */
const FLUSH_MS = 250;
/** Nhận bài gửi chậm do mạng sau khi hết giờ. */
const GRACE_MS = 3000;
const MAX_ANSWER_BYTES = 200_000;
/** Trò làm hết rồi bấm "Nộp bài" (không khóa từng câu). */
const SUBMIT_WHOLE: GameTemplate[] = ['MATCHING', 'FILL_BLANK'];

/**
 * Phòng thi đấu trực tiếp. Trạng thái phòng nằm trong bộ nhớ của tiến trình API (một máy chủ):
 * không đọc/ghi CSDL mỗi lần học sinh trả lời; chỉ ghi kết quả một lần khi trận kết thúc.
 * Khởi động lại máy chủ thì phòng đang mở sẽ mất (kết quả các trận đã kết thúc vẫn còn trong CSDL).
 */
@Injectable()
export class LiveService implements OnModuleDestroy {
  private readonly log = new Logger(LiveService.name);
  private readonly sessions = new Map<string, Session>();
  private readonly sweeper: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {
    this.sweeper = setInterval(() => this.sweep(), 10 * 60 * 1000);
    this.sweeper.unref();
  }

  onModuleDestroy() {
    clearInterval(this.sweeper);
    for (const s of this.sessions.values()) {
      if (s.endTimer) clearTimeout(s.endTimer);
      if (s.flushTimer) clearTimeout(s.flushTimer);
    }
  }

  private sweep() {
    const now = Date.now();
    for (const s of this.sessions.values()) {
      const idle = s.status === 'ENDED' ? now - (s.endedAt ?? now) : s.status === 'LOBBY' ? now - s.createdAt : 0;
      if (idle > KEEP_MS) this.drop(s);
    }
  }

  private drop(s: Session) {
    if (s.endTimer) clearTimeout(s.endTimer);
    if (s.flushTimer) clearTimeout(s.flushTimer);
    for (const sub of s.subs) sub.write({ t: 'gone' });
    s.subs.clear();
    this.sessions.delete(s.id);
  }

  // ───────────────────────── Ảnh chụp trạng thái ─────────────────────────

  private players(s: Session): LivePlayer[] {
    // Trò nộp cả bài: chưa nộp thì chưa công bố số câu đúng (nhìn thứ hạng nhảy là đoán được câu nào đúng)
    const hide = (p: Player) => SUBMIT_WHOLE.includes(s.template) && !p.finished && s.status !== 'ENDED';
    return rankPlayers(
      [...s.players.values()].map((p) => ({
        studentId: p.studentId,
        fullName: p.fullName,
        studentNumber: p.studentNumber,
        correct: hide(p) ? 0 : p.correct,
        total: p.total,
        answered: p.answered,
        score: hide(p) ? 0 : p.score,
        reachedSec: hide(p) ? null : p.reachedSec,
        finished: p.finished,
        online: p.conns > 0,
      })),
    );
  }

  private state(s: Session, players = this.players(s)): LiveState {
    return {
      id: s.id,
      gameId: s.gameId,
      title: s.title,
      template: s.template,
      classId: s.classId,
      className: s.className,
      status: s.status,
      durationSeconds: s.durationSeconds,
      startsAt: s.startsAt ? new Date(s.startsAt).toISOString() : null,
      endsAt: s.endsAt ? new Date(s.endsAt).toISOString() : null,
      serverNow: new Date().toISOString(),
      itemCount: gameItemCount(s.template, s.data),
      rosterSize: s.roster.size,
      players,
      saved: s.saved,
    };
  }

  /** Phát trạng thái mới cho mọi người đang xem (gom lại trong FLUSH_MS). */
  private touch(s: Session, now = false) {
    if (now) {
      if (s.flushTimer) clearTimeout(s.flushTimer);
      s.flushTimer = null;
      this.flush(s);
      return;
    }
    s.flushTimer ??= setTimeout(() => {
      s.flushTimer = null;
      this.flush(s);
    }, FLUSH_MS);
  }

  private flush(s: Session) {
    if (!s.subs.size) return;
    const players = this.players(s);
    const state = this.state(s, players);
    for (const sub of s.subs) sub.write({ t: 'state', state, me: sub.studentId ? (players.find((p) => p.studentId === sub.studentId) ?? null) : undefined });
  }

  // ───────────────────────── Giáo viên ─────────────────────────

  private owned(user: AuthUser, id: string): Session {
    const s = this.sessions.get(id);
    if (!s || (s.ownerUserId !== user.id && !(s.teacherId && s.teacherId === user.teacherId) && !isAdmin(user))) throw new NotFoundException('Không tìm thấy phòng chơi (máy chủ có thể vừa khởi động lại)');
    return s;
  }

  async create(user: AuthUser, dto: CreateLiveDto, meta: RequestMeta) {
    const game = await this.prisma.assignment.findFirst({ where: { id: dto.gameId, gameTemplate: { not: null }, deletedAt: null } });
    if (!game || (game.teacherId !== user.teacherId && !isAdmin(user))) throw new NotFoundException('Không tìm thấy trò chơi');
    const template = game.gameTemplate as GameTemplate;
    if (!isLiveTemplate(template)) throw new BadRequestException('Thẻ ghi nhớ là tự luyện, không dùng để thi đấu trực tiếp. Hãy chọn trò chơi khác.');
    const klass = await this.access.assertCanManageClass(user, dto.classId);

    // Đang có phòng chưa kết thúc cho đúng trò chơi + lớp này → dùng lại
    for (const s of this.sessions.values()) if (s.gameId === game.id && s.classId === dto.classId && s.status !== 'ENDED') return this.state(s);

    // Kết quả trận được ghi như một lượt chơi của lớp: cần bản giao cho lớp (chưa có thì tạo, không hạn)
    const ac = await this.prisma.assignmentClass.upsert({
      where: { assignmentId_classId: { assignmentId: game.id, classId: dto.classId } },
      create: { assignmentId: game.id, classId: dto.classId, allowLate: true },
      update: {},
    });
    const members = await this.prisma.classMember.findMany({
      where: { classId: dto.classId, status: 'ACTIVE', student: { deletedAt: null, user: { status: 'ACTIVE' } } },
      orderBy: { studentNumber: 'asc' },
      select: { studentNumber: true, student: { select: { id: true, userId: true, user: { select: { profile: { select: { fullName: true } } } } } } },
    });
    if (!members.length) throw new BadRequestException('Lớp chưa có học sinh nào');

    const s: Session = {
      id: randomUUID(),
      gameId: game.id,
      teacherId: game.teacherId,
      ownerUserId: user.id,
      classId: dto.classId,
      assignmentClassId: ac.id,
      className: klass.name,
      title: game.title,
      template,
      data: game.gameData as unknown as GameData,
      showAnswers: game.resultVisibility === 'FULL_IMMEDIATE',
      status: 'LOBBY',
      durationSeconds: dto.durationSeconds,
      startsAt: null,
      endsAt: null,
      createdAt: Date.now(),
      endedAt: null,
      roster: new Map(
        members.map((m) => [m.student.id, { studentId: m.student.id, userId: m.student.userId, fullName: m.student.user.profile?.fullName || 'Học sinh', studentNumber: m.studentNumber ?? null }]),
      ),
      players: new Map(),
      subs: new Set(),
      endTimer: null,
      flushTimer: null,
      saved: false,
    };
    this.sessions.set(s.id, s);
    await this.audit.log({ actorId: user.id, action: 'game.live.open', entityType: 'assignment', entityId: game.id, metadata: { classId: dto.classId, seconds: dto.durationSeconds }, ip: meta.ip });
    await this.notifications.notify({
      userIds: [...s.roster.values()].map((r) => r.userId),
      type: 'ASSIGNMENT_NEW',
      title: `Thi đấu trực tiếp: ${game.title}`,
      body: `Lớp ${klass.name} đang mở phòng chơi. Vào ngay để cùng thi đấu!`,
      link: `/student/games/live/${s.id}`,
      senderId: user.id,
      key: `live:${s.id}`,
    });
    return this.state(s);
  }

  list(user: AuthUser, gameId?: string): LiveState[] {
    return [...this.sessions.values()]
      .filter((s) => (s.ownerUserId === user.id || (!!s.teacherId && s.teacherId === user.teacherId)) && (!gameId || s.gameId === gameId))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((s) => this.state(s));
  }

  get(user: AuthUser, id: string): LiveState {
    return this.state(this.owned(user, id));
  }

  start(user: AuthUser, id: string): LiveState {
    const s = this.owned(user, id);
    if (s.status !== 'LOBBY') throw new BadRequestException('Trận đấu đã bắt đầu hoặc đã kết thúc');
    const now = Date.now();
    s.status = 'RUNNING';
    s.startsAt = now + LIVE_COUNTDOWN_SECONDS * 1000;
    s.endsAt = s.startsAt + s.durationSeconds * 1000;
    s.endTimer = setTimeout(() => void this.finish(s), s.endsAt - now);
    this.touch(s, true);
    return this.state(s);
  }

  /** Cộng / bớt thời gian khi đang chơi. */
  extend(user: AuthUser, id: string, seconds: number): LiveState {
    const s = this.owned(user, id);
    if (s.status !== 'RUNNING' || !s.endsAt || !s.startsAt) throw new BadRequestException('Trận đấu không đang diễn ra');
    const now = Date.now();
    s.endsAt = Math.max(now + 5000, s.endsAt + seconds * 1000);
    s.durationSeconds = Math.round((s.endsAt - s.startsAt) / 1000);
    if (s.endTimer) clearTimeout(s.endTimer);
    s.endTimer = setTimeout(() => void this.finish(s), s.endsAt - now);
    this.touch(s, true);
    return this.state(s);
  }

  async end(user: AuthUser, id: string): Promise<LiveState> {
    const s = this.owned(user, id);
    if (s.status === 'LOBBY') {
      // Chưa chơi: đóng phòng, không có gì để ghi
      s.status = 'ENDED';
      s.endedAt = Date.now();
      s.saved = true;
      this.touch(s, true);
      return this.state(s);
    }
    await this.finish(s);
    return this.state(s);
  }

  remove(user: AuthUser, id: string) {
    const s = this.owned(user, id);
    if (s.status === 'RUNNING') throw new BadRequestException('Hãy kết thúc trận đấu trước');
    this.drop(s);
  }

  /** Hết giờ / cả phòng làm xong / giáo viên kết thúc: chốt bảng xếp hạng và ghi lượt chơi. */
  private async finish(s: Session) {
    if (s.status === 'ENDED') return;
    if (s.endTimer) clearTimeout(s.endTimer);
    s.endTimer = null;
    const now = Date.now();
    s.status = 'ENDED';
    s.endedAt = now;
    if (s.endsAt && s.endsAt > now) s.endsAt = now;
    this.touch(s, true);
    try {
      await this.persist(s);
      s.saved = true;
    } catch (err) {
      this.log.error(`Không ghi được kết quả phòng ${s.id}: ${(err as Error).message}`);
    }
    this.touch(s, true);
  }

  private async persist(s: Session) {
    const played = [...s.players.values()].filter((p) => p.answered > 0);
    if (!played.length) return;
    const last = await this.prisma.submission.groupBy({
      by: ['studentId'],
      where: { assignmentId: s.gameId, studentId: { in: played.map((p) => p.studentId) } },
      _max: { attemptNo: true },
    });
    const next = new Map(last.map((r) => [r.studentId, (r._max.attemptNo ?? 0) + 1]));
    const startedAt = new Date(s.startsAt ?? s.createdAt);
    const endedAt = s.endedAt ?? Date.now();
    await this.prisma.submission.createMany({
      data: played.map((p) => {
        const result = gradeGame(s.template, s.data, p.answers);
        return {
          assignmentId: s.gameId,
          assignmentClassId: s.assignmentClassId,
          studentId: p.studentId,
          attemptNo: next.get(p.studentId) ?? 1,
          status: 'SUBMITTED' as const,
          startedAt,
          submittedAt: new Date(p.finishedAt ?? endedAt),
          autoScore: result.score,
          result: { ...result, live: s.id } as unknown as Prisma.InputJsonValue,
          durationSeconds: Math.max(0, Math.round(((p.finishedAt ?? endedAt) - startedAt.getTime()) / 1000)),
        };
      }),
      skipDuplicates: true,
    });
    await this.audit.log({ actorId: s.ownerUserId, action: 'game.live.end', entityType: 'assignment', entityId: s.gameId, metadata: { session: s.id, players: played.length } });
  }

  // ───────────────────────── Học sinh ─────────────────────────

  private forStudent(user: AuthUser, id: string): Session {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const s = this.sessions.get(id);
    if (!s || !s.roster.has(user.studentId)) throw new NotFoundException('Phòng chơi không còn mở hoặc không dành cho lớp của em');
    return s;
  }

  assertStudent(user: AuthUser, id: string): void {
    this.forStudent(user, id);
  }

  studentList(user: AuthUser): LiveSessionSummary[] {
    if (!user.studentId) return [];
    const now = Date.now();
    return [...this.sessions.values()]
      .filter((s) => s.roster.has(user.studentId!) && (s.status !== 'ENDED' || (s.players.has(user.studentId!) && now - (s.endedAt ?? now) < RECENT_MS)))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((s) => ({
        id: s.id,
        gameId: s.gameId,
        title: s.title,
        template: s.template,
        className: s.className,
        status: s.status,
        players: s.players.size,
        endsAt: s.endsAt ? new Date(s.endsAt).toISOString() : null,
      }));
  }

  private join(s: Session, studentId: string): Player {
    let p = s.players.get(studentId);
    if (!p) {
      const r = s.roster.get(studentId)!;
      p = { ...r, answers: null, correct: 0, total: gameItemCount(s.template, s.data), answered: 0, score: 0, reachedSec: null, finished: false, finishedAt: null, conns: 0, joinedAt: Date.now() };
      s.players.set(studentId, p);
      this.touch(s);
    }
    return p;
  }

  /** Vào phòng; trả về đề khi trận đã bắt đầu (trong phòng chờ chưa lộ câu hỏi). */
  studentGet(user: AuthUser, id: string) {
    const s = this.forStudent(user, id);
    // Phòng đã đóng mà em chưa vào thì không thêm vào bảng nữa
    const p = s.status === 'ENDED' ? s.players.get(user.studentId!) : this.join(s, user.studentId!);
    const players = this.players(s);
    let result: (GameResult & { showAnswers: boolean }) | null = null;
    if (s.status === 'ENDED' && p) {
      const r = gradeGame(s.template, s.data, p.answers);
      result = s.showAnswers ? { ...r, showAnswers: true } : { score: r.score, correct: r.correct, total: r.total, items: [], showAnswers: false };
    }
    return {
      state: this.state(s, players),
      me: players.find((x) => x.studentId === user.studentId) ?? null,
      data: s.status === 'LOBBY' ? null : s.data,
      showFeedback: s.showAnswers,
      answers: p?.answers ?? null,
      result,
    };
  }

  progress(user: AuthUser, id: string, answers: unknown, final: boolean) {
    const s = this.forStudent(user, id);
    const now = Date.now();
    if (s.status !== 'RUNNING' || !s.startsAt || !s.endsAt) throw new BadRequestException(s.status === 'ENDED' ? 'Trận đấu đã kết thúc' : 'Trận đấu chưa bắt đầu');
    if (now < s.startsAt - 1000) throw new BadRequestException('Chưa hết đếm ngược');
    if (now > s.endsAt + GRACE_MS) throw new BadRequestException('Đã hết giờ');
    if (JSON.stringify(answers ?? null).length > MAX_ANSWER_BYTES) throw new BadRequestException('Bài làm quá lớn');
    const p = this.join(s, user.studentId!);
    if (p.finished) return { ok: true };
    p.answers = mergeLiveAnswers(s.template, p.answers, answers);
    const r = gradeGame(s.template, s.data, p.answers);
    const sec = Math.round(Math.max(0, now - s.startsAt) / 100) / 10;
    if (r.correct !== p.correct) p.reachedSec = r.correct > 0 ? sec : null;
    p.correct = r.correct;
    p.total = r.total;
    p.score = r.score;
    p.answered = Math.min(r.total, countAnswered(p.answers));
    if (final || (r.total > 0 && p.answered >= r.total && !SUBMIT_WHOLE.includes(s.template))) {
      p.finished = true;
      p.finishedAt = now;
    }
    this.touch(s);
    // Mọi em đã vào phòng đều làm xong → kết thúc sớm, khỏi chờ đồng hồ
    const all = [...s.players.values()];
    if (all.length && all.every((x) => x.finished)) void this.finish(s);
    return { ok: true };
  }

  // ───────────────────────── Luồng cập nhật trực tiếp ─────────────────────────

  /** Đăng ký nhận sự kiện. Trả về hàm huỷ đăng ký. */
  subscribe(user: AuthUser, id: string, role: 'teacher' | 'student', write: (e: LiveEvent) => void): () => void {
    const s = role === 'teacher' ? this.owned(user, id) : this.forStudent(user, id);
    const studentId = role === 'student' ? user.studentId : null;
    const sub: Subscriber = { studentId, write };
    s.subs.add(sub);
    const p = studentId ? (s.status === 'ENDED' ? s.players.get(studentId) : this.join(s, studentId)) : undefined;
    if (p) p.conns += 1;
    const players = this.players(s);
    write({ t: 'state', state: this.state(s, players), me: studentId ? (players.find((x) => x.studentId === studentId) ?? null) : undefined });
    if (p) this.touch(s);
    return () => {
      s.subs.delete(sub);
      // Luồng tự nối lại định kỳ: chờ một chút rồi mới coi là rời phòng để tránh nhấp nháy "mất kết nối"
      if (p)
        setTimeout(() => {
          p.conns = Math.max(0, p.conns - 1);
          this.touch(s);
        }, 5000).unref();
    };
  }
}
