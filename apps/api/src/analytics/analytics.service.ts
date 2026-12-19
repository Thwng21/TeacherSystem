import { Injectable, NotFoundException } from '@nestjs/common';
import { QUESTION_TYPE_INFO, type AssessmentQuestion, type AssessmentQuestionType } from '@teacheros/shared';
import { AccessService } from '../common/access/access.service';
import { AuthUser, isAdmin } from '../common/types/auth-user';
import { AssignmentsService, officialSubmission } from '../assignments/assignments.service';
import { PrismaService } from '../prisma/prisma.service';
import { analyzeItems, type OnlineResultLike } from './analytics-items';
import {
  correlation,
  describe,
  histogram,
  histogram10,
  levelCounts,
  levelOf,
  longestStreak,
  mean,
  pct,
  rankOf,
  riskFlags,
  trendSlope,
} from './analytics-math';

/** Bài trực tuyến cần học sinh nộp (để tính thiếu bài / nộp muộn). */
const SUBMIT_TYPES = ['QUIZ', 'EXERCISE', 'SCRATCH'] as const;
const KINDS = ['TX', 'GK', 'CK', 'OTHER'] as const;
const KIND_LABEL: Record<(typeof KINDS)[number], string> = { TX: 'thường xuyên', GK: 'giữa kỳ', CK: 'cuối kỳ', OTHER: 'khác' };
const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const GENDER_LABEL = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as const;
const ATT_CODE = { PRESENT: 'P', LATE: 'L', EXCUSED_ABSENT: 'E', UNEXCUSED_ABSENT: 'U', OTHER: 'O' } as const;
type AttCode = (typeof ATT_CODE)[keyof typeof ATT_CODE];

export type InsightTone = 'good' | 'info' | 'warning' | 'critical';
export interface Insight {
  tone: InsightTone;
  text: string;
}

const vn = (n: number | null | undefined, digits = 2) => (n === null || n === undefined ? '—' : String(Math.round(n * 10 ** digits) / 10 ** digits).replace('.', ','));
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Trạng thái một học sinh với một bài. */
export type MarkStatus = 'GRADED' | 'PENDING' | 'ABSENT' | 'MISSING' | 'NOT_DUE' | 'NONE';


@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly assignments: AssignmentsService,
  ) {}

  /** Phân tích chi tiết một lớp. */
  async classReport(user: AuthUser, classId: string) {
    const gb = await this.assignments.gradebook(user, classId); // đã kiểm tra quyền với lớp
    const klass = await this.prisma.class.findUniqueOrThrow({ where: { id: classId }, select: { id: true, name: true, gradeLevel: true, term: { select: { name: true } } } });
    const now = new Date();
    const studentIds = gb.rows.map((r) => r.studentId);
    const teacherFilter = isAdmin(user) ? {} : { teacherId: user.teacherId ?? '' };

    const [genders, colSubs] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, gender: true } }),
      this.prisma.submission.findMany({
        where: { assignmentClassId: { in: gb.columns.map((c) => c.assignmentClassId) }, studentId: { in: studentIds }, status: { not: 'IN_PROGRESS' } },
        include: { grade: true },
      }),
    ]);
    const genderOf = new Map(genders.map((g) => [g.id, g.gender]));

    // ── Nộp bài: các bài trực tuyến/thực hành đã quá hạn ──
    const dueAcs = await this.prisma.assignmentClass.findMany({
      where: { classId, dueAt: { lt: now }, assignment: { deletedAt: null, status: { not: 'DRAFT' }, gameTemplate: null, type: { in: [...SUBMIT_TYPES] }, ...teacherFilter } },
      select: { id: true, dueAt: true, studentIds: true, assignment: { select: { id: true, title: true } } },
      orderBy: { dueAt: 'asc' },
    });
    const dueSubs = dueAcs.length
      ? await this.prisma.submission.findMany({
          where: { assignmentClassId: { in: dueAcs.map((a) => a.id) }, studentId: { in: studentIds }, status: { not: 'IN_PROGRESS' } },
          select: { assignmentClassId: true, studentId: true, isLate: true },
        })
      : [];
    const subKey = new Map<string, boolean>(); // `${acId}:${studentId}` → muộn?
    for (const s of dueSubs) {
      const k = `${s.assignmentClassId}:${s.studentId}`;
      subKey.set(k, (subKey.get(k) ?? true) && s.isLate);
    }
    const submissions = dueAcs.map((ac) => {
      let onTime = 0;
      let late = 0;
      // Bài giao riêng một số em: chỉ tính các em được giao
      const ids = ac.studentIds.length ? studentIds.filter((id) => ac.studentIds.includes(id)) : studentIds;
      for (const id of ids) {
        const v = subKey.get(`${ac.id}:${id}`);
        if (v === false) onTime++;
        else if (v === true) late++;
      }
      return { assignmentId: ac.assignment.id, title: ac.assignment.title, dueAt: ac.dueAt, onTime, late, missing: ids.length - onTime - late };
    });

    // ── Điểm danh ──
    const sessions = await this.prisma.attendanceSession.findMany({
      where: { classId },
      select: { id: true, date: true, records: { select: { studentId: true, status: true } } },
      orderBy: { date: 'asc' },
    });
    const att = new Map<string, { total: number; present: number; late: number; excused: number; unexcused: number; codes: (AttCode | null)[] }>();
    for (const id of studentIds) att.set(id, { total: 0, present: 0, late: 0, excused: 0, unexcused: 0, codes: [] });
    const weekday = WEEKDAYS.map((label) => ({ label, sessions: 0, present: 0, late: 0, absent: 0 }));
    const statusTotals = { present: 0, late: 0, excused: 0, unexcused: 0 };
    const byDate = sessions.map((s) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      const seen = new Map<string, AttCode>();
      for (const r of s.records) {
        const a = att.get(r.studentId);
        if (r.status === 'PRESENT') present++;
        else if (r.status === 'LATE') late++;
        else if (r.status === 'EXCUSED_ABSENT' || r.status === 'UNEXCUSED_ABSENT') absent++;
        if (!a) continue;
        seen.set(r.studentId, ATT_CODE[r.status]);
        a.total++;
        if (r.status === 'PRESENT') {
          a.present++;
          statusTotals.present++;
        } else if (r.status === 'LATE') {
          a.late++;
          statusTotals.late++;
        } else if (r.status === 'EXCUSED_ABSENT') {
          a.excused++;
          statusTotals.excused++;
        } else if (r.status === 'UNEXCUSED_ABSENT') {
          a.unexcused++;
          statusTotals.unexcused++;
        }
      }
      for (const id of studentIds) att.get(id)!.codes.push(seen.get(id) ?? null);
      const w = weekday[s.date.getUTCDay()];
      w.sessions++;
      w.present += present;
      w.late += late;
      w.absent += absent;
      return { date: dayKey(s.date), present, late, absent, rate: pct(present + late, present + late + absent) };
    });

    // ── Điểm từng bài, tình trạng từng ô ──
    const subsBy = new Map<string, typeof colSubs>();
    for (const s of colSubs) {
      const k = `${s.assignmentClassId}:${s.studentId}`;
      const arr = subsBy.get(k);
      if (arr) arr.push(s);
      else subsBy.set(k, [s]);
    }
    const markStatus = (colIdx: number, studentId: string): MarkStatus => {
      const c = gb.columns[colIdx];
      const sc = gb.rows.find((r) => r.studentId === studentId)!.scores[colIdx];
      if (!sc.assigned) return 'NONE';
      if (sc.score10 !== null) return 'GRADED';
      if (sc.absent) return 'ABSENT';
      const off = officialSubmission(subsBy.get(`${c.assignmentClassId}:${studentId}`) ?? []);
      if (off) return 'PENDING';
      if (c.mode === 'PAPER') return 'NONE';
      return c.dueAt && c.dueAt < now ? 'MISSING' : 'NOT_DUE';
    };

    const colVals = gb.columns.map((_, i) => gb.rows.map((r) => r.scores[i].score10).filter((x): x is number => x !== null));
    const colMeans = colVals.map((v) => mean(v));

    // ── Từng học sinh ──
    const averagesAll = gb.rows.map((r) => r.average.value).filter((x): x is number => x !== null);
    const students = gb.rows.map((r) => {
      const a = att.get(r.studentId)!;
      let missing = 0;
      let lateSubs = 0;
      for (const ac of dueAcs) {
        if (ac.studentIds.length && !ac.studentIds.includes(r.studentId)) continue; // bài không giao cho em này
        const v = subKey.get(`${ac.id}:${r.studentId}`);
        if (v === undefined) missing++;
        else if (v) lateSubs++;
      }
      const ordered = gb.columns
        .map((c, i) => ({ t: new Date(c.date).getTime(), v: r.scores[i].score10, rel: r.scores[i].score10 !== null && colMeans[i] !== null ? r.scores[i].score10! - colMeans[i]! : null }))
        .sort((x, y) => x.t - y.t);
      const scores10 = ordered.map((o) => o.v).filter((x): x is number => x !== null);
      const kindAvg = Object.fromEntries(
        KINDS.map((k) => [k, mean(gb.columns.map((c, i) => (c.kind === k ? r.scores[i].score10 : null)).filter((x): x is number => x !== null))]),
      ) as Record<(typeof KINDS)[number], number | null>;
      const absentFlags = a.codes.filter((c) => c !== null).map((c) => c === 'E' || c === 'U');
      return {
        studentId: r.studentId,
        studentNumber: r.studentNumber,
        studentCode: r.studentCode,
        fullName: r.fullName,
        gender: genderOf.get(r.studentId) ?? null,
        average: r.average.value,
        averageComplete: r.average.complete,
        level: levelOf(r.average.value),
        rank: r.average.value === null ? null : rankOf(r.average.value, averagesAll),
        scores: scores10.length,
        best: scores10.length ? Math.max(...scores10) : null,
        worst: scores10.length ? Math.min(...scores10) : null,
        /** Điểm thay đổi trung bình mỗi bài (+ tiến bộ, − sa sút) */
        trend: trendSlope(scores10),
        /** Lệch so với TB lớp ở các bài gần đây (dương = cao hơn lớp) */
        relative: mean(ordered.map((o) => o.rel).filter((x): x is number => x !== null)),
        kindAvg,
        marks: r.scores.map((s) => s.score10),
        markStatus: gb.columns.map((_, i) => markStatus(i, r.studentId)),
        attendanceRate: pct(a.present + a.late, a.total),
        absentExcused: a.excused,
        absentUnexcused: a.unexcused,
        lateArrivals: a.late,
        absentStreak: longestStreak(absentFlags),
        missing,
        lateSubmissions: lateSubs,
        flags: riskFlags({ average: r.average.value, scores10, attendanceTotal: a.total, absentExcused: a.excused, absentUnexcused: a.unexcused, missing }),
      };
    });

    // ── Từng bài có điểm ──
    const assessments = gb.columns.map((c, i) => {
      const vals = colVals[i];
      const st = students.map((s) => s.markStatus[i]);
      const subs = colSubs.filter((s) => s.assignmentClassId === c.assignmentClassId);
      const durations = subs.map((s) => s.durationSeconds).filter((x): x is number => !!x && x > 0);
      return {
        id: c.id,
        title: c.title,
        kind: c.kind,
        mode: c.mode,
        totalPoints: c.totalPoints,
        dueAt: c.dueAt,
        date: c.date,
        average10: mean(vals),
        graded: vals.length,
        gradedRate: pct(vals.length, gb.rows.length),
        below5: vals.filter((v) => v < 5).length,
        histogram: histogram(vals),
        histogram10: histogram10(vals),
        stats: describe(vals),
        absent: st.filter((x) => x === 'ABSENT').length,
        missing: st.filter((x) => x === 'MISSING').length,
        pending: st.filter((x) => x === 'PENDING').length,
        late: subs.filter((s) => s.isLate).length,
        avgMinutes: durations.length ? Math.round((durations.reduce((t, x) => t + x, 0) / durations.length / 60) * 10) / 10 : null,
      };
    });

    const totalAbs = students.reduce((t, s) => t + s.absentExcused + s.absentUnexcused, 0);
    const attTotal = [...att.values()].reduce((t, a) => t + a.total, 0);
    const attPresent = [...att.values()].reduce((t, a) => t + a.present + a.late, 0);
    const expected = dueAcs.reduce((t, ac) => t + (ac.studentIds.length ? studentIds.filter((id) => ac.studentIds.includes(id)).length : students.length), 0);
    const submitted = expected - students.reduce((t, s) => t + s.missing, 0);
    const averages = students.map((s) => s.average);
    const avgVals = averages.filter((x): x is number => x !== null);

    const kindAverages = KINDS.map((k) => {
      const v = gb.columns.flatMap((c, i) => (c.kind === k ? colVals[i] : []));
      return { kind: k, label: KIND_LABEL[k], count: gb.columns.filter((c) => c.kind === k).length, average: mean(v) };
    }).filter((k) => k.count > 0);

    const genderGroups = (['MALE', 'FEMALE', 'OTHER'] as const)
      .map((g) => {
        const ss = students.filter((s) => s.gender === g);
        return {
          gender: g,
          label: GENDER_LABEL[g],
          count: ss.length,
          average: mean(ss.map((s) => s.average).filter((x): x is number => x !== null)),
          attendanceRate: mean(ss.map((s) => s.attendanceRate).filter((x): x is number => x !== null)),
        };
      })
      .filter((g) => g.count > 0);

    const timeline = assessments
      .filter((a) => a.average10 !== null)
      .sort((x, y) => new Date(x.date).getTime() - new Date(y.date).getTime())
      .map((a) => ({ id: a.id, title: a.title, kind: a.kind, date: a.date, average: a.average10!, median: a.stats.median, min: a.stats.min, max: a.stats.max }));

    const attVsScore = correlation(students.filter((s) => s.average !== null && s.attendanceRate !== null).map((s) => [s.attendanceRate!, s.average!] as [number, number]));
    const recent = sessions.slice(-30);

    const summary = {
      classAverage: mean(avgVals),
      levels: levelCounts(averages),
      histogram: histogram(avgVals),
      histogram10: histogram10(avgVals),
      stats: describe(avgVals),
      attendanceRate: pct(attPresent, attTotal),
      attendanceSessions: sessions.length,
      absences: totalAbs,
      submissionRate: pct(submitted, expected),
      dueAssignments: dueAcs.length,
      missingTotal: expected - submitted,
      lateTotal: students.reduce((t, s) => t + s.lateSubmissions, 0),
      atRisk: students.filter((s) => s.flags.length).length,
      assessmentCount: gb.columns.length,
      classTrend: trendSlope(timeline.map((t) => t.average)),
      attendanceScoreCorrelation: attVsScore,
    };

    const report = {
      class: { id: klass.id, name: klass.name, gradeLevel: klass.gradeLevel, termName: klass.term?.name ?? null },
      studentCount: students.length,
      summary,
      kindAverages,
      genderGroups,
      timeline,
      assessments,
      submissions,
      attendance: byDate.slice(-30),
      attendanceByWeekday: weekday
        .map((w, i) => ({ ...w, day: i, rate: pct(w.present + w.late, w.present + w.late + w.absent) }))
        .filter((w) => w.sessions > 0)
        .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7)),
      attendanceTotals: statusTotals,
      attendanceMatrix: {
        sessions: recent.map((s) => ({ id: s.id, date: dayKey(s.date) })),
        rows: students.map((s) => ({ studentId: s.studentId, codes: att.get(s.studentId)!.codes.slice(-recent.length) })),
      },
      students,
      insights: [] as Insight[],
    };
    report.insights = this.classInsights(report);
    return report;
  }

  /** Nhận định tự động bằng lời cho một lớp (ưu tiên điều cần làm ngay). */
  private classInsights(r: {
    studentCount: number;
    summary: { classAverage: number | null; stats: { sd: number | null; passRate: number | null; goodRate: number | null; n: number }; attendanceRate: number | null; submissionRate: number | null; classTrend: number | null; attendanceScoreCorrelation: number | null };
    kindAverages: { kind: string; label: string; average: number | null }[];
    assessments: { title: string; average10: number | null; graded: number; below5: number; missing: number; pending: number }[];
    attendanceByWeekday: { label: string; rate: number | null; sessions: number }[];
    students: { fullName: string; average: number | null; trend: number | null; scores: number; absentStreak: number; missing: number; flags: string[] }[];
    genderGroups: { label: string; average: number | null; count: number }[];
  }): Insight[] {
    const out: Insight[] = [];
    const s = r.summary;
    if (!r.studentCount) return [{ tone: 'info', text: 'Lớp chưa có học sinh.' }];
    if (s.stats.n === 0) out.push({ tone: 'info', text: 'Chưa có điểm trung bình — hãy nhập điểm ít nhất một bài để có phân tích kết quả học tập.' });
    else {
      out.push({
        tone: s.classAverage !== null && s.classAverage < 5 ? 'critical' : s.classAverage !== null && s.classAverage >= 7 ? 'good' : 'info',
        text: `ĐTB lớp ${vn(s.classAverage)}; ${vn(s.stats.passRate, 1)}% học sinh đạt từ 5 trở lên, ${vn(s.stats.goodRate, 1)}% đạt mức Tốt (≥ 8).`,
      });
      if (s.stats.sd !== null && s.stats.sd >= 2) out.push({ tone: 'warning', text: `Điểm phân tán mạnh (độ lệch chuẩn ${vn(s.stats.sd)}) — lớp có khoảng cách lớn giữa nhóm giỏi và nhóm yếu; nên chia nhóm/giao bài phân hóa.` });
    }
    if (s.classTrend !== null && Math.abs(s.classTrend) >= 0.3)
      out.push({ tone: s.classTrend > 0 ? 'good' : 'warning', text: `Điểm trung bình các bài đang ${s.classTrend > 0 ? 'tăng' : 'giảm'} khoảng ${vn(Math.abs(s.classTrend))} điểm mỗi bài.` });

    const graded = r.assessments.filter((a) => a.average10 !== null && a.graded >= 3);
    if (graded.length >= 2) {
      const lo = graded.reduce((a, b) => (b.average10! < a.average10! ? b : a));
      const hi = graded.reduce((a, b) => (b.average10! > a.average10! ? b : a));
      out.push({ tone: lo.average10! < 5 ? 'critical' : 'info', text: `Bài thấp nhất: “${lo.title}” (TB ${vn(lo.average10)}, ${lo.below5}/${lo.graded} em dưới 5). Bài cao nhất: “${hi.title}” (TB ${vn(hi.average10)}).` });
    }
    const pend = r.assessments.reduce((t, a) => t + a.pending, 0);
    if (pend) out.push({ tone: 'warning', text: `Còn ${pend} bài làm đã nộp nhưng chưa có điểm (cần chấm tay).` });

    const k = Object.fromEntries(r.kindAverages.map((x) => [x.kind, x.average]));
    if (k.TX != null && k.CK != null && k.TX - k.CK >= 1.5)
      out.push({ tone: 'warning', text: `Điểm cuối kỳ (${vn(k.CK)}) thấp hơn hẳn điểm thường xuyên (${vn(k.TX)}) — có thể học sinh chưa nắm chắc kiến thức tổng hợp; nên ôn tập trước kiểm tra định kỳ.` });

    if (s.attendanceRate !== null) {
      out.push({ tone: s.attendanceRate < 90 ? 'warning' : 'good', text: `Tỉ lệ chuyên cần ${vn(s.attendanceRate, 1)}%.` });
      const wd = r.attendanceByWeekday.filter((w) => w.rate !== null && w.sessions >= 2);
      if (wd.length >= 2) {
        const worst = wd.reduce((a, b) => (b.rate! < a.rate! ? b : a));
        const best = wd.reduce((a, b) => (b.rate! > a.rate! ? b : a));
        if (best.rate! - worst.rate! >= 5) out.push({ tone: 'info', text: `${worst.label} có tỉ lệ có mặt thấp nhất (${vn(worst.rate, 1)}%, so với ${vn(best.rate, 1)}% ở ${best.label}).` });
      }
    }
    if (s.attendanceScoreCorrelation !== null && s.attendanceScoreCorrelation >= 0.4)
      out.push({ tone: 'info', text: `Chuyên cần và điểm số có liên hệ rõ (hệ số tương quan ${vn(s.attendanceScoreCorrelation)}): em nào vắng nhiều thường điểm thấp hơn.` });
    const streak = r.students.filter((x) => x.absentStreak >= 3);
    if (streak.length) out.push({ tone: 'critical', text: `${streak.length} em từng vắng liên tiếp từ 3 buổi trở lên: ${streak.slice(0, 5).map((x) => x.fullName).join(', ')}${streak.length > 5 ? '…' : ''}.` });

    if (s.submissionRate !== null) out.push({ tone: s.submissionRate < 80 ? 'warning' : 'good', text: `Tỉ lệ nộp bài trực tuyến ${vn(s.submissionRate, 1)}%.` });
    const miss = r.students.filter((x) => x.missing >= 2);
    if (miss.length) out.push({ tone: 'warning', text: `${miss.length} em thiếu từ 2 bài trở lên: ${miss.slice(0, 5).map((x) => `${x.fullName} (${x.missing})`).join(', ')}${miss.length > 5 ? '…' : ''}.` });

    const withTrend = r.students.filter((x) => x.trend !== null && x.scores >= 3);
    const up = [...withTrend].sort((a, b) => b.trend! - a.trend!).filter((x) => x.trend! >= 0.5).slice(0, 3);
    const down = [...withTrend].sort((a, b) => a.trend! - b.trend!).filter((x) => x.trend! <= -0.5).slice(0, 3);
    if (up.length) out.push({ tone: 'good', text: `Tiến bộ rõ: ${up.map((x) => `${x.fullName} (+${vn(x.trend)}/bài)`).join(', ')} — nên khen ngợi kịp thời.` });
    if (down.length) out.push({ tone: 'warning', text: `Đang sa sút: ${down.map((x) => `${x.fullName} (${vn(x.trend)}/bài)`).join(', ')} — nên trao đổi riêng với các em.` });

    const g = r.genderGroups.filter((x) => x.average !== null && x.count >= 3);
    if (g.length === 2 && Math.abs(g[0].average! - g[1].average!) >= 1)
      out.push({ tone: 'info', text: `Chênh lệch theo giới: ĐTB ${g[0].label} ${vn(g[0].average)}, ${g[1].label} ${vn(g[1].average)}.` });
    return out;
  }

  /** Phân tích một bài kiểm tra trong lớp: thống kê điểm, xếp hạng, và phân tích từng câu hỏi (bài trực tuyến). */
  async assessmentReport(user: AuthUser, classId: string, assignmentId: string) {
    const gb = await this.assignments.gradebook(user, classId);
    const ci = gb.columns.findIndex((c) => c.id === assignmentId);
    if (ci < 0) throw new NotFoundException('Không tìm thấy bài kiểm tra trong lớp này');
    const col = gb.columns[ci];
    const now = new Date();
    const [a, subs] = await Promise.all([
      this.prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId }, select: { title: true, type: true, questionData: true, timeLimitMinutes: true, description: true } }),
      this.prisma.submission.findMany({ where: { assignmentClassId: col.assignmentClassId, status: { not: 'IN_PROGRESS' } }, include: { grade: true } }),
    ]);
    const questions = (Array.isArray(a.questionData) ? (a.questionData as unknown as AssessmentQuestion[]) : []).filter((q) => q && typeof q === 'object' && 'id' in q);

    const vals = gb.rows.map((r) => r.scores[ci].score10).filter((x): x is number => x !== null);
    const all = vals;
    const rows = gb.rows.map((r) => {
      const sc = r.scores[ci];
      const off = officialSubmission(subs.filter((s) => s.studentId === r.studentId));
      const status: MarkStatus = !sc.assigned ? 'NONE' : sc.score10 !== null ? 'GRADED' : sc.absent ? 'ABSENT' : off ? 'PENDING' : col.mode === 'PAPER' ? 'NONE' : col.dueAt && col.dueAt < now ? 'MISSING' : 'NOT_DUE';
      return {
        studentId: r.studentId,
        studentNumber: r.studentNumber,
        studentCode: r.studentCode,
        fullName: r.fullName,
        score: sc.score,
        score10: sc.score10,
        rank: sc.score10 === null ? null : rankOf(sc.score10, all),
        status,
        late: !!off?.isLate,
        attempts: subs.filter((s) => s.studentId === r.studentId).length,
        minutes: off?.durationSeconds ? Math.round((off.durationSeconds / 60) * 10) / 10 : null,
        submittedAt: off?.submittedAt ?? null,
        comment: off?.grade?.comment ?? null,
        result: (off?.result ?? null) as OnlineResultLike | null,
      };
    });

    // ── Phân tích từng câu ──
    const { items, types, answered } = analyzeItems(questions, rows.map((r) => r.result).filter((x): x is OnlineResultLike => !!x));

    const insights: Insight[] = [];
    const st = describe(vals);
    if (!vals.length) insights.push({ tone: 'info', text: 'Bài chưa có điểm.' });
    else {
      insights.push({ tone: st.mean! < 5 ? 'critical' : st.mean! >= 7 ? 'good' : 'info', text: `TB ${vn(st.mean)}, trung vị ${vn(st.median)}, cao nhất ${vn(st.max)}, thấp nhất ${vn(st.min)}; ${vn(st.passRate, 1)}% đạt từ 5.` });
      const prevMeans = gb.columns
        .map((c, i) => ({ c, m: mean(gb.rows.map((r) => r.scores[i].score10).filter((x): x is number => x !== null)) }))
        .filter((x) => x.c.id !== assignmentId && x.m !== null);
      if (prevMeans.length) {
        const others = mean(prevMeans.map((x) => x.m!))!;
        const diff = st.mean! - others;
        if (Math.abs(diff) >= 0.5) insights.push({ tone: diff > 0 ? 'good' : 'warning', text: `${diff > 0 ? 'Cao' : 'Thấp'} hơn TB các bài khác của lớp ${vn(Math.abs(diff))} điểm (${vn(others)}).` });
      }
    }
    const hard = items.filter((i) => i.p !== null && i.p < 0.4 && i.responses >= 3);
    if (hard.length) insights.push({ tone: 'critical', text: `Câu cần dạy lại: ${hard.map((i) => `câu ${i.index} (${Math.round(i.p! * 100)}% điểm)`).join(', ')}.` });
    const easy = items.filter((i) => i.p !== null && i.p > 0.9 && i.responses >= 3);
    if (easy.length) insights.push({ tone: 'info', text: `Câu quá dễ (trên 90% làm đúng): ${easy.map((i) => i.index).join(', ')} — có thể nâng độ khó ở đề sau.` });
    const weak = items.filter((i) => i.d !== null && i.d < 0.2 && i.responses >= 8);
    if (weak.length) insights.push({ tone: 'warning', text: `Câu phân loại kém (học sinh giỏi và yếu làm như nhau): ${weak.map((i) => i.index).join(', ')} — nên xem lại cách hỏi hoặc đáp án.` });
    const neg = items.filter((i) => i.d !== null && i.d < 0 && i.responses >= 8);
    if (neg.length) insights.push({ tone: 'critical', text: `Câu ${neg.map((i) => i.index).join(', ')}: nhóm điểm cao làm sai nhiều hơn nhóm điểm thấp — có thể sai đáp án hoặc câu hỏi gây hiểu nhầm.` });
    for (const i of items) {
      if (!i.options || i.responses < 5) continue;
      const wrongTop = i.options.filter((o) => !o.correct).sort((x, y) => y.count - x.count)[0];
      const right = i.options.filter((o) => o.correct).reduce((t, o) => t + o.count, 0);
      if (wrongTop && wrongTop.count > right) insights.push({ tone: 'warning', text: `Câu ${i.index}: nhiều em chọn phương án ${wrongTop.label} (${wrongTop.count} em) hơn đáp án đúng — có thể có hiểu lầm chung cần giải thích.` });
    }
    const missing = rows.filter((r) => r.status === 'MISSING').length;
    if (missing) insights.push({ tone: 'warning', text: `${missing} em chưa nộp bài dù đã hết hạn.` });

    return {
      class: gb.class,
      assessment: { id: col.id, title: col.title, kind: col.kind, mode: col.mode, totalPoints: col.totalPoints, dueAt: col.dueAt, date: col.date, questionCount: questions.length, timeLimitMinutes: a.timeLimitMinutes },
      stats: st,
      histogram10: histogram10(vals),
      counts: {
        students: rows.length,
        graded: rows.filter((r) => r.status === 'GRADED').length,
        pending: rows.filter((r) => r.status === 'PENDING').length,
        absent: rows.filter((r) => r.status === 'ABSENT').length,
        missing,
        late: rows.filter((r) => r.late).length,
      },
      avgMinutes: mean(rows.map((r) => r.minutes).filter((x): x is number => x !== null)),
      rows: rows.map(({ result: _r, ...rest }) => rest),
      items,
      types,
      hasItemData: answered > 0 && items.length > 0,
      insights,
    };
  }

  /** Hồ sơ học tập một học sinh trong lớp. */
  async studentReport(user: AuthUser, classId: string, studentId: string) {
    const report = await this.classReport(user, classId);
    const s = report.students.find((x) => x.studentId === studentId);
    if (!s) throw new NotFoundException('Học sinh không thuộc lớp này');

    const gb = await this.assignments.gradebook(user, classId);
    const assignments = gb.columns.length
      ? await this.prisma.assignment.findMany({ where: { id: { in: gb.columns.map((c) => c.id) } }, select: { id: true, questionData: true } })
      : [];
    const qById = new Map<string, AssessmentQuestion>();
    for (const a of assignments) for (const q of Array.isArray(a.questionData) ? (a.questionData as unknown as AssessmentQuestion[]) : []) if (q?.id) qById.set(`${a.id}:${q.id}`, q);

    // Tỉ lệ điểm theo dạng câu hỏi: học sinh vs cả lớp
    const typeAgg = new Map<string, { me: number[]; cls: number[] }>();
    const classSubs = gb.columns.length
      ? await this.prisma.submission.findMany({
          where: { assignmentClassId: { in: gb.columns.map((c) => c.assignmentClassId) }, status: { not: 'IN_PROGRESS' } },
          include: { grade: true },
        })
      : [];
    const subs = classSubs.filter((x) => x.studentId === studentId);
    const grouped = new Map<string, typeof classSubs>();
    for (const x of classSubs) {
      const k = `${x.assignmentClassId}:${x.studentId}`;
      grouped.set(k, [...(grouped.get(k) ?? []), x]);
    }
    const officialBy = new Map<string, (typeof classSubs)[number]>();
    for (const [k, arr] of grouped) {
      const off = officialSubmission(arr);
      if (off) officialBy.set(k, off);
    }
    for (const [k, off] of officialBy) {
      const res = off.result as OnlineResultLike | null;
      if (!res?.items) continue;
      const mine = k.endsWith(`:${studentId}`);
      for (const [qid, it] of Object.entries(res.items)) {
        const q = qById.get(`${off.assignmentId}:${qid}`);
        const got = it.manual ?? it.auto;
        if (!q || got === null || got === undefined || !it.max) continue;
        const e = typeAgg.get(q.type) ?? { me: [], cls: [] };
        const ratio = Math.max(0, Math.min(1, got / it.max));
        e.cls.push(ratio);
        if (mine) e.me.push(ratio);
        typeAgg.set(q.type, e);
      }
    }
    const questionTypes = [...typeAgg.entries()]
      .filter(([, v]) => v.me.length)
      .map(([t, v]) => ({
        type: t,
        label: QUESTION_TYPE_INFO[t as AssessmentQuestionType]?.name ?? t,
        questions: v.me.length,
        me: Math.round((v.me.reduce((a, b) => a + b, 0) / v.me.length) * 1000) / 10,
        cls: Math.round((v.cls.reduce((a, b) => a + b, 0) / v.cls.length) * 1000) / 10,
      }));

    const idx = report.students.indexOf(s);
    const timeline = report.assessments
      .map((a, i) => {
        const mine = s.marks[i];
        const colVals = report.students.map((x) => x.marks[i]).filter((x): x is number => x !== null);
        const off = officialSubmission(subs.filter((x) => x.assignmentClassId === gb.columns[i].assignmentClassId));
        return {
          id: a.id,
          title: a.title,
          kind: a.kind,
          mode: a.mode,
          date: a.date,
          score10: mine,
          score: gb.rows[idx]?.scores[i]?.score ?? null,
          totalPoints: a.totalPoints,
          status: s.markStatus[i],
          classAverage: a.average10,
          rank: mine === null ? null : rankOf(mine, colVals),
          of: colVals.length,
          late: !!off?.isLate,
          comment: off?.grade?.comment ?? null,
        };
      })
      .sort((x, y) => new Date(x.date).getTime() - new Date(y.date).getTime());

    const records = await this.prisma.attendanceRecord.findMany({
      where: { studentId, session: { classId } },
      select: { status: true, note: true, session: { select: { date: true } } },
      orderBy: { session: { date: 'desc' } },
      take: 120,
    });
    const absWeekday = WEEKDAYS.map((label) => ({ label, absent: 0, total: 0 }));
    for (const r of records) {
      const w = absWeekday[r.session.date.getUTCDay()];
      w.total++;
      if (r.status === 'EXCUSED_ABSENT' || r.status === 'UNEXCUSED_ABSENT') w.absent++;
    }

    const classKind = Object.fromEntries(report.kindAverages.map((k) => [k.kind, k.average]));
    const insights: Insight[] = [];
    if (s.average !== null)
      insights.push({
        tone: s.average < 5 ? 'critical' : s.average >= 8 ? 'good' : 'info',
        text: `ĐTB ${vn(s.average)} (${s.level ? { TOT: 'Tốt', KHA: 'Khá', DAT: 'Đạt', CHUA_DAT: 'Chưa đạt' }[s.level] : '—'}), xếp thứ ${s.rank}/${report.students.filter((x) => x.average !== null).length} trong lớp; ${s.relative !== null ? `${s.relative >= 0 ? 'cao' : 'thấp'} hơn TB lớp ${vn(Math.abs(s.relative))} điểm mỗi bài.` : ''}`,
      });
    if (s.trend !== null && Math.abs(s.trend) >= 0.3) insights.push({ tone: s.trend > 0 ? 'good' : 'warning', text: `Điểm đang ${s.trend > 0 ? 'tiến bộ' : 'giảm'} khoảng ${vn(Math.abs(s.trend))} điểm mỗi bài.` });
    const strong = questionTypes.filter((q) => q.questions >= 3 && q.me - q.cls >= 15);
    const weak = questionTypes.filter((q) => q.questions >= 3 && q.cls - q.me >= 15);
    if (strong.length) insights.push({ tone: 'good', text: `Làm tốt dạng: ${strong.map((q) => `${q.label} (${vn(q.me, 1)}% so với lớp ${vn(q.cls, 1)}%)`).join('; ')}.` });
    if (weak.length) insights.push({ tone: 'warning', text: `Cần luyện thêm dạng: ${weak.map((q) => `${q.label} (${vn(q.me, 1)}% so với lớp ${vn(q.cls, 1)}%)`).join('; ')}.` });
    if (s.kindAvg.CK != null && classKind.CK != null && s.kindAvg.TX != null && s.kindAvg.TX - s.kindAvg.CK >= 2)
      insights.push({ tone: 'warning', text: `Điểm cuối kỳ (${vn(s.kindAvg.CK)}) thấp hơn nhiều so với điểm thường xuyên (${vn(s.kindAvg.TX)}).` });
    if (s.absentExcused + s.absentUnexcused > 0)
      insights.push({ tone: s.absentUnexcused >= 3 || s.absentStreak >= 3 ? 'critical' : 'info', text: `Vắng ${s.absentExcused + s.absentUnexcused} buổi (${s.absentUnexcused} không phép), đi muộn ${s.lateArrivals} lần${s.absentStreak >= 2 ? `, có lần vắng ${s.absentStreak} buổi liên tiếp` : ''}.` });
    const wdMax = absWeekday.filter((w) => w.absent >= 2).sort((a, b) => b.absent - a.absent)[0];
    if (wdMax) insights.push({ tone: 'info', text: `Hay vắng vào ${wdMax.label} (${wdMax.absent}/${wdMax.total} buổi).` });
    if (s.missing) insights.push({ tone: s.missing >= 2 ? 'warning' : 'info', text: `Chưa nộp ${s.missing} bài đã hết hạn${s.lateSubmissions ? `, nộp muộn ${s.lateSubmissions} bài` : ''}.` });
    if (!insights.length) insights.push({ tone: 'info', text: 'Chưa đủ dữ liệu để nhận định.' });

    return {
      class: report.class,
      student: s,
      classAverage: report.summary.classAverage,
      classKind,
      timeline,
      questionTypes,
      attendance: {
        records: records.map((r) => ({ date: dayKey(r.session.date), status: r.status, note: r.note })),
        weekday: absWeekday.filter((w) => w.total > 0),
      },
      missingWork: s.missing ? await this.missingFor(classId, studentId, user) : [],
      insights,
    };
  }

  private async missingFor(classId: string, studentId: string, user: AuthUser) {
    const now = new Date();
    const acs = await this.prisma.assignmentClass.findMany({
      where: { classId, dueAt: { lt: now }, OR: [{ studentIds: { isEmpty: true } }, { studentIds: { has: studentId } }], assignment: { deletedAt: null, status: { not: 'DRAFT' }, gameTemplate: null, type: { in: [...SUBMIT_TYPES] }, ...(isAdmin(user) ? {} : { teacherId: user.teacherId ?? '' }) } },
      select: { id: true, dueAt: true, assignment: { select: { id: true, title: true } }, submissions: { where: { studentId, status: { not: 'IN_PROGRESS' } }, select: { id: true }, take: 1 } },
      orderBy: { dueAt: 'asc' },
    });
    return acs.filter((a) => !a.submissions.length).map((a) => ({ assignmentId: a.assignment.id, title: a.assignment.title, dueAt: a.dueAt }));
  }

  /** Tổng quan mọi lớp năm học hiện tại của giáo viên. */
  async overview(user: AuthUser) {
    const ids = await this.access.manageableClassIds(user);
    const classes = await this.prisma.class.findMany({
      where: { deletedAt: null, academicYear: { isCurrent: true }, ...(ids ? { id: { in: ids } } : {}) },
      select: { id: true },
      orderBy: [{ gradeLevel: 'asc' }, { name: 'asc' }],
      take: 40,
    });
    const reports = [];
    for (const c of classes) reports.push(await this.classReport(user, c.id));
    const pendingGrading = user.teacherId
      ? await this.prisma.submission.count({ where: { status: 'SUBMITTED', grade: null, assignment: { teacherId: user.teacherId, deletedAt: null, gameTemplate: null } } })
      : 0;
    const allAvgs = reports.flatMap((r) => r.students.map((s) => s.average));
    const avgVals = allAvgs.filter((x): x is number => x !== null);

    // Xu hướng theo tháng: TB điểm các bài (trọng số theo số bài có điểm)
    const monthAgg = new Map<string, { sum: number; n: number; tests: number }>();
    for (const r of reports)
      for (const a of r.assessments) {
        if (a.average10 === null) continue;
        const m = new Date(a.date).toISOString().slice(0, 7);
        const e = monthAgg.get(m) ?? { sum: 0, n: 0, tests: 0 };
        e.sum += a.average10 * a.graded;
        e.n += a.graded;
        e.tests++;
        monthAgg.set(m, e);
      }
    const months = [...monthAgg.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, e]) => ({ month, average: Math.round((e.sum / e.n) * 100) / 100, tests: e.tests }));

    const attTotals = reports.reduce(
      (t, r) => ({ present: t.present + r.attendanceTotals.present, late: t.late + r.attendanceTotals.late, excused: t.excused + r.attendanceTotals.excused, unexcused: t.unexcused + r.attendanceTotals.unexcused }),
      { present: 0, late: 0, excused: 0, unexcused: 0 },
    );
    const all = reports.flatMap((r) => r.students.map((s) => ({ ...s, classId: r.class.id, className: r.class.name })));
    const withTrend = all.filter((s) => s.trend !== null && s.scores >= 3);
    const insights: Insight[] = [];
    if (reports.length >= 2) {
      const ranked = reports.filter((r) => r.summary.classAverage !== null).sort((a, b) => b.summary.classAverage! - a.summary.classAverage!);
      if (ranked.length >= 2)
        insights.push({ tone: 'info', text: `Lớp có ĐTB cao nhất: ${ranked[0].class.name} (${vn(ranked[0].summary.classAverage)}); thấp nhất: ${ranked[ranked.length - 1].class.name} (${vn(ranked[ranked.length - 1].summary.classAverage)}).` });
      const attRanked = reports.filter((r) => r.summary.attendanceRate !== null).sort((a, b) => a.summary.attendanceRate! - b.summary.attendanceRate!);
      if (attRanked.length && attRanked[0].summary.attendanceRate! < 90) insights.push({ tone: 'warning', text: `Chuyên cần thấp nhất ở lớp ${attRanked[0].class.name} (${vn(attRanked[0].summary.attendanceRate, 1)}%).` });
    }
    if (months.length >= 2) {
      const d = months[months.length - 1].average - months[months.length - 2].average;
      if (Math.abs(d) >= 0.3) insights.push({ tone: d > 0 ? 'good' : 'warning', text: `ĐTB các bài tháng gần nhất ${d > 0 ? 'tăng' : 'giảm'} ${vn(Math.abs(d))} điểm so với tháng trước.` });
    }
    const atRiskCount = all.filter((s) => s.flags.length).length;
    if (atRiskCount) insights.push({ tone: 'warning', text: `${atRiskCount} học sinh cần quan tâm ở ${new Set(all.filter((s) => s.flags.length).map((s) => s.classId)).size} lớp.` });
    if (pendingGrading) insights.push({ tone: 'warning', text: `${pendingGrading} bài làm đang chờ chấm.` });
    const ungraded = reports.filter((r) => r.studentCount > 0 && r.summary.assessmentCount === 0);
    if (ungraded.length) insights.push({ tone: 'info', text: `Chưa có đầu điểm nào ở lớp: ${ungraded.map((r) => r.class.name).join(', ')}.` });

    return {
      totals: {
        classes: reports.length,
        students: reports.reduce((t, r) => t + r.studentCount, 0),
        atRisk: atRiskCount,
        pendingGrading,
        levels: levelCounts(allAvgs),
        average: mean(avgVals),
        stats: describe(avgVals),
        histogram10: histogram10(avgVals),
        assessments: reports.reduce((t, r) => t + r.summary.assessmentCount, 0),
        attendanceRate: pct(attTotals.present + attTotals.late, attTotals.present + attTotals.late + attTotals.excused + attTotals.unexcused),
        attendanceTotals: attTotals,
        submissionRate: (() => {
          const exp = reports.reduce((t, r) => t + r.summary.dueAssignments * r.studentCount, 0);
          return pct(exp - reports.reduce((t, r) => t + r.summary.missingTotal, 0), exp);
        })(),
      },
      classes: reports.map((r) => ({ ...r.class, studentCount: r.studentCount, ...r.summary, kindAverages: r.kindAverages })),
      months,
      improved: [...withTrend].sort((a, b) => b.trend! - a.trend!).filter((s) => s.trend! > 0).slice(0, 8),
      declined: [...withTrend].sort((a, b) => a.trend! - b.trend!).filter((s) => s.trend! < 0).slice(0, 8),
      top: [...all].filter((s) => s.average !== null).sort((a, b) => b.average! - a.average!).slice(0, 10),
      atRisk: all
        .filter((s) => s.flags.length)
        .sort((a, b) => b.flags.length - a.flags.length || (a.average ?? 11) - (b.average ?? 11))
        .slice(0, 50),
      insights,
    };
  }
}
