'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { CalendarCheck, ChevronRight, ClipboardList, LayoutDashboard, Sparkles, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { buttonClass } from '@/components/ui/button';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import { KIND_LABEL, LEVEL_LABEL, useClassReport, type ClassReport, type StudentInsight } from './api';
import {
  ATT_STYLE,
  AttLegend,
  AXIS,
  ChartTip,
  CRITICAL,
  DescribeGrid,
  Empty,
  Flags,
  fmt,
  GRID,
  HBar,
  Histogram10,
  Insights,
  LEAF,
  LevelBars,
  LevelLegend,
  Panel,
  REF,
  scoreCellClass,
  signed,
  SKY,
  Stat,
  STATUS_SHORT,
  STATUS_TEXT,
  SUN,
  Tabs,
  Trend,
} from './analytics-ui';
import { AssessmentDetail } from './assessment-analytics';
import { StudentProfile } from './student-analytics';
import { useParams } from './use-params';

type Tab = 'overview' | 'tests' | 'attendance' | 'students';

export function ClassView({ classId }: { classId: string }) {
  const q = useClassReport(classId);
  const p = useParams();
  const tab = (p.get('tab') as Tab | null) ?? 'overview';
  const setTab = (t: Tab) => p.set({ tab: t === 'overview' ? null : t, test: null, student: null });
  if (q.isPending) return <ListSkeleton rows={8} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const openStudent = (id: string) => p.set({ tab: 'students', student: id, test: null }, { push: true });
  const openTest = (id: string) => p.set({ tab: 'tests', test: id, student: null }, { push: true });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
        <span className="font-serif text-lg font-semibold text-navy-900">Lớp {r.class.name}</span>
        <span>· khối {r.class.gradeLevel}</span>
        {r.class.termName && <span>· {r.class.termName}</span>}
        <span>· sĩ số {r.studentCount}</span>
        <span>· {r.summary.assessmentCount} đầu điểm</span>
        <Link href={`/teacher/ai?tool=comments&class=${r.class.id}`} className={buttonClass('secondary', 'sm', 'sm:ml-auto')}>
          <Sparkles aria-hidden className="size-4 text-grape-600" /> Nhờ AI gợi ý lời nhận xét
        </Link>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
          { key: 'tests', label: 'Bài kiểm tra', icon: ClipboardList, count: r.assessments.length },
          { key: 'attendance', label: 'Chuyên cần', icon: CalendarCheck, count: r.summary.attendanceSessions },
          { key: 'students', label: 'Từng học sinh', icon: Users, count: r.studentCount },
        ]}
      />
      {tab === 'overview' && <OverviewTab r={r} onStudent={openStudent} onTest={openTest} />}
      {tab === 'tests' && (p.get('test') ? <AssessmentDetail classId={classId} assignmentId={p.get('test')!} onBack={() => p.set({ test: null })} onStudent={openStudent} /> : <TestsTab r={r} onTest={openTest} onStudent={openStudent} />)}
      {tab === 'attendance' && <AttendanceTab r={r} onStudent={openStudent} />}
      {tab === 'students' && (p.get('student') ? <StudentProfile classId={classId} studentId={p.get('student')!} onBack={() => p.set({ student: null })} onTest={openTest} /> : <StudentsTab r={r} onStudent={openStudent} />)}
    </div>
  );
}

// ───────────────────────── Tổng quan lớp ─────────────────────────

function OverviewTab({ r, onStudent, onTest }: { r: ClassReport; onStudent: (id: string) => void; onTest: (id: string) => void }) {
  const s = r.summary;
  const graded = r.students.filter((x) => x.average !== null);
  const top = [...graded].sort((a, b) => b.average! - a.average!).slice(0, 5);
  const withTrend = r.students.filter((x) => x.trend !== null && x.scores >= 3);
  const up = [...withTrend].sort((a, b) => b.trend! - a.trend!).filter((x) => x.trend! > 0).slice(0, 5);
  const down = [...withTrend].sort((a, b) => a.trend! - b.trend!).filter((x) => x.trend! < 0).slice(0, 5);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="ĐTB lớp" value={fmt(s.classAverage)} note={s.classTrend !== null ? `xu hướng ${signed(s.classTrend)} điểm/bài` : 'thang 10, theo TT22'} tone="sun" />
        <Stat label="Đạt từ 5" value={fmt(s.stats.passRate, '%', 1)} note={`${graded.filter((x) => x.average! >= 5).length}/${graded.length} học sinh`} tone="leaf" />
        <Stat label="Mức Tốt (≥ 8)" value={fmt(s.stats.goodRate, '%', 1)} note={`${s.levels.TOT} học sinh`} tone="sky" />
        <Stat label="Chuyên cần" value={fmt(s.attendanceRate, '%', 1)} note={`${s.attendanceSessions} buổi · ${s.absences} lượt vắng`} tone="navy" />
        <Stat label="Nộp bài" value={fmt(s.submissionRate, '%', 1)} note={`${s.missingTotal} bài thiếu · ${s.lateTotal} nộp muộn`} tone="grape" />
        <Stat label="Cần quan tâm" value={s.atRisk} note="học sinh có dấu hiệu" tone="coral" />
      </div>

      <Insights items={r.insights} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Phổ điểm trung bình" aside="số học sinh theo khoảng điểm">
          <Histogram10 bins={s.histogram10} />
        </Panel>
        <Panel title="Mức kết quả học tập (TT22)">
          <LevelBars levels={s.levels} />
          <div className="mt-4">
            <DescribeGrid d={s.stats} />
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Diễn biến điểm qua các bài" aside="thang 10">
          <TimelineChart data={r.timeline} onPick={onTest} />
        </Panel>
        <div className="space-y-5">
          <Panel title="Theo loại đánh giá">
            {r.kindAverages.length ? (
              <div className="space-y-2.5">
                {r.kindAverages.map((k) => (
                  <div key={k.kind} className="grid grid-cols-[128px_1fr] items-center gap-2 text-[13px]">
                    <span className="truncate">
                      {KIND_LABEL[k.kind]} <span className="text-[11.5px] text-subtle">({k.count})</span>
                    </span>
                    <HBar value={k.average} max={10} color={k.kind === 'CK' ? '#7552b3' : k.kind === 'GK' ? SUN : SKY} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty>Chưa có bài nào.</Empty>
            )}
          </Panel>
          <Panel title="Theo giới tính">
            {r.genderGroups.length ? (
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[12px] text-subtle">
                    <th className="py-1 font-medium">Nhóm</th>
                    <th className="py-1 text-right font-medium">Số em</th>
                    <th className="py-1 text-right font-medium">ĐTB</th>
                    <th className="py-1 text-right font-medium">Chuyên cần</th>
                  </tr>
                </thead>
                <tbody>
                  {r.genderGroups.map((g) => (
                    <tr key={g.gender} className="border-t border-ivory-200">
                      <td className="py-1.5">{g.label}</td>
                      <td className="tabular py-1.5 text-right">{g.count}</td>
                      <td className="tabular py-1.5 text-right font-semibold">{fmt(g.average)}</td>
                      <td className="tabular py-1.5 text-right">{fmt(g.attendanceRate, '%', 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>Chưa khai báo giới tính học sinh (nhập ở hồ sơ học sinh).</Empty>
            )}
          </Panel>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <MiniList title="Điểm cao nhất" rows={top} render={(x) => <span className="tabular font-semibold text-leaf-600">{fmt(x.average)}</span>} onStudent={onStudent} empty="Chưa có điểm trung bình." />
        <MiniList title="Tiến bộ nhất" rows={up} render={(x) => <Trend v={x.trend} />} onStudent={onStudent} empty="Cần ít nhất 3 bài có điểm để tính xu hướng." />
        <MiniList title="Đang sa sút" rows={down} render={(x) => <Trend v={x.trend} />} onStudent={onStudent} empty="Không có em nào giảm điểm." />
      </div>

      <Panel title="Học sinh cần quan tâm" aside={s.atRisk ? `${s.atRisk} em` : undefined}>
        {s.atRisk ? <StudentTable rows={r.students.filter((x) => x.flags.length)} onStudent={onStudent} compact /> : <p className="text-sm text-muted">Chưa phát hiện học sinh nào có dấu hiệu đáng lo. 🎉</p>}
      </Panel>
    </div>
  );
}

function MiniList({ title, rows, render, onStudent, empty }: { title: string; rows: StudentInsight[]; render: (s: StudentInsight) => ReactNode; onStudent: (id: string) => void; empty: string }) {
  return (
    <Panel title={title}>
      {rows.length ? (
        <ol className="space-y-1">
          {rows.map((x, i) => (
            <li key={x.studentId}>
              <button type="button" onClick={() => onStudent(x.studentId)} className="flex w-full items-center gap-2 rounded-xs px-1.5 py-1 text-left text-[13.5px] hover:bg-ivory-100">
                <span className="tabular w-5 text-[12px] text-subtle">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate">{x.fullName}</span>
                {render(x)}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>{empty}</Empty>
      )}
    </Panel>
  );
}

function TimelineChart({ data, onPick }: { data: ClassReport['timeline']; onPick: (id: string) => void }) {
  if (!data.length) return <Empty>Chưa có bài nào có điểm.</Empty>;
  const rows = data.map((t, i) => ({ name: `${i + 1}`, id: t.id, full: `${i + 1}. ${t.title} (${KIND_LABEL[t.kind]})`, avg: t.average, median: t.median, extra: `Cao nhất ${fmt(t.max)} · thấp nhất ${fmt(t.min)} · ${shortDate(t.date)}` }));
  return (
    <div>
      <div className="h-60 w-full" role="img" aria-label={`Điểm trung bình ${rows.length} bài theo thời gian`}>
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 12, left: -20, bottom: 0 }} onClick={(e) => { const id = rows[Number(e?.activeTooltipIndex ?? -1)]?.id; if (id) onPick(id); }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 12 }} />
            <YAxis domain={[0, 10]} ticks={[0, 2, 4, 5, 6, 8, 10]} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} />
            <Tooltip cursor={{ stroke: AXIS, strokeDasharray: '3 3' }} content={<ChartTip unit=" điểm" />} />
            <Line isAnimationActive={false} name="Trung bình" type="monotone" dataKey="avg" stroke={SKY} strokeWidth={2} dot={{ r: 4, fill: SKY, stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6, cursor: 'pointer' }} />
            <Line isAnimationActive={false} name="Trung vị" type="monotone" dataKey="median" stroke={REF} strokeWidth={2} strokeDasharray="5 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4" style={{ background: SKY }} /> Điểm trung bình
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed" style={{ borderColor: REF }} /> Trung vị
        </span>
        <span>Bấm vào một điểm để xem phân tích bài đó.</span>
      </p>
    </div>
  );
}

// ───────────────────────── Bài kiểm tra ─────────────────────────

function TestsTab({ r, onTest, onStudent }: { r: ClassReport; onTest: (id: string) => void; onStudent: (id: string) => void }) {
  if (!r.assessments.length) return <Empty>Lớp chưa có bài kiểm tra/bài tập có điểm. Giao bài ở mục “Bài tập và kiểm tra”.</Empty>;
  return (
    <div className="space-y-5">
      <Panel title="Thống kê từng bài" aside={<span className="text-[12px] text-subtle">bấm tên bài để phân tích từng câu</span>}>
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="w-full min-w-[980px] text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-subtle">
                <th className="py-2 pr-2 font-medium">Bài</th>
                <th className="px-1.5 py-2 font-medium">Loại</th>
                <th className="px-1.5 py-2 text-right font-medium">TB</th>
                <th className="px-1.5 py-2 text-right font-medium">Trung vị</th>
                <th className="px-1.5 py-2 text-right font-medium">ĐLC</th>
                <th className="px-1.5 py-2 text-right font-medium">Cao–thấp</th>
                <th className="px-1.5 py-2 text-right font-medium">% đạt</th>
                <th className="px-1.5 py-2 text-right font-medium">% ≥8</th>
                <th className="px-1.5 py-2 text-right font-medium">Có điểm</th>
                <th className="px-1.5 py-2 text-right font-medium">Vắng</th>
                <th className="px-1.5 py-2 text-right font-medium">Chưa nộp</th>
                <th className="px-1.5 py-2 text-right font-medium">Chờ chấm</th>
                <th className="py-2 pl-1.5 font-medium">Phổ điểm</th>
              </tr>
            </thead>
            <tbody>
              {r.assessments.map((a) => (
                <tr key={a.id} className="border-t border-ivory-200 hover:bg-ivory-50">
                  <td className="max-w-[240px] py-2 pr-2">
                    <button type="button" onClick={() => onTest(a.id)} className="line-clamp-2 break-words text-left font-medium text-navy-800 hover:underline">
                      {a.title}
                    </button>
                    <span className="text-[11px] text-subtle">
                      {a.mode === 'PAPER' ? 'Trên giấy' : a.mode === 'PRACTICE' ? 'Thực hành' : 'Trực tuyến'} · {shortDate(a.date)}
                      {a.avgMinutes !== null && ` · ~${fmt(a.avgMinutes, ' phút', 1)}`}
                    </span>
                  </td>
                  <td className="px-1.5 py-2">{a.kind}</td>
                  <td className={cn('tabular px-1.5 py-2 text-right font-semibold', a.average10 !== null && a.average10 < 5 && 'text-critical')}>{fmt(a.average10)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(a.stats.median)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(a.stats.sd)}</td>
                  <td className="tabular whitespace-nowrap px-1.5 py-2 text-right">{a.stats.n ? `${fmt(a.stats.max)}–${fmt(a.stats.min)}` : '—'}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(a.stats.passRate, '%', 0)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(a.stats.goodRate, '%', 0)}</td>
                  <td className="tabular px-1.5 py-2 text-right">
                    {a.graded}/{r.studentCount}
                  </td>
                  <td className="tabular px-1.5 py-2 text-right">{a.absent || '—'}</td>
                  <td className={cn('tabular px-1.5 py-2 text-right', a.missing > 0 && 'font-semibold text-coral-600')}>{a.missing || '—'}</td>
                  <td className={cn('tabular px-1.5 py-2 text-right', a.pending > 0 && 'font-semibold text-warning')}>{a.pending || '—'}</td>
                  <td className="py-2 pl-1.5">
                    <MiniHistogram bins={a.histogram10} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11.5px] text-subtle">ĐLC = độ lệch chuẩn (càng lớn điểm càng chênh lệch giữa các em). Điểm quy về thang 10.</p>
      </Panel>

      <Panel title="Bảng điểm màu" aside={<LevelLegend />}>
        <ScoreMatrix r={r} onStudent={onStudent} onTest={onTest} />
      </Panel>

      {r.submissions.length > 0 && (
        <Panel title="Tình hình nộp bài trực tuyến" aside="các bài đã hết hạn">
          <SubmissionBars rows={r.submissions} total={r.studentCount} />
        </Panel>
      )}
    </div>
  );
}

function MiniHistogram({ bins }: { bins: number[] }) {
  const max = Math.max(1, ...bins);
  return (
    <span className="flex h-7 items-end gap-[2px]" aria-label={bins.map((b, i) => `${i}–${i + 1}: ${b}`).join(', ')}>
      {bins.map((b, i) => (
        <span key={i} title={`${i}–${i + 1} điểm: ${b} học sinh`} className="w-2 rounded-t-[2px]" style={{ height: `${Math.max(2, (b / max) * 28)}px`, background: i < 5 ? CRITICAL : i < 8 ? SKY : LEAF, opacity: b ? 1 : 0.2 }} />
      ))}
    </span>
  );
}

function ScoreMatrix({ r, onStudent, onTest }: { r: ClassReport; onStudent: (id: string) => void; onTest: (id: string) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <table className="text-[12.5px]">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[160px] bg-white py-1.5 pr-2 text-left text-[11.5px] font-medium text-subtle">Học sinh</th>
            {r.assessments.map((a, i) => (
              <th key={a.id} className="px-0.5 py-1.5 text-center text-[11px] font-medium text-subtle">
                <button type="button" title={a.title} onClick={() => onTest(a.id)} className="w-12 hover:text-ink hover:underline">
                  {i + 1}. {a.kind}
                </button>
              </th>
            ))}
            <th className="px-1.5 py-1.5 text-center text-[11px] font-semibold text-ink">ĐTB</th>
          </tr>
        </thead>
        <tbody>
          {r.students.map((s) => (
            <tr key={s.studentId}>
              <td className="sticky left-0 z-10 max-w-[200px] truncate bg-white py-0.5 pr-2">
                <button type="button" onClick={() => onStudent(s.studentId)} className="truncate hover:underline">
                  <span className="tabular mr-1 text-[11px] text-subtle">{s.studentNumber ?? ''}</span>
                  {s.fullName}
                </button>
              </td>
              {s.marks.map((m, i) => (
                <td key={i} className="p-0.5">
                  <span
                    title={`${r.assessments[i].title}: ${m === null ? STATUS_TEXT[s.markStatus[i]] || 'chưa có điểm' : fmt(m)}`}
                    className={cn('tabular flex h-7 w-12 items-center justify-center rounded-[3px] text-[12px] font-medium', m === null ? (s.markStatus[i] === 'MISSING' ? 'bg-coral-100 text-coral-600' : 'border border-ivory-200 text-subtle') : scoreCellClass(m))}
                  >
                    {m === null ? STATUS_SHORT[s.markStatus[i]] : fmt(m, '', 1)}
                  </span>
                </td>
              ))}
              <td className="p-0.5">
                <span className={cn('tabular flex h-7 w-12 items-center justify-center rounded-[3px] text-[12px] font-bold', scoreCellClass(s.average))}>{fmt(s.average, '', 1)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-subtle">“thiếu” = chưa nộp dù đã hết hạn · “vắng” = vắng buổi kiểm tra · “chấm” = đã nộp, chờ chấm · “·” = chưa đến hạn.</p>
    </div>
  );
}

function SubmissionBars({ rows, total }: { rows: ClassReport['submissions']; total: number }) {
  return (
    <div>
      <ul className="space-y-2">
        {rows.map((s) => (
          <li key={s.assignmentId} className="grid gap-1 text-[13px] sm:grid-cols-[minmax(0,220px)_1fr_auto] sm:items-center sm:gap-3">
            <span className="truncate" title={s.title}>
              {s.title}
            </span>
            <span className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-ivory-200">
              {s.onTime > 0 && <span title={`Đúng hạn: ${s.onTime}`} style={{ width: `${(s.onTime / total) * 100}%`, background: LEAF }} />}
              {s.late > 0 && <span title={`Nộp muộn: ${s.late}`} style={{ width: `${(s.late / total) * 100}%`, background: SUN }} />}
              {s.missing > 0 && <span title={`Chưa nộp: ${s.missing}`} style={{ width: `${(s.missing / total) * 100}%`, background: CRITICAL }} />}
            </span>
            <span className="tabular whitespace-nowrap text-[12px] text-muted">
              {s.onTime} đúng hạn · {s.late} muộn · <span className={s.missing ? 'font-semibold text-critical' : ''}>{s.missing} thiếu</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-x-3 text-[11.5px] text-muted">
        {[
          [LEAF, 'Đúng hạn'],
          [SUN, 'Nộp muộn'],
          [CRITICAL, 'Chưa nộp'],
        ].map(([c, l]) => (
          <span key={l} className="inline-flex items-center gap-1">
            <span className="size-2.5 rounded-sm" style={{ background: c }} /> {l}
          </span>
        ))}
      </p>
    </div>
  );
}

// ───────────────────────── Chuyên cần ─────────────────────────

function AttendanceTab({ r, onStudent }: { r: ClassReport; onStudent: (id: string) => void }) {
  const t = r.attendanceTotals;
  const total = t.present + t.late + t.excused + t.unexcused;
  const absentees = [...r.students].filter((s) => s.absentExcused + s.absentUnexcused + s.lateArrivals > 0).sort((a, b) => b.absentUnexcused * 2 + b.absentExcused - (a.absentUnexcused * 2 + a.absentExcused)).slice(0, 12);
  if (!r.summary.attendanceSessions) return <Empty>Lớp chưa có buổi điểm danh nào. Điểm danh ở mục “Điểm danh” để có số liệu chuyên cần.</Empty>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Tỉ lệ có mặt" value={fmt(r.summary.attendanceRate, '%', 1)} note={`${r.summary.attendanceSessions} buổi điểm danh`} tone="leaf" />
        <Stat label="Có mặt" value={t.present} note={`${fmt(total ? (t.present / total) * 100 : null, '%', 1)} lượt`} tone="sky" />
        <Stat label="Đi muộn" value={t.late} note="lượt" tone="sun" />
        <Stat label="Vắng có phép" value={t.excused} note="lượt" tone="navy" />
        <Stat label="Vắng không phép" value={t.unexcused} note="lượt" tone="coral" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Tỉ lệ có mặt theo buổi" aside={`${r.attendance.length} buổi gần nhất`}>
          <AttendanceChart data={r.attendance} />
        </Panel>
        <Panel title="Theo thứ trong tuần">
          <div className="space-y-2.5">
            {r.attendanceByWeekday.map((w) => (
              <div key={w.day} className="grid grid-cols-[64px_1fr] items-center gap-2 text-[13px]">
                <span>
                  {w.label} <span className="text-[11px] text-subtle">({w.sessions})</span>
                </span>
                <HBar value={w.rate} max={100} color={w.rate !== null && w.rate < 90 ? CRITICAL : LEAF} label={fmt(w.rate, '%', 1)} />
              </div>
            ))}
          </div>
          {r.summary.attendanceScoreCorrelation !== null && (
            <p className="mt-4 rounded-xs bg-ivory-100 px-3 py-2 text-[12.5px] text-muted">
              Tương quan chuyên cần – điểm: <b className="tabular text-ink">{fmt(r.summary.attendanceScoreCorrelation)}</b>{' '}
              {r.summary.attendanceScoreCorrelation >= 0.4 ? '(rõ rệt: vắng nhiều → điểm thấp)' : r.summary.attendanceScoreCorrelation >= 0.2 ? '(yếu)' : '(không đáng kể)'}
            </p>
          )}
        </Panel>
      </div>
      <Panel title="Bảng điểm danh từng em" aside={<AttLegend />}>
        <AttendanceMatrix r={r} onStudent={onStudent} />
      </Panel>
      <Panel title="Vắng / muộn nhiều nhất">
        {absentees.length ? (
          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-subtle">
                  <th className="py-2 pr-2 font-medium">Học sinh</th>
                  <th className="px-2 py-2 text-right font-medium">Chuyên cần</th>
                  <th className="px-2 py-2 text-right font-medium">Có phép</th>
                  <th className="px-2 py-2 text-right font-medium">Không phép</th>
                  <th className="px-2 py-2 text-right font-medium">Đi muộn</th>
                  <th className="py-2 pl-2 text-right font-medium">Vắng liên tiếp</th>
                </tr>
              </thead>
              <tbody>
                {absentees.map((s) => (
                  <tr key={s.studentId} className="border-t border-ivory-200">
                    <td className="py-1.5 pr-2">
                      <button type="button" onClick={() => onStudent(s.studentId)} className="hover:underline">
                        {s.fullName}
                      </button>
                    </td>
                    <td className="tabular px-2 py-1.5 text-right">{fmt(s.attendanceRate, '%', 1)}</td>
                    <td className="tabular px-2 py-1.5 text-right">{s.absentExcused}</td>
                    <td className={cn('tabular px-2 py-1.5 text-right', s.absentUnexcused >= 3 && 'font-semibold text-critical')}>{s.absentUnexcused}</td>
                    <td className="tabular px-2 py-1.5 text-right">{s.lateArrivals}</td>
                    <td className={cn('tabular py-1.5 pl-2 text-right', s.absentStreak >= 3 && 'font-semibold text-critical')}>{s.absentStreak || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Không em nào vắng hoặc đi muộn. 🎉</Empty>
        )}
      </Panel>
    </div>
  );
}

function AttendanceChart({ data }: { data: ClassReport['attendance'] }) {
  const rows = data.filter((d) => d.rate !== null).map((d) => ({ name: shortDate(d.date).slice(0, 5), full: shortDate(d.date), value: d.rate, extra: `${d.present} có mặt · ${d.late} muộn · ${d.absent} vắng` }));
  if (!rows.length) return <Empty>Chưa có buổi điểm danh nào.</Empty>;
  return (
    <div className="h-56 w-full" role="img" aria-label={`Tỉ lệ có mặt ${rows.length} buổi gần nhất`}>
      <ResponsiveContainer>
        <BarChart data={rows} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 11 }} minTickGap={8} />
          <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} unit="%" />
          <Tooltip cursor={{ fill: 'rgba(63,138,79,0.08)' }} content={<ChartTip unit="%" />} />
          <Bar isAnimationActive={false} dataKey="value" fill={LEAF} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function AttendanceMatrix({ r, onStudent }: { r: ClassReport; onStudent: (id: string) => void }) {
  const m = r.attendanceMatrix;
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <table className="text-[12px]">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[160px] bg-white py-1 pr-2 text-left text-[11.5px] font-medium text-subtle">Học sinh</th>
            {m.sessions.map((s) => (
              <th key={s.id} className="px-px py-1 text-center text-[10px] font-normal text-subtle">
                <span className="block w-6 leading-3">
                  {s.date.slice(8, 10)}
                  <br />
                  {s.date.slice(5, 7)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {m.rows.map((row, i) => {
            const s = r.students[i];
            return (
              <tr key={row.studentId}>
                <td className="sticky left-0 z-10 max-w-[200px] truncate bg-white py-px pr-2">
                  <button type="button" onClick={() => onStudent(row.studentId)} className="truncate hover:underline">
                    {s.fullName}
                  </button>
                </td>
                {row.codes.map((c, j) => (
                  <td key={j} className="p-px">
                    <span
                      title={`${shortDate(m.sessions[j].date)}: ${c ? ATT_STYLE[c].label : 'chưa điểm danh'}`}
                      className={cn('flex size-6 items-center justify-center rounded-[3px] text-[10px] font-semibold', c ? ATT_STYLE[c].cls : 'border border-ivory-200 bg-white')}
                    >
                      {c ? ATT_STYLE[c].short : ''}
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ───────────────────────── Từng học sinh ─────────────────────────

function StudentsTab({ r, onStudent }: { r: ClassReport; onStudent: (id: string) => void }) {
  return (
    <Panel title="Danh sách phân tích" aside={<span className="text-[12px] text-subtle">bấm tên để xem hồ sơ học tập chi tiết</span>}>
      {r.students.length ? <StudentTable rows={r.students} onStudent={onStudent} /> : <Empty>Lớp chưa có học sinh.</Empty>}
    </Panel>
  );
}

type SortKey = 'number' | 'rank' | 'trend' | 'relative' | 'attendance' | 'missing' | 'flags';

export function StudentTable({ rows, onStudent, compact }: { rows: StudentInsight[]; onStudent: (id: string) => void; compact?: boolean }) {
  const [sort, setSort] = useState<SortKey>(compact ? 'flags' : 'number');
  const sorted = useMemo(() => {
    const out = [...rows];
    const n = (v: number | null, d: number) => (v === null ? d : v);
    if (sort === 'rank') out.sort((a, b) => n(a.rank, 999) - n(b.rank, 999));
    if (sort === 'trend') out.sort((a, b) => n(a.trend, 99) - n(b.trend, 99));
    if (sort === 'relative') out.sort((a, b) => n(a.relative, 99) - n(b.relative, 99));
    if (sort === 'attendance') out.sort((a, b) => n(a.attendanceRate, 101) - n(b.attendanceRate, 101));
    if (sort === 'missing') out.sort((a, b) => b.missing - a.missing);
    if (sort === 'flags') out.sort((a, b) => b.flags.length - a.flags.length || n(a.average, 11) - n(b.average, 11));
    return out;
  }, [rows, sort]);
  const H = ({ k, children, right }: { k: SortKey; children: ReactNode; right?: boolean }) => (
    <th className={cn('px-1.5 py-2 font-medium', right && 'text-right')} aria-sort={sort === k ? 'ascending' : undefined}>
      <button type="button" onClick={() => setSort(k)} className={cn('hover:text-ink', sort === k && 'text-ink underline underline-offset-4')}>
        {children}
      </button>
    </th>
  );
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <table className="w-full min-w-[940px] text-[13px]">
        <thead>
          <tr className="text-left text-[11.5px] text-subtle">
            <H k="number">Học sinh</H>
            <H k="rank" right>
              Hạng
            </H>
            <th className="px-1.5 py-2 text-right font-medium">ĐTB</th>
            <th className="px-1.5 py-2 font-medium">Mức</th>
            <th className="px-1.5 py-2 text-right font-medium">Cao–thấp</th>
            <H k="trend" right>
              Xu hướng
            </H>
            <H k="relative" right>
              So với lớp
            </H>
            <H k="attendance" right>
              Chuyên cần
            </H>
            <th className="px-1.5 py-2 text-right font-medium">Vắng P/K</th>
            <H k="missing" right>
              Thiếu bài
            </H>
            <H k="flags">Ghi chú</H>
            <th className="w-6" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => (
            <tr key={s.studentId} className={cn('cursor-pointer border-t border-ivory-200 hover:bg-ivory-50', s.flags.length > 0 && 'bg-coral-100/25')} onClick={() => onStudent(s.studentId)}>
              <td className="px-1.5 py-2">
                <span className="tabular mr-1.5 text-[11px] text-subtle">{s.studentNumber ?? ''}</span>
                <span className="font-medium">{s.fullName}</span>
              </td>
              <td className="tabular px-1.5 py-2 text-right">{s.rank ?? '—'}</td>
              <td className={cn('tabular px-1.5 py-2 text-right font-semibold', s.average !== null && s.average < 5 && 'text-critical')}>
                {fmt(s.average)}
                {s.average !== null && !s.averageComplete && <span className="text-[11px] font-normal text-subtle">*</span>}
              </td>
              <td className="px-1.5 py-2">{s.level ? LEVEL_LABEL[s.level] : '—'}</td>
              <td className="tabular whitespace-nowrap px-1.5 py-2 text-right text-muted">{s.best !== null ? `${fmt(s.best)}–${fmt(s.worst)}` : '—'}</td>
              <td className="px-1.5 py-2 text-right">
                <Trend v={s.trend} />
              </td>
              <td className={cn('tabular px-1.5 py-2 text-right', s.relative !== null && (s.relative >= 0 ? 'text-leaf-600' : 'text-critical'))}>{signed(s.relative)}</td>
              <td className="tabular px-1.5 py-2 text-right">{fmt(s.attendanceRate, '%', 1)}</td>
              <td className="tabular px-1.5 py-2 text-right">
                {s.absentExcused}/{s.absentUnexcused}
              </td>
              <td className="tabular px-1.5 py-2 text-right">{s.missing || '—'}</td>
              <td className="px-1.5 py-2">
                <Flags flags={s.flags} />
              </td>
              <td className="py-2 text-subtle">
                <ChevronRight aria-hidden className="size-4" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-subtle">
        * ĐTB tạm khi chưa đủ điểm thường xuyên, giữa kỳ và cuối kỳ. Xu hướng = điểm tăng/giảm trung bình mỗi bài. So với lớp = chênh lệch trung bình so với điểm TB lớp ở từng bài. Bấm tiêu đề cột để sắp xếp.
      </p>
    </div>
  );
}
