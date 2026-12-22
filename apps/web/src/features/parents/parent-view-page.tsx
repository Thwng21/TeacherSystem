'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardCheck, Clock, Link2Off, Megaphone, MessageSquareQuote, RotateCw, Star, Trophy } from 'lucide-react';
import { ASSESSMENT_KIND_LABELS } from '@teacheros/shared';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SectionRule } from '@/components/ui/page';
import { Skeleton } from '@/components/ui/states';
import { fmtScore, scoreTone } from '@/features/assignments/shared-ui';
import { BadgeGrid, pointTone, signed, WeekBars } from '@/features/conduct/conduct-parts';
import { dmy, dowLong, dayMonth } from '@/features/schedule/week-utils';
import { api, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, shortDate } from '@/lib/format';
import type { AttendanceStatus, ParentView } from './api';

const ATT: Record<AttendanceStatus, { label: string; tone: Tone; bar: string }> = {
  PRESENT: { label: 'Có mặt', tone: 'positive', bar: 'bg-leaf-600' },
  LATE: { label: 'Đi muộn', tone: 'warning', bar: 'bg-amber-600' },
  EXCUSED_ABSENT: { label: 'Vắng có phép', tone: 'navy', bar: 'bg-sky-600' },
  UNEXCUSED_ABSENT: { label: 'Vắng không phép', tone: 'critical', bar: 'bg-coral-600' },
  OTHER: { label: 'Khác', tone: 'neutral', bar: 'bg-ivory-300' },
};

type State = { kind: 'loading' } | { kind: 'bad'; message: string; retry: boolean } | { kind: 'ok'; data: ParentView };

/** Trang công khai cho phụ huynh: mã nằm sau dấu #, gửi trong thân yêu cầu nên không lọt vào nhật ký máy chủ. */
export function ParentViewPage() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    const token = window.location.hash.slice(1).trim();
    if (!/^[\w-]{43}$/.test(token)) {
      setState({ kind: 'bad', message: 'Đường dẫn bị thiếu hoặc sai. Phụ huynh hãy quét lại mã QR trên phiếu, hoặc sao chép đủ đường dẫn thầy cô đã gửi.', retry: false });
      return;
    }
    setState((s) => (s.kind === 'ok' ? s : { kind: 'loading' }));
    try {
      setState({ kind: 'ok', data: await api<ParentView>('/parent-view', { method: 'POST', body: { token } }) });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setState({ kind: 'bad', message: e instanceof Error ? e.message : 'Không tải được dữ liệu', retry: status !== 404 && status !== 400 });
    }
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, [load]);

  return (
    <div className="min-h-dvh bg-ivory-50">
      <header className="border-b border-ivory-200 bg-navy-950 px-4 py-3 text-ivory-50">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <p className="text-[18px] tracking-tight text-ivory-50">
            <span className="font-serif font-semibold">Teacher</span>
            <span className="font-bold text-cyan-500">OS</span>
          </p>
          <span className="hidden text-[13px] text-ivory-50/75 sm:block">Trang dành cho phụ huynh</span>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
        {state.kind === 'loading' && (
          <div role="status" aria-label="Đang tải">
            <Skeleton className="h-40" />
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
            <p className="mt-4 text-center text-[14px] text-muted">Đang tải thông tin của con. Lần mở đầu tiên có thể mất gần một phút.</p>
          </div>
        )}
        {state.kind === 'bad' && (
          <div role="alert" className="mx-auto max-w-lg py-12 text-center">
            <Link2Off aria-hidden className="mx-auto size-10 text-subtle" />
            <h1 className="mt-4 font-serif text-[24px] font-semibold text-navy-900">Không mở được trang</h1>
            <p className="mt-2 text-muted">{state.message}</p>
            {state.retry && (
              <Button className="mt-5" onClick={() => void load()}>
                <RotateCw aria-hidden className="size-4" /> Thử lại
              </Button>
            )}
          </div>
        )}
        {state.kind === 'ok' && <Report d={state.data} />}
      </main>
    </div>
  );
}

function Tile({ icon, label, value, note, tone }: { icon: ReactNode; label: string; value: ReactNode; note?: string; tone?: string }) {
  return (
    <div className="rounded-sm border border-ivory-300 bg-white p-3.5">
      <p className="flex items-center gap-1.5 text-[13px] text-muted [&>svg]:size-4">
        {icon} {label}
      </p>
      <p className={cn('tabular mt-1 font-serif text-[26px] font-semibold leading-8', tone ?? 'text-navy-900')}>{value}</p>
      {note && <p className="text-[12.5px] text-subtle">{note}</p>}
    </div>
  );
}

const Box = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-ivory-200 overflow-hidden rounded-sm border border-ivory-300 bg-white">{children}</ul>;
const None = ({ children }: { children: ReactNode }) => <p className="rounded-sm border border-dashed border-ivory-300 px-4 py-4 text-[14px] text-muted">{children}</p>;

function Report({ d }: { d: ParentView }) {
  const scored = d.grades.filter((g) => g.score !== null && !g.absent);
  const avg = scored.length ? scored.reduce((t, g) => t + ((g.score as number) / g.totalPoints) * 10, 0) / scored.length : null;
  const total = Object.values(d.attendance.counts).reduce((a, b) => a + b, 0);
  const late = d.work.filter((w) => w.overdue || w.closed).length;
  const days = [...new Set(d.lessons.map((l) => l.date))];
  const [allGrades, setAllGrades] = useState(false);
  const grades = allGrades ? d.grades : d.grades.slice(0, 8);

  return (
    <>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-6 text-ivory-50 sm:px-8">
        {d.school && <p className="break-words text-[13.5px] text-ivory-50/80">{d.school}</p>}
        <h1 className="mt-1 font-serif text-[28px] font-semibold leading-9">{d.student.fullName}</h1>
        <p className="mt-1 text-[14.5px] text-ivory-50/85">
          Lớp {d.classes.map((c) => c.name).join(', ')} · Năm học {d.classes[0]?.year} · Giáo viên: {d.teacher}
        </p>
      </section>

      {d.message && (
        <p className="mt-4 flex gap-2.5 whitespace-pre-wrap rounded-sm border border-ivory-300 bg-sun-100 px-4 py-3 text-[14.5px] text-navy-900">
          <MessageSquareQuote aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <span className="min-w-0 break-words">{d.message}</span>
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={<ClipboardCheck aria-hidden />} label="Đi học" value={d.attendance.rate === null ? '—' : `${fmtScore(d.attendance.rate)}%`} note={total ? `${total} tiết đã điểm danh` : 'Chưa có dữ liệu'} />
        <Tile icon={<Trophy aria-hidden />} label="Điểm trung bình" value={avg === null ? '—' : fmtScore(Math.round(avg * 10) / 10)} note={avg === null ? 'Chưa có điểm' : `Từ ${scored.length} bài, thang 10`} tone={avg === null ? undefined : scoreTone(avg)} />
        <Tile icon={<Clock aria-hidden />} label="Bài chưa làm" value={d.work.length} note={late ? `${late} bài quá hạn` : d.work.length ? 'Còn trong hạn' : 'Đã làm đủ bài'} tone={late ? 'text-coral-600' : undefined} />
        <Tile icon={<Star aria-hidden />} label="Điểm nề nếp" value={signed(d.conduct.total)} note={`Cộng ${d.conduct.plus}, trừ ${d.conduct.minus}`} tone={pointTone(d.conduct.total)} />
      </div>

      {d.work.length > 0 && (
        <section className="mt-8">
          <SectionRule title="Bài con chưa làm" aside={`${d.work.length} bài`} />
          <Box>
            {d.work.map((w, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <AlertCircle aria-hidden className={cn('size-4 shrink-0', w.overdue || w.closed ? 'text-coral-600' : 'text-amber-600')} />
                <span className="min-w-0 flex-1 basis-48 break-words font-medium">{w.title}</span>
                <span className="text-[13px] text-muted">{w.dueAt ? `Hạn ${dateTime(w.dueAt)}` : 'Không có hạn'}</span>
                {w.closed ? <Badge tone="critical">Đã hết hạn</Badge> : w.overdue ? <Badge tone="warning">Quá hạn, vẫn nộp được</Badge> : w.inProgress ? <Badge tone="navy">Đang làm dở</Badge> : <Badge>Chưa làm</Badge>}
              </li>
            ))}
          </Box>
        </section>
      )}

      <section className="mt-8">
        <SectionRule title="Điểm và nhận xét" aside={d.grades.length ? `${d.grades.length} bài` : undefined} />
        {d.grades.length ? (
          <>
            <Box>
              {grades.map((g, i) => (
                <li key={i} className="flex items-start gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium">{g.title}</p>
                    <p className="text-[13px] text-muted">
                      {[g.kind && ASSESSMENT_KIND_LABELS[g.kind], g.returnedAt && `trả bài ${shortDate(g.returnedAt)}`].filter(Boolean).join(' · ')}
                    </p>
                    {g.comment && <p className="mt-1 break-words text-[13.5px] text-navy-800">Nhận xét: {g.comment}</p>}
                  </div>
                  <p className="shrink-0 text-right">
                    {g.absent ? (
                      <Badge tone="critical">Vắng</Badge>
                    ) : (
                      <span className={cn('tabular font-serif text-[22px] font-semibold', scoreTone(g.score, g.totalPoints))}>
                        {fmtScore(g.score)}
                        <span className="text-[13px] text-subtle">/{g.totalPoints}</span>
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </Box>
            {d.grades.length > 8 && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAllGrades((v) => !v)}>
                {allGrades ? 'Thu gọn' : `Xem tất cả ${d.grades.length} bài`}
              </Button>
            )}
          </>
        ) : (
          <None>Thầy cô chưa trả bài nào.</None>
        )}
      </section>

      <section className="mt-8">
        <SectionRule title="Chuyên cần" />
        {total ? (
          <div className="rounded-sm border border-ivory-300 bg-white p-4">
            <div className="flex h-3 overflow-hidden rounded-full bg-ivory-200" role="img" aria-label="Tỉ lệ các trạng thái điểm danh">
              {(Object.keys(ATT) as AttendanceStatus[]).map((k) => (d.attendance.counts[k] ? <div key={k} className={ATT[k].bar} style={{ width: `${(d.attendance.counts[k] / total) * 100}%` }} /> : null))}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13.5px]">
              {(Object.keys(ATT) as AttendanceStatus[])
                .filter((k) => k !== 'OTHER' || d.attendance.counts.OTHER)
                .map((k) => (
                  <li key={k} className="inline-flex items-center gap-1.5">
                    <span aria-hidden className={cn('size-2.5 rounded-xs', ATT[k].bar)} /> {ATT[k].label} <b className="tabular">{d.attendance.counts[k]}</b>
                  </li>
                ))}
            </ul>
            {d.attendance.issues.length > 0 ? (
              <ul className="mt-3 divide-y divide-ivory-200 border-t border-ivory-200">
                {d.attendance.issues.map((r, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[14px]">
                    <span className="tabular w-24">{dmy(r.date)}</span>
                    <Badge tone={ATT[r.status].tone}>{ATT[r.status].label}</Badge>
                    <span className="text-[13px] text-muted">{[r.period && `Tiết ${r.period}`, r.subject, r.note].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-[13.5px] text-leaf-600">
                <CheckCircle2 aria-hidden className="size-4" /> Con đi học đầy đủ và đúng giờ.
              </p>
            )}
          </div>
        ) : (
          <None>Chưa có tiết nào được điểm danh.</None>
        )}
      </section>

      <section className="mt-8">
        <SectionRule title="Nề nếp và huy hiệu" />
        <div className="space-y-4">
          <BadgeGrid badges={d.conduct.badges} />
          <WeekBars weeks={d.conduct.weeks} />
          {d.conduct.records.length > 0 && (
            <Box>
              {d.conduct.records.map((r, i) => (
                <li key={i} className="flex gap-4 px-4 py-2.5 text-[14px]">
                  <span className={cn('tabular w-8 shrink-0 font-serif text-[16px] font-semibold', pointTone(r.points))}>{signed(r.points)}</span>
                  <span className="min-w-0 flex-1 break-words">
                    {r.reason}
                    {r.note && <span className="block text-[13px] text-muted">{r.note}</span>}
                  </span>
                  <span className="tabular shrink-0 text-[13px] text-subtle">{dmy(r.date)}</span>
                </li>
              ))}
            </Box>
          )}
        </div>
      </section>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <section>
          <SectionRule title="Lịch học 7 ngày tới" />
          {days.length ? (
            <Box>
              {days.map((day) => (
                <li key={day} className="px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-navy-900">
                    <CalendarDays aria-hidden className="size-4 text-sky-600" /> {dowLong(day)} {dayMonth(day)}
                  </p>
                  {d.lessons
                    .filter((l) => l.date === day)
                    .map((l) => (
                      <p key={l.id} className={cn('mt-1 text-[14px]', l.status === 'CANCELLED' && 'text-subtle line-through')}>
                        {[l.period && `Tiết ${l.period}`, l.subject, l.room].filter(Boolean).join(' · ')}
                        {l.status === 'CANCELLED' && ' (nghỉ)'}
                      </p>
                    ))}
                </li>
              ))}
            </Box>
          ) : (
            <None>Không có tiết nào trong 7 ngày tới.</None>
          )}
        </section>
        <section>
          <SectionRule title="Thông báo của lớp" />
          {d.news.length ? (
            <Box>
              {d.news.map((n) => (
                <li key={n.id} className="px-4 py-3">
                  <p className="flex gap-1.5 font-medium">
                    <Megaphone aria-hidden className="mt-1 size-4 shrink-0 text-coral-600" /> <span className="min-w-0 break-words">{n.title}</span>
                  </p>
                  {n.body && <p className="mt-1 whitespace-pre-line break-words text-[13.5px] text-muted">{n.body}</p>}
                  <p className="mt-1 text-[12.5px] text-subtle">{dateTime(n.createdAt)}</p>
                </li>
              ))}
            </Box>
          ) : (
            <None>Chưa có thông báo nào trong 60 ngày qua.</None>
          )}
        </section>
      </div>

      <footer className="mt-10 border-t border-ivory-200 pt-4 text-[13px] text-muted">
        <p>Đường dẫn này dùng đến ngày {shortDate(d.expiresAt)} và chỉ dành cho gia đình em {d.student.fullName}. Xin không chia sẻ cho người khác.</p>
        <p className="mt-1">Nếu thông tin chưa đúng, phụ huynh trao đổi trực tiếp với thầy cô.</p>
      </footer>
    </>
  );
}
