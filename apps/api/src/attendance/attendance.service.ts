import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { createHash, randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AccessService } from '../common/access/access.service';
import { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { SaveAttendanceDto } from './dto/attendance.dto';

const toDate = (ymd: string) => new Date(`${ymd}T00:00:00.000Z`);
const ymdOf = (d: Date) => d.toISOString().slice(0, 10);
/** Ngày hôm nay theo giờ Việt Nam */
export const todayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const hash = (code: string) => createHash('sha256').update(`attendance:${code}`).digest('hex');

/** Mã điểm danh đổi sau mỗi CODE_ROTATE giây; còn hiệu lực thêm vài giây để học sinh kịp gửi. */
export const CODE_TTL_SECONDS = 45;
const ABSENT: AttendanceStatus[] = ['EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'];

/**
 * Điểm danh:
 *  - Một phiên = một lớp + một ngày (+ một tiết nếu điểm danh theo tiết trong thời khóa biểu).
 *  - Giáo viên điểm danh tay, hoặc mở "mã điểm danh" 6 số trên máy chiếu cho học sinh tự nhập.
 *  - Sửa trạng thái của bản ghi đã có → ghi nhật ký thay đổi (attendance_audit_logs).
 *  - Chốt (FINALIZED): khóa mã; vẫn sửa được nhưng mọi thay đổi đều có nhật ký.
 */
@Injectable()
export class AttendanceService {
  private failed = new Map<string, { n: number; until: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private roster(classId: string) {
    return this.prisma.classMember.findMany({
      where: { classId, status: 'ACTIVE', student: { deletedAt: null } },
      orderBy: [{ studentNumber: 'asc' }],
      select: {
        studentNumber: true,
        student: { select: { id: true, studentCode: true, gender: true, user: { select: { profile: { select: { fullName: true } } } } } },
      },
    });
  }

  private findSession(classId: string, date: string, timetableEntryId?: string | null) {
    return this.prisma.attendanceSession.findFirst({
      where: { classId, date: toDate(date), timetableEntryId: timetableEntryId ?? null },
      include: { records: true },
    });
  }

  private async assertEntry(classId: string, date: string, timetableEntryId?: string) {
    if (!timetableEntryId) return;
    const e = await this.prisma.timetableEntry.findFirst({ where: { id: timetableEntryId, classId }, select: { date: true } });
    if (!e) throw new BadRequestException('Tiết dạy không thuộc lớp này');
    if (ymdOf(e.date) !== date) throw new BadRequestException('Tiết dạy không trùng ngày điểm danh');
  }

  /**
   * Quyền điểm danh một buổi: giáo viên của lớp, hoặc người được giáo vụ xếp dạy thay đúng tiết đó.
   * Người dạy thay chỉ mở được tiết mình dạy thay, không xem được phần còn lại của lớp.
   */
  private async assertCanMark(user: AuthUser, classId: string, date: string, timetableEntryId?: string | null) {
    if (user.teacherId && timetableEntryId) {
      const cover = await this.prisma.lessonSubstitute.findFirst({
        where: { timetableEntryId, substituteId: user.teacherId, timetableEntry: { classId, date: toDate(date), class: { deletedAt: null } } },
        select: { timetableEntry: { select: { class: { select: { id: true, name: true } } } } },
      });
      if (cover) return cover.timetableEntry.class;
    }
    return this.access.assertCanManageClass(user, classId);
  }

  // ───────────────────────── Giáo viên ─────────────────────────

  async overview(user: AuthUser) {
    const ids = await this.access.manageableClassIds(user);
    const today = todayVN();
    const since = new Date(toDate(today).getTime() - 30 * 86400_000);
    const classes = await this.prisma.class.findMany({
      where: { deletedAt: null, ...(ids ? { id: { in: ids } } : {}), academicYear: { isCurrent: true } },
      orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, gradeLevel: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } },
    });
    const sessions = await this.prisma.attendanceSession.findMany({
      where: { classId: { in: classes.map((c) => c.id) }, date: { gte: since } },
      select: { classId: true, date: true, status: true, records: { select: { status: true } } },
      orderBy: { date: 'desc' },
    });
    const lessonsToday = await this.prisma.timetableEntry.findMany({
      where: { classId: { in: classes.map((c) => c.id) }, date: toDate(today), status: { in: ['SCHEDULED', 'MAKEUP', 'TAUGHT'] } },
      select: { id: true, classId: true, period: true, startTime: true },
      orderBy: { period: 'asc' },
    });
    return {
      today,
      classes: classes.map((c) => {
        const ss = sessions.filter((s) => s.classId === c.id);
        const recs = ss.flatMap((s) => s.records);
        const present = recs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
        const todaySession = ss.find((s) => ymdOf(s.date) === today);
        return {
          id: c.id,
          name: c.name,
          gradeLevel: c.gradeLevel,
          students: c._count.members,
          sessions30: ss.length,
          rate30: recs.length ? Math.round((present / recs.length) * 1000) / 10 : null,
          lastDate: ss[0] ? ymdOf(ss[0].date) : null,
          today: todaySession
            ? {
                status: todaySession.status,
                marked: todaySession.records.length,
                absent: todaySession.records.filter((r) => ABSENT.includes(r.status)).length,
              }
            : null,
          lessonsToday: lessonsToday.filter((l) => l.classId === c.id).map((l) => ({ id: l.id, period: l.period, startTime: l.startTime })),
        };
      }),
    };
  }

  async getDay(user: AuthUser, classId: string, date: string, timetableEntryId?: string) {
    const klass = await this.assertCanMark(user, classId, date, timetableEntryId);
    const [members, session, lessons] = await Promise.all([
      this.roster(classId),
      this.findSession(classId, date, timetableEntryId),
      this.prisma.timetableEntry.findMany({
        where: { classId, date: toDate(date), status: { not: 'RESCHEDULED' } },
        select: { id: true, period: true, startTime: true, endTime: true, subject: true, status: true },
        orderBy: { period: 'asc' },
      }),
    ]);
    // Đơn xin nghỉ giáo vụ đã nhận: giáo viên thấy ngay và được điền sẵn “có phép”
    const leaves = await this.prisma.studentLeave.findMany({
      where: { studentId: { in: members.map((m) => m.student.id) }, fromDate: { lte: toDate(date) }, toDate: { gte: toDate(date) } },
      select: { studentId: true, reason: true, periods: true },
    });
    const period = lessons.find((l) => l.id === timetableEntryId)?.period;
    const leaveOf = (studentId: string) => {
      const l = leaves.find((x) => x.studentId === studentId && (!x.periods.length || period === undefined || x.periods.includes(period)));
      // Chỉ xin nghỉ vài tiết mà đang điểm danh cả ngày: báo cho biết, không điền sẵn
      return l ? { reason: l.reason, periods: l.periods, prefill: !l.periods.length || period !== undefined } : null;
    };
    const rec = new Map(session?.records.map((r) => [r.studentId, r]) ?? []);
    const codeActive = !!session?.qrTokenHash && !!session.qrExpiresAt && session.qrExpiresAt > new Date() && session.status === 'OPEN';
    return {
      class: { id: klass.id, name: klass.name },
      date,
      timetableEntryId: timetableEntryId ?? null,
      lessons,
      session: session
        ? { id: session.id, status: session.status, mode: session.mode, codeActive, finalizedAt: session.finalizedAt, updatedAt: session.updatedAt }
        : null,
      students: members.map((m) => {
        const r = rec.get(m.student.id);
        return {
          id: m.student.id,
          number: m.studentNumber,
          code: m.student.studentCode,
          fullName: m.student.user.profile?.fullName ?? m.student.studentCode,
          gender: m.student.gender,
          status: r?.status ?? null,
          method: r?.method ?? null,
          checkedInAt: r?.checkedInAt ?? null,
          note: r?.note ?? null,
          leave: leaveOf(m.student.id),
        };
      }),
    };
  }

  private async ensureSession(user: AuthUser, classId: string, date: string, timetableEntryId: string | undefined, tx: Prisma.TransactionClient) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới điểm danh được');
    const found = await tx.attendanceSession.findFirst({ where: { classId, date: toDate(date), timetableEntryId: timetableEntryId ?? null } });
    if (found) return found;
    return tx.attendanceSession.create({
      data: { classId, teacherId: user.teacherId, date: toDate(date), timetableEntryId: timetableEntryId ?? null, mode: 'MANUAL' },
    });
  }

  async save(user: AuthUser, classId: string, dto: SaveAttendanceDto, meta: RequestMeta) {
    await this.assertCanMark(user, classId, dto.date, dto.timetableEntryId);
    await this.assertEntry(classId, dto.date, dto.timetableEntryId);
    if (dto.date > todayVN()) throw new BadRequestException('Không điểm danh trước cho ngày chưa tới');
    const members = new Set((await this.roster(classId)).map((m) => m.student.id));
    const bad = dto.records.find((r) => !members.has(r.studentId));
    if (bad) throw new BadRequestException('Có học sinh không thuộc lớp này');

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await this.ensureSession(user, classId, dto.date, dto.timetableEntryId, tx);
      const existing = new Map((await tx.attendanceRecord.findMany({ where: { sessionId: session.id } })).map((r) => [r.studentId, r]));
      let changed = 0;
      for (const r of dto.records) {
        const old = existing.get(r.studentId);
        const note = r.note ?? null;
        if (!old) {
          const created = await tx.attendanceRecord.create({
            data: { sessionId: session.id, studentId: r.studentId, status: r.status, method: 'MANUAL', note, confirmedById: user.id, confirmedAt: new Date() },
          });
          await tx.attendanceAuditLog.create({ data: { recordId: created.id, changedById: user.id, fromStatus: null, toStatus: r.status } });
          changed++;
        } else if (old.status !== r.status || (old.note ?? null) !== note) {
          await tx.attendanceRecord.update({ where: { id: old.id }, data: { status: r.status, note, confirmedById: user.id, confirmedAt: new Date() } });
          if (old.status !== r.status) {
            await tx.attendanceAuditLog.create({
              data: { recordId: old.id, changedById: user.id, fromStatus: old.status, toStatus: r.status, reason: session.status === 'FINALIZED' ? 'Sửa sau khi chốt' : null },
            });
          }
          changed++;
        }
      }
      const s = dto.finalize
        ? await tx.attendanceSession.update({
            where: { id: session.id },
            data: { status: 'FINALIZED', finalizedAt: new Date(), closedAt: session.closedAt ?? new Date(), qrTokenHash: null, qrExpiresAt: null },
          })
        : await tx.attendanceSession.update({ where: { id: session.id }, data: { updatedAt: new Date() } });
      return { session: s, changed };
    });
    await this.audit.log({
      actorId: user.id,
      action: dto.finalize ? 'attendance.finalize' : 'attendance.save',
      entityType: 'attendance_session',
      entityId: result.session.id,
      metadata: { classId, date: dto.date, changed: result.changed },
      ip: meta.ip,
    });
    return { sessionId: result.session.id, status: result.session.status, changed: result.changed };
  }

  /** Mở / đổi mã điểm danh 6 số. Gọi lại để xoay mã. */
  async openCode(user: AuthUser, classId: string, date: string, timetableEntryId?: string) {
    await this.assertCanMark(user, classId, date, timetableEntryId);
    await this.assertEntry(classId, date, timetableEntryId);
    if (date !== todayVN()) throw new BadRequestException('Mã điểm danh chỉ dùng cho buổi học hôm nay');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + CODE_TTL_SECONDS * 1000);
    const session = await this.prisma.$transaction(async (tx) => {
      const s = await this.ensureSession(user, classId, date, timetableEntryId, tx);
      if (s.status === 'FINALIZED') throw new BadRequestException('Buổi điểm danh đã chốt nên không mở mã được nữa. Thầy cô sửa trực tiếp trên danh sách.');
      return tx.attendanceSession.update({
        where: { id: s.id },
        data: { qrTokenHash: hash(code), qrExpiresAt: expiresAt, qrRotation: { increment: 1 }, mode: 'HYBRID', status: 'OPEN' },
      });
    });
    return { sessionId: session.id, code, expiresAt, ttlSeconds: CODE_TTL_SECONDS };
  }

  async closeCode(user: AuthUser, sessionId: string) {
    const s = await this.prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!s) throw new NotFoundException('Không tìm thấy buổi điểm danh');
    await this.assertCanMark(user, s.classId, ymdOf(s.date), s.timetableEntryId);
    await this.prisma.attendanceSession.update({ where: { id: sessionId }, data: { qrTokenHash: null, qrExpiresAt: null } });
    return { ok: true };
  }

  async summary(user: AuthUser, classId: string, from?: string, to?: string) {
    const klass = await this.access.assertCanManageClass(user, classId);
    const where: Prisma.AttendanceSessionWhereInput = { classId };
    if (from || to) where.date = { ...(from ? { gte: toDate(from) } : {}), ...(to ? { lte: toDate(to) } : {}) };
    const [members, sessions] = await Promise.all([
      this.roster(classId),
      this.prisma.attendanceSession.findMany({
        where,
        orderBy: { date: 'asc' },
        include: { records: { select: { studentId: true, status: true, note: true } }, timetableEntry: { select: { period: true } } },
      }),
    ]);
    const students = members.map((m) => {
      const counts: Record<AttendanceStatus, number> = { PRESENT: 0, LATE: 0, EXCUSED_ABSENT: 0, UNEXCUSED_ABSENT: 0, OTHER: 0 };
      const marks: (AttendanceStatus | null)[] = [];
      for (const s of sessions) {
        const r = s.records.find((x) => x.studentId === m.student.id);
        marks.push(r?.status ?? null);
        if (r) counts[r.status]++;
      }
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      return {
        id: m.student.id,
        number: m.studentNumber,
        code: m.student.studentCode,
        fullName: m.student.user.profile?.fullName ?? m.student.studentCode,
        counts,
        total,
        rate: total ? Math.round(((counts.PRESENT + counts.LATE) / total) * 1000) / 10 : null,
        marks,
      };
    });
    return {
      class: { id: klass.id, name: klass.name },
      sessions: sessions.map((s) => ({
        id: s.id,
        date: ymdOf(s.date),
        period: s.timetableEntry?.period ?? null,
        status: s.status,
        present: s.records.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length,
        absent: s.records.filter((r) => ABSENT.includes(r.status)).length,
        total: s.records.length,
      })),
      students,
    };
  }

  async history(user: AuthUser, sessionId: string) {
    const s = await this.prisma.attendanceSession.findUnique({ where: { id: sessionId }, select: { classId: true } });
    if (!s) throw new NotFoundException('Không tìm thấy buổi điểm danh');
    await this.access.assertCanManageClass(user, s.classId);
    const logs = await this.prisma.attendanceAuditLog.findMany({
      where: { record: { sessionId } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        changedBy: { select: { profile: { select: { fullName: true } } } },
        record: { select: { student: { select: { studentCode: true, user: { select: { profile: { select: { fullName: true } } } } } } } },
      },
    });
    return logs.map((l) => ({
      id: l.id,
      at: l.createdAt,
      by: l.changedBy?.profile?.fullName ?? null,
      student: l.record.student.user.profile?.fullName ?? l.record.student.studentCode,
      from: l.fromStatus,
      to: l.toStatus,
      reason: l.reason,
    }));
  }

  // ───────────────────────── Học sinh ─────────────────────────

  async checkin(user: AuthUser, code: string) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const key = user.studentId;
    const f = this.failed.get(key);
    if (f && f.n >= 8 && f.until > Date.now()) {
      throw new HttpException('Em nhập sai quá nhiều lần. Đợi vài phút rồi thử lại.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const classIds = (
      await this.prisma.classMember.findMany({ where: { studentId: user.studentId, status: 'ACTIVE', class: { deletedAt: null } }, select: { classId: true } })
    ).map((m) => m.classId);
    const session = await this.prisma.attendanceSession.findFirst({
      where: { classId: { in: classIds }, qrTokenHash: hash(code), qrExpiresAt: { gt: new Date() }, status: 'OPEN' },
      include: { class: { select: { name: true } } },
    });
    if (!session) {
      const cur = f && f.until > Date.now() ? f : { n: 0, until: Date.now() + 5 * 60_000 };
      this.failed.set(key, { n: cur.n + 1, until: cur.until });
      throw new BadRequestException('Mã không đúng hoặc đã đổi. Nhìn mã mới trên bảng và nhập lại nhé.');
    }
    this.failed.delete(key);
    const existing = await this.prisma.attendanceRecord.findUnique({ where: { sessionId_studentId: { sessionId: session.id, studentId: user.studentId } } });
    if (existing) return { ok: true, already: true, className: session.class.name, status: existing.status };
    try {
      const r = await this.prisma.attendanceRecord.create({
        data: { sessionId: session.id, studentId: user.studentId, status: 'PRESENT', method: 'QR', checkedInAt: new Date() },
      });
      await this.prisma.attendanceAuditLog.create({ data: { recordId: r.id, changedById: user.id, toStatus: 'PRESENT', reason: 'Học sinh tự điểm danh bằng mã' } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
    }
    return { ok: true, already: false, className: session.class.name, status: 'PRESENT' as const };
  }

  async mine(user: AuthUser) {
    if (!user.studentId) throw new ForbiddenException('Tài khoản không gắn với học sinh');
    const records = await this.prisma.attendanceRecord.findMany({
      where: { studentId: user.studentId },
      orderBy: { session: { date: 'desc' } },
      take: 200,
      include: { session: { select: { date: true, class: { select: { name: true } }, timetableEntry: { select: { period: true } } } } },
    });
    const counts: Record<AttendanceStatus, number> = { PRESENT: 0, LATE: 0, EXCUSED_ABSENT: 0, UNEXCUSED_ABSENT: 0, OTHER: 0 };
    for (const r of records) counts[r.status]++;
    return {
      counts,
      rate: records.length ? Math.round(((counts.PRESENT + counts.LATE) / records.length) * 1000) / 10 : null,
      records: records.map((r) => ({
        id: r.id,
        date: ymdOf(r.session.date),
        className: r.session.class.name,
        period: r.session.timetableEntry?.period ?? null,
        status: r.status,
        method: r.method,
        note: r.note,
      })),
    };
  }
}
