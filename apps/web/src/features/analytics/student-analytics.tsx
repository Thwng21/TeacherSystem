'use client';

import Link from 'next/link';
import { ExternalLink, Sparkles } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import { KIND_LABEL, LEVEL_LABEL, useStudentReport, type Kind, type StudentReport } from './api';
import {
  ATT_STYLE,
  AXIS,
  BackButton,
  ChartTip,
  CRITICAL,
  Empty,
  Flags,
  fmt,
  GRID,
  HBar,
  Insights,
  LEAF,
  Panel,
  REF,
  scoreCellClass,
  signed,
  SKY,
  Stat,
  STATUS_TEXT,
  Trend,
} from './analytics-ui';

const ATT_FROM_STATUS: Record<string, keyof typeof ATT_STYLE> = { PRESENT: 'P', LATE: 'L', EXCUSED_ABSENT: 'E', UNEXCUSED_ABSENT: 'U', OTHER: 'O' };

export function StudentProfile({ classId, studentId, onBack, onTest }: { classId: string; studentId: string; onBack: () => void; onTest: (id: string) => void }) {
  const q = useStudentReport(classId, studentId);
  if (q.isPending) return <ListSkeleton rows={8} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const r = q.data;
  const s = r.student;
  const ranked = r.timeline.filter((t) => t.score10 !== null);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <BackButton onClick={onBack}>Danh sách</BackButton>
        <h2 className="font-serif text-lg font-semibold text-navy-900">{s.fullName}</h2>
        <span className="text-[12.5px] text-muted">
          {s.studentCode} · lớp {r.class.name}
          {s.studentNumber ? ` · số ${s.studentNumber}` : ''}
        </span>
        <Flags flags={s.flags} />
        <span className="flex gap-1.5 sm:ml-auto">
          <Link href={`/teacher/students/${s.studentId}`} className={buttonClass('ghost', 'sm')}>
            Hồ sơ <ExternalLink aria-hidden className="size-3.5" />
          </Link>
          <Link href={`/teacher/ai?tool=comments&class=${classId}`} className={buttonClass('secondary', 'sm')}>
            <Sparkles aria-hidden className="size-4 text-grape-600" /> Gợi ý nhận xét
          </Link>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Điểm trung bình" value={fmt(s.average)} note={s.averageComplete ? 'theo TT22' : 'tạm tính (chưa đủ đầu điểm)'} tone="sun" />
        <Stat label="Xếp hạng trong lớp" value={s.rank ?? '—'} note={s.level ? `mức ${LEVEL_LABEL[s.level]}` : 'chưa xếp mức'} tone="sky" />
        <Stat label="So với TB lớp" value={signed(s.relative)} note={`TB lớp ${fmt(r.classAverage)}`} tone="leaf" />
        <Stat label="Xu hướng" value={<Trend v={s.trend} />} note="điểm thay đổi mỗi bài" tone="grape" />
        <Stat label="Chuyên cần" value={fmt(s.attendanceRate, '%', 1)} note={`vắng ${s.absentExcused + s.absentUnexcused} · muộn ${s.lateArrivals}`} tone="navy" />
        <Stat label="Bài chưa nộp" value={s.missing} note={`${s.lateSubmissions} nộp muộn`} tone="coral" />
      </div>

      <Insights items={r.insights} title="Nhận định" />

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Điểm từng bài so với cả lớp" aside="thang 10">
          <CompareChart r={r} onTest={onTest} />
        </Panel>
        <div className="space-y-5">
          <Panel title="Theo loại đánh giá">
            <KindCompare r={r} />
          </Panel>
          <Panel title="Theo dạng câu hỏi" aside="% điểm đạt">
            {r.questionTypes.length ? (
              <div className="space-y-2.5">
                {r.questionTypes.map((q) => (
                  <div key={q.type} className="text-[12.5px]">
                    <p className="mb-0.5 truncate">
                      {q.label} <span className="text-subtle">· {q.questions} câu</span>
                    </p>
                    <div className="grid grid-cols-[42px_1fr] items-center gap-x-2 gap-y-0.5">
                      <span className="text-[11px] text-muted">Em</span>
                      <HBar value={q.me} max={100} color={q.me < q.cls - 10 ? CRITICAL : SKY} label={fmt(q.me, '%', 0)} />
                      <span className="text-[11px] text-muted">Lớp</span>
                      <HBar value={q.cls} max={100} color={REF} label={fmt(q.cls, '%', 0)} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>Cần bài làm trực tuyến đã chấm để phân tích theo dạng câu.</Empty>
            )}
          </Panel>
        </div>
      </div>

      <Panel title="Chi tiết từng bài" aside={`${ranked.length}/${r.timeline.length} bài có điểm`}>
        {r.timeline.length ? (
          <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-subtle">
                  <th className="py-2 pr-2 font-medium">Bài</th>
                  <th className="px-2 py-2 font-medium">Loại</th>
                  <th className="px-2 py-2 font-medium">Ngày</th>
                  <th className="px-2 py-2 text-right font-medium">Điểm</th>
                  <th className="px-2 py-2 text-right font-medium">TB lớp</th>
                  <th className="px-2 py-2 text-right font-medium">Chênh</th>
                  <th className="px-2 py-2 text-right font-medium">Hạng</th>
                  <th className="py-2 pl-2 font-medium">Nhận xét của thầy/cô</th>
                </tr>
              </thead>
              <tbody>
                {r.timeline.map((t) => (
                  <tr key={t.id} className="border-t border-ivory-200">
                    <td className="max-w-[240px] py-1.5 pr-2">
                      <button type="button" onClick={() => onTest(t.id)} className="line-clamp-2 break-words text-left hover:underline">
                        {t.title}
                      </button>
                    </td>
                    <td className="px-2 py-1.5">{KIND_LABEL[t.kind]}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-muted">{shortDate(t.date)}</td>
                    <td className="px-2 py-1.5 text-right">
                      {t.score10 !== null ? (
                        <span className={cn('tabular inline-block min-w-10 rounded-[3px] px-1.5 text-center font-semibold', scoreCellClass(t.score10))}>{fmt(t.score10)}</span>
                      ) : STATUS_TEXT[t.status] ? (
                        <Badge tone={t.status === 'MISSING' ? 'critical' : 'neutral'}>{STATUS_TEXT[t.status]}</Badge>
                      ) : (
                        '—'
                      )}
                      {t.late && <span className="ml-1 text-[11px] text-warning">muộn</span>}
                    </td>
                    <td className="tabular px-2 py-1.5 text-right text-muted">{fmt(t.classAverage)}</td>
                    <td className={cn('tabular px-2 py-1.5 text-right', t.score10 !== null && t.classAverage !== null && (t.score10 >= t.classAverage ? 'text-leaf-600' : 'text-critical'))}>
                      {t.score10 !== null && t.classAverage !== null ? signed(Math.round((t.score10 - t.classAverage) * 100) / 100) : '—'}
                    </td>
                    <td className="tabular px-2 py-1.5 text-right">{t.rank ? `${t.rank}/${t.of}` : '—'}</td>
                    <td className="max-w-[260px] py-1.5 pl-2 text-[12px] text-muted">{t.comment ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Lớp chưa có bài nào có điểm.</Empty>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="Lịch sử điểm danh" aside={`${r.attendance.records.length} buổi`}>
          {r.attendance.records.length ? (
            <ul className="flex flex-wrap gap-1">
              {[...r.attendance.records].reverse().map((a, i) => {
                const st = ATT_STYLE[ATT_FROM_STATUS[a.status] ?? 'O'];
                return (
                  <li key={i} title={`${shortDate(a.date)}: ${st.label}${a.note ? ` — ${a.note}` : ''}`} className={cn('flex h-9 w-11 flex-col items-center justify-center rounded-[3px] text-[10px] leading-3', st.cls)}>
                    <span className="tabular">{a.date.slice(8, 10)}/{a.date.slice(5, 7)}</span>
                    <span className="font-semibold">{st.short || '✓'}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>Chưa có buổi điểm danh nào.</Empty>
          )}
          {r.attendance.records.some((a) => a.note) && (
            <ul className="mt-3 space-y-0.5 text-[12px] text-muted">
              {r.attendance.records
                .filter((a) => a.note)
                .slice(0, 8)
                .map((a, i) => (
                  <li key={i}>
                    {shortDate(a.date)}: {a.note}
                  </li>
                ))}
            </ul>
          )}
        </Panel>
        <div className="space-y-5">
          <Panel title="Vắng theo thứ">
            {r.attendance.weekday.length ? (
              <div className="space-y-2">
                {r.attendance.weekday.map((w) => (
                  <div key={w.label} className="grid grid-cols-[64px_1fr] items-center gap-2 text-[13px]">
                    <span>{w.label}</span>
                    <HBar value={w.total ? (w.absent / w.total) * 100 : null} max={100} color={w.absent ? CRITICAL : LEAF} label={`${w.absent}/${w.total}`} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty>Chưa có dữ liệu.</Empty>
            )}
          </Panel>
          <Panel title="Bài chưa nộp">
            {r.missingWork.length ? (
              <ul className="space-y-1 text-[13px]">
                {r.missingWork.map((m) => (
                  <li key={m.assignmentId} className="flex justify-between gap-2">
                    <Link href={`/teacher/assignments/${m.assignmentId}`} className="min-w-0 truncate hover:underline">
                      {m.title}
                    </Link>
                    <span className="shrink-0 text-[12px] text-critical">hạn {shortDate(m.dueAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Đã nộp đủ các bài đã hết hạn. 👍</Empty>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function CompareChart({ r, onTest }: { r: StudentReport; onTest: (id: string) => void }) {
  const rows = r.timeline
    .filter((t) => t.score10 !== null || t.classAverage !== null)
    .map((t, i) => ({ name: `${i + 1}`, id: t.id, full: `${i + 1}. ${t.title}`, me: t.score10, cls: t.classAverage, extra: t.rank ? `Hạng ${t.rank}/${t.of}` : STATUS_TEXT[t.status] || undefined }));
  if (!rows.length) return <Empty>Chưa có bài nào có điểm.</Empty>;
  return (
    <div>
      <div className="h-60 w-full" role="img" aria-label={`Điểm của em và điểm trung bình lớp qua ${rows.length} bài`}>
        <ResponsiveContainer>
          <LineChart
            data={rows}
            margin={{ top: 8, right: 12, left: -20, bottom: 0 }}
            onClick={(e) => {
              const id = rows[Number(e?.activeTooltipIndex ?? -1)]?.id;
              if (id) onTest(id);
            }}
          >
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 12 }} />
            <YAxis domain={[0, 10]} ticks={[0, 2, 4, 5, 6, 8, 10]} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} />
            <ReferenceLine y={5} stroke={CRITICAL} strokeDasharray="2 4" strokeOpacity={0.5} />
            <Tooltip cursor={{ stroke: AXIS, strokeDasharray: '3 3' }} content={<ChartTip unit=" điểm" />} />
            <Line isAnimationActive={false} name="Lớp" type="monotone" dataKey="cls" stroke={REF} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3, fill: REF, stroke: '#fff', strokeWidth: 1 }} connectNulls />
            <Line isAnimationActive={false} name="Em" type="monotone" dataKey="me" stroke={SKY} strokeWidth={2} dot={{ r: 4, fill: SKY, stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4" style={{ background: SKY }} /> Điểm của em
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed" style={{ borderColor: REF }} /> TB lớp
        </span>
        <span>Đường chấm đỏ: mốc 5 điểm</span>
      </p>
    </div>
  );
}

function KindCompare({ r }: { r: StudentReport }) {
  const kinds = (['TX', 'GK', 'CK', 'OTHER'] as Kind[]).filter((k) => r.student.kindAvg[k] !== null || (r.classKind[k] ?? null) !== null);
  if (!kinds.length) return <Empty>Chưa có điểm.</Empty>;
  return (
    <div className="space-y-2.5">
      {kinds.map((k) => (
        <div key={k} className="text-[12.5px]">
          <p className="mb-0.5">{KIND_LABEL[k]}</p>
          <div className="grid grid-cols-[42px_1fr] items-center gap-x-2 gap-y-0.5">
            <span className="text-[11px] text-muted">Em</span>
            <HBar value={r.student.kindAvg[k]} max={10} color={SKY} />
            <span className="text-[11px] text-muted">Lớp</span>
            <HBar value={r.classKind[k] ?? null} max={10} color={REF} />
          </div>
        </div>
      ))}
    </div>
  );
}
