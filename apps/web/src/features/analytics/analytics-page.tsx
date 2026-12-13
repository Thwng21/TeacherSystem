'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useAnalyticsOverview, type Overview } from './api';
import { AXIS, ChartTip, CRITICAL, DescribeGrid, Empty, Flags, fmt, GRID, Histogram10, Insights, LEAF, LevelBars, LevelLegend, LevelStrip, Panel, SKY, Stat, Trend } from './analytics-ui';
import { ClassView } from './class-analytics';
import { useParams } from './use-params';

export function AnalyticsPage() {
  const classes = useClasses();
  const p = useParams();
  const list = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent);
  const classId = p.get('class');
  const pick = (id: string) => p.set({ class: id || null, tab: null, test: null, student: null }, { push: true });

  return (
    <div>
      <PageHeader
        eyebrow="Đánh giá"
        title="Phân tích học tập"
        description="Kết quả theo Thông tư 22, phổ điểm, phân tích từng câu hỏi, chuyên cần, nộp bài và hồ sơ từng học sinh — kèm nhận định tự động giúp thầy/cô biết cần làm gì tiếp theo."
        actions={
          <>
            <Select aria-label="Chọn lớp" className="w-52" value={classId ?? ''} onChange={(e) => pick(e.target.value)}>
              <option value="">Tổng quan tất cả lớp</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  Lớp {c.name}
                </option>
              ))}
            </Select>
            {classId && (
              <Button
                variant="secondary"
                onClick={() => downloadFile(`/analytics/classes/${classId}/export`, 'Phan_tich.xlsx').catch((e) => toast.error(e instanceof Error ? e.message : 'Không tải được'))}
              >
                <Download aria-hidden className="size-4" /> Xuất Excel
              </Button>
            )}
          </>
        }
      />
      <div className="mt-6">{classId ? <ClassView classId={classId} /> : <OverviewView onPick={pick} />}</div>
    </div>
  );
}

// ───────────────────────── Tổng quan ─────────────────────────

function OverviewView({ onPick }: { onPick: (id: string) => void }) {
  const q = useAnalyticsOverview(true);
  const p = useParams();
  if (q.isPending) return <ListSkeleton rows={8} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data;
  const t = o.totals;
  if (!o.classes.length)
    return <EmptyState icon={<BarChart3 aria-hidden />} title="Chưa có lớp nào trong năm học hiện tại" description="Tạo lớp, nhập học sinh và giao bài — số liệu phân tích sẽ tự xuất hiện." />;
  const openStudent = (classId: string, studentId: string) => p.set({ class: classId, tab: 'students', student: studentId }, { push: true });
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat label="Lớp đang dạy" value={t.classes} note={`${t.assessments} đầu điểm`} tone="sky" />
        <Stat label="Học sinh" value={t.students} tone="leaf" />
        <Stat label="ĐTB chung" value={fmt(t.average)} note={`trung vị ${fmt(t.stats.median)}`} tone="sun" />
        <Stat label="Đạt từ 5" value={fmt(t.stats.passRate, '%', 1)} note={`${fmt(t.stats.goodRate, '%', 1)} mức Tốt`} tone="leaf" />
        <Stat label="Chuyên cần" value={fmt(t.attendanceRate, '%', 1)} note={`${t.attendanceTotals.excused + t.attendanceTotals.unexcused} lượt vắng`} tone="navy" />
        <Stat label="Cần quan tâm" value={t.atRisk} note="học sinh có dấu hiệu" tone="coral" />
        <Stat label="Bài chờ chấm" value={t.pendingGrading} note={<Link href="/teacher/assignments" className="hover:underline">mở Bài tập</Link>} tone="grape" />
      </div>

      <Insights items={o.insights} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Mức kết quả học tập (tất cả lớp)">
          <LevelBars levels={t.levels} />
          <div className="mt-4">
            <DescribeGrid d={t.stats} />
          </div>
        </Panel>
        <Panel title="Phổ điểm trung bình (tất cả lớp)">
          <Histogram10 bins={t.histogram10} />
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Diễn biến theo tháng" aside="TB điểm các bài trong tháng">
          <MonthChart data={o.months} />
        </Panel>
        <Panel title="ĐTB các lớp" aside="bấm cột để mở lớp">
          <ClassBars rows={o.classes} onPick={onPick} />
        </Panel>
      </div>

      <Panel title="So sánh các lớp" aside={<LevelLegend />}>
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="w-full min-w-[920px] text-[13px]">
            <thead>
              <tr className="text-left text-[11.5px] text-subtle">
                <th className="py-2 pr-2 font-medium">Lớp</th>
                <th className="px-1.5 py-2 text-right font-medium">Sĩ số</th>
                <th className="px-1.5 py-2 text-right font-medium">Đầu điểm</th>
                <th className="px-1.5 py-2 text-right font-medium">ĐTB</th>
                <th className="px-1.5 py-2 text-right font-medium">Trung vị</th>
                <th className="px-1.5 py-2 text-right font-medium">ĐLC</th>
                <th className="px-1.5 py-2 text-right font-medium">% đạt</th>
                <th className="w-[130px] px-1.5 py-2 font-medium">Phân bố mức</th>
                <th className="px-1.5 py-2 text-right font-medium">Xu hướng</th>
                <th className="px-1.5 py-2 text-right font-medium">Chuyên cần</th>
                <th className="px-1.5 py-2 text-right font-medium">Nộp bài</th>
                <th className="py-2 pl-1.5 text-right font-medium">Cần quan tâm</th>
              </tr>
            </thead>
            <tbody>
              {o.classes.map((c) => (
                <tr key={c.id} className="cursor-pointer border-t border-ivory-200 hover:bg-ivory-50" onClick={() => onPick(c.id)}>
                  <td className="py-2 pr-2 font-semibold text-navy-800">{c.name}</td>
                  <td className="tabular px-1.5 py-2 text-right">{c.studentCount}</td>
                  <td className="tabular px-1.5 py-2 text-right">{c.assessmentCount}</td>
                  <td className={cn('tabular px-1.5 py-2 text-right font-semibold', c.classAverage !== null && c.classAverage < 5 && 'text-critical')}>{fmt(c.classAverage)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(c.stats.median)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(c.stats.sd)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(c.stats.passRate, '%', 0)}</td>
                  <td className="px-1.5 py-2">
                    <LevelStrip levels={c.levels} />
                  </td>
                  <td className="px-1.5 py-2 text-right">
                    <Trend v={c.classTrend} />
                  </td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(c.attendanceRate, '%', 1)}</td>
                  <td className="tabular px-1.5 py-2 text-right">{fmt(c.submissionRate, '%', 1)}</td>
                  <td className="tabular py-2 pl-1.5 text-right">{c.atRisk ? <span className="font-semibold text-coral-600">{c.atRisk}</span> : '0'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-5 md:grid-cols-3">
        <RankList title="Điểm cao nhất" rows={o.top} value={(s) => <span className="tabular font-semibold text-leaf-600">{fmt(s.average)}</span>} onOpen={openStudent} empty="Chưa có điểm trung bình." />
        <RankList title="Tiến bộ nhất" rows={o.improved} value={(s) => <Trend v={s.trend} />} onOpen={openStudent} empty="Cần ít nhất 3 bài có điểm để tính xu hướng." />
        <RankList title="Đang sa sút" rows={o.declined} value={(s) => <Trend v={s.trend} />} onOpen={openStudent} empty="Không có em nào giảm điểm." />
      </div>

      <Panel title="Học sinh cần quan tâm" aside={o.atRisk.length ? `${o.atRisk.length} em` : undefined}>
        {o.atRisk.length === 0 ? (
          <p className="text-sm text-muted">Chưa phát hiện học sinh nào có dấu hiệu đáng lo. 🎉</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-subtle">
                  <th className="py-2 pr-2 font-medium">Học sinh</th>
                  <th className="px-2 py-2 font-medium">Lớp</th>
                  <th className="px-2 py-2 text-right font-medium">ĐTB</th>
                  <th className="px-2 py-2 text-right font-medium">Xu hướng</th>
                  <th className="px-2 py-2 text-right font-medium">Chuyên cần</th>
                  <th className="px-2 py-2 text-right font-medium">Thiếu bài</th>
                  <th className="py-2 pl-2 font-medium">Dấu hiệu</th>
                </tr>
              </thead>
              <tbody>
                {o.atRisk.map((s) => (
                  <tr key={`${s.classId}${s.studentId}`} className="cursor-pointer border-t border-ivory-200 bg-coral-100/20 hover:bg-coral-100/40" onClick={() => openStudent(s.classId, s.studentId)}>
                    <td className="py-2 pr-2 font-medium">{s.fullName}</td>
                    <td className="whitespace-nowrap px-2 py-2">{s.className}</td>
                    <td className={cn('tabular px-2 py-2 text-right font-semibold', s.average !== null && s.average < 5 && 'text-critical')}>{fmt(s.average)}</td>
                    <td className="px-2 py-2 text-right">
                      <Trend v={s.trend} />
                    </td>
                    <td className="tabular px-2 py-2 text-right">{fmt(s.attendanceRate, '%', 1)}</td>
                    <td className="tabular px-2 py-2 text-right">{s.missing || '—'}</td>
                    <td className="py-2 pl-2">
                      <Flags flags={s.flags} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

type Ranked = Overview['top'][number];

function RankList({ title, rows, value, onOpen, empty }: { title: string; rows: Ranked[]; value: (s: Ranked) => ReactNode; onOpen: (classId: string, studentId: string) => void; empty: string }) {
  return (
    <Panel title={title}>
      {rows.length ? (
        <ol className="space-y-0.5">
          {rows.map((s, i) => (
            <li key={`${s.classId}${s.studentId}`}>
              <button type="button" onClick={() => onOpen(s.classId, s.studentId)} className="flex w-full items-center gap-2 rounded-xs px-1.5 py-1 text-left text-[13.5px] hover:bg-ivory-100">
                <span className="tabular w-5 text-[12px] text-subtle">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate">
                  {s.fullName} <span className="text-[11.5px] text-subtle">{s.className}</span>
                </span>
                {value(s)}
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

function MonthChart({ data }: { data: Overview['months'] }) {
  if (!data.length) return <Empty>Chưa có bài nào có điểm.</Empty>;
  const rows = data.map((m) => ({ name: `${m.month.slice(5, 7)}/${m.month.slice(2, 4)}`, full: `Tháng ${Number(m.month.slice(5, 7))}/${m.month.slice(0, 4)}`, value: m.average, extra: `${m.tests} bài có điểm` }));
  return (
    <div className="h-56 w-full" role="img" aria-label={`Điểm trung bình theo tháng: ${rows.map((r) => `${r.full} ${r.value}`).join('; ')}`}>
      <ResponsiveContainer>
        <LineChart data={rows} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 12 }} />
          <YAxis domain={[0, 10]} ticks={[0, 2, 4, 5, 6, 8, 10]} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} />
          <Tooltip cursor={{ stroke: AXIS, strokeDasharray: '3 3' }} content={<ChartTip unit=" điểm" />} />
          <Line isAnimationActive={false} type="monotone" dataKey="value" stroke={SKY} strokeWidth={2} dot={{ r: 4, fill: SKY, stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ClassBars({ rows, onPick }: { rows: Overview['classes']; onPick: (id: string) => void }) {
  const data = rows.filter((c) => c.classAverage !== null).map((c) => ({ name: c.name, id: c.id, full: `Lớp ${c.name}`, value: c.classAverage, extra: `${c.studentCount} học sinh · ${c.assessmentCount} đầu điểm` }));
  if (!data.length) return <Empty>Chưa lớp nào có điểm trung bình.</Empty>;
  return (
    <div className="h-56 w-full" role="img" aria-label={`ĐTB các lớp: ${data.map((d) => `${d.name} ${d.value}`).join('; ')}`}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: -20, bottom: 0 }}
          onClick={(e) => {
            const id = data[Number(e?.activeTooltipIndex ?? -1)]?.id;
            if (id) onPick(id);
          }}
        >
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 12 }} interval={0} />
          <YAxis domain={[0, 10]} ticks={[0, 2, 4, 5, 6, 8, 10]} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} />
          <Tooltip cursor={{ fill: 'rgba(47,116,181,0.08)' }} content={<ChartTip unit=" điểm" />} />
          <Bar isAnimationActive={false} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={40} cursor="pointer">
            {data.map((d) => (
              <Cell key={d.id} fill={d.value! < 5 ? CRITICAL : d.value! >= 8 ? LEAF : SKY} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
