'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, Download, KeyRound, Lock, MonitorSmartphone, Save, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton, Skeleton } from '@/components/ui/states';
import { addDays, dmy, dowLong, todayYmd } from '@/features/schedule/week-utils';
import { saveBlob } from '@/lib/api-client';
import { csvRow } from '@/lib/csv';
import { cn } from '@/lib/cn';
import {
  STATUS_INFO,
  STATUS_ORDER,
  useAttendanceDay,
  useAttendanceOverview,
  useAttendanceSummary,
  useCloseCode,
  useOpenCode,
  useSaveAttendance,
  type AttendanceStatus,
} from './api';

// ═════════════════════════ Tổng quan ═════════════════════════

export function AttendanceOverviewPage() {
  const q = useAttendanceOverview();
  const d = q.data;
  return (
    <div>
      <PageHeader
        eyebrow="Lớp học"
        title="Điểm danh"
        description="Điểm danh nhanh bằng một chạm, hoặc chiếu mã 6 số lên bảng để học sinh tự điểm danh trên điện thoại/máy tính. Mọi lần sửa đều được ghi nhật ký."
      />
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={4} />}
      {d && d.classes.length === 0 && (
        <EmptyState className="mt-8" icon={<Users aria-hidden />} title="Thầy chưa có lớp nào trong năm học hiện tại" description="Tạo lớp và thêm học sinh ở mục Lớp học trước khi điểm danh." />
      )}
      {d && d.classes.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {d.classes.map((c) => {
            const done = c.today && c.today.marked >= c.students && c.students > 0;
            return (
              <li key={c.id} className="flex flex-col rounded-sm border border-ivory-300 bg-white p-4 shadow-paper">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="break-words font-serif text-[22px] font-semibold leading-7 text-navy-900">Lớp {c.name}</div>
                    <div className="text-[13px] text-muted">{c.students} học sinh</div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-[12px] font-medium',
                      done ? 'bg-leaf-100 text-leaf-600' : c.today ? 'bg-amber-100 text-amber-600' : 'bg-ivory-100 text-muted',
                    )}
                  >
                    {done ? 'Đã điểm danh' : c.today ? `Đã ghi ${c.today.marked}/${c.students}` : 'Chưa điểm danh'}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[12px]">
                  <div className="rounded-sm bg-ivory-50 py-2">
                    <dt className="text-subtle">Vắng hôm nay</dt>
                    <dd className="tabular font-serif text-[18px] font-semibold text-coral-600">{c.today?.absent ?? '–'}</dd>
                  </div>
                  <div className="rounded-sm bg-ivory-50 py-2">
                    <dt className="text-subtle">Chuyên cần 30 ngày</dt>
                    <dd className="tabular font-serif text-[18px] font-semibold text-navy-900">{c.rate30 === null ? '–' : `${c.rate30}%`}</dd>
                  </div>
                  <div className="rounded-sm bg-ivory-50 py-2">
                    <dt className="text-subtle">Số buổi</dt>
                    <dd className="tabular font-serif text-[18px] font-semibold text-navy-900">{c.sessions30}</dd>
                  </div>
                </dl>
                {c.lessonsToday.length > 0 && (
                  <p className="mt-2 text-[12.5px] text-muted">Hôm nay: tiết {c.lessonsToday.map((l) => l.period).join(', ')}</p>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Link
                    href={`/teacher/attendance/${c.id}?date=${d.today}${c.lessonsToday[0] ? `&entry=${c.lessonsToday[0].id}` : ''}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-[13.5px] font-medium text-ivory-50 hover:bg-navy-800"
                  >
                    <ClipboardCheck aria-hidden className="size-4" /> Điểm danh hôm nay
                  </Link>
                  <Link
                    href={`/teacher/attendance/${c.id}?tab=summary`}
                    className="inline-flex items-center justify-center rounded-sm border border-ivory-300 px-3 py-2 text-[13.5px] hover:bg-ivory-100"
                  >
                    Thống kê
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ═════════════════════════ Điểm danh một lớp ═════════════════════════

export function AttendanceClassPage({ classId }: { classId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get('tab') === 'summary' ? 'summary' : 'take';
  const setTab = (t: 'take' | 'summary') => {
    const sp = new URLSearchParams(params.toString());
    sp.set('tab', t);
    router.replace(`/teacher/attendance/${classId}?${sp.toString()}`);
  };
  return (
    <div>
      <Link href="/teacher/attendance" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-3.5" /> Tất cả lớp
      </Link>
      <div role="tablist" className="mt-3 flex gap-1 border-b border-ivory-300">
        {(
          [
            ['take', 'Điểm danh'],
            ['summary', 'Thống kê chuyên cần'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn('-mb-px border-b-2 px-3 py-2 text-[14px] font-medium', tab === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'take' ? <TakeAttendance classId={classId} /> : <SummaryPanel classId={classId} />}
    </div>
  );
}

function TakeAttendance({ classId }: { classId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const today = todayYmd();
  const date = params.get('date') || today;
  const entry = params.get('entry');
  const [codeOpen, setCodeOpen] = useState(false);
  const q = useAttendanceDay(classId, date, entry, codeOpen);
  const save = useSaveAttendance(classId);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const d = q.data;

  // Đồng bộ dữ liệu máy chủ vào bảng (giữ thay đổi chưa lưu của thầy)
  useEffect(() => {
    if (!d) return;
    setMarks((prev) => {
      const next: Record<string, AttendanceStatus> = {};
      for (const s of d.students) {
        if (dirty && prev[s.id]) next[s.id] = prev[s.id];
        else if (s.status) next[s.id] = s.status;
        else if (s.leave?.prefill && date <= today) next[s.id] = 'EXCUSED_ABSENT';
      }
      return next;
    });
    if (!dirty) setNotes(Object.fromEntries(d.students.flatMap((s) => (s.note ? [[s.id, s.note]] : !s.status && s.leave?.prefill ? [[s.id, s.leave.reason]] : []))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  const go = (nextDate: string, nextEntry?: string | null) => {
    const sp = new URLSearchParams(params.toString());
    sp.set('date', nextDate);
    if (nextEntry) sp.set('entry', nextEntry);
    else sp.delete('entry');
    setDirty(false);
    router.replace(`/teacher/attendance/${classId}?${sp.toString()}`);
  };

  const set = (id: string, st: AttendanceStatus) => {
    setMarks((m) => ({ ...m, [id]: st }));
    setDirty(true);
  };
  const allPresent = () => {
    if (!d) return;
    setMarks((m) => {
      const next = { ...m };
      for (const s of d.students) if (!next[s.id]) next[s.id] = 'PRESENT';
      return next;
    });
    setDirty(true);
  };

  const counts = useMemo(() => {
    const c: Record<AttendanceStatus, number> = { PRESENT: 0, LATE: 0, EXCUSED_ABSENT: 0, UNEXCUSED_ABSENT: 0, OTHER: 0 };
    for (const v of Object.values(marks)) c[v]++;
    return c;
  }, [marks]);
  const unmarked = (d?.students.length ?? 0) - Object.keys(marks).length;
  const finalized = d?.session?.status === 'FINALIZED';
  const future = date > today;

  const submit = async (finalize: boolean) => {
    if (!d) return;
    if (finalize && unmarked > 0) {
      toast.error(`Còn ${unmarked} học sinh chưa điểm danh. Bấm “Còn lại có mặt” hoặc chọn từng em.`);
      return;
    }
    try {
      const r = await save.mutateAsync({
        date,
        timetableEntryId: entry ?? undefined,
        records: Object.entries(marks).map(([studentId, status]) => ({ studentId, status, note: notes[studentId] || undefined })),
        finalize,
      });
      setDirty(false);
      toast.success(finalize ? 'Đã chốt điểm danh' : r.changed ? `Đã lưu ${r.changed} thay đổi` : 'Không có thay đổi');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không lưu được');
    }
  };

  return (
    <div className="mt-5">
      {/* Chọn ngày + tiết */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-sm border border-ivory-300 bg-white">
          <button type="button" onClick={() => go(addDays(date, -1))} className="grid size-9 place-items-center text-muted hover:text-ink" aria-label="Ngày trước">
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && go(e.target.value)}
            className="h-9 border-x border-ivory-300 bg-transparent px-2 text-[13.5px]"
            aria-label="Ngày điểm danh"
          />
          <button type="button" disabled={date >= today} onClick={() => go(addDays(date, 1))} className="grid size-9 place-items-center text-muted hover:text-ink disabled:opacity-30" aria-label="Ngày sau">
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
        <div className="min-w-0">
          <div className="break-words font-serif text-[20px] font-semibold text-navy-900">{d ? `Lớp ${d.class.name}` : <Skeleton className="h-6 w-28" />}</div>
          <div className="text-[12.5px] text-subtle">
            {dowLong(date)}, {dmy(date)}
          </div>
        </div>
        {d && d.lessons.length > 0 && (
          <div className="flex flex-wrap gap-1.5 sm:ml-auto" role="group" aria-label="Điểm danh theo tiết">
            <button
              type="button"
              onClick={() => go(date, null)}
              className={cn('rounded-full border px-3 py-1 text-[12.5px]', !entry ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white')}
            >
              Cả ngày
            </button>
            {d.lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => go(date, l.id)}
                className={cn('rounded-full border px-3 py-1 text-[12.5px]', entry === l.id ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white')}
              >
                Tiết {l.period} · {l.startTime}
              </button>
            ))}
          </div>
        )}
      </div>

      {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}

      {d && (
        <>
          {/* Thanh tác vụ — dính đáy màn hình trên điện thoại */}
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-sm border border-ivory-300 bg-white p-2.5">
            <div className="flex flex-wrap gap-1.5 text-[12.5px]">
              {STATUS_ORDER.filter((s) => s !== 'OTHER' || counts.OTHER).map((s) => (
                <span key={s} className={cn('rounded-full px-2.5 py-1 font-medium', STATUS_INFO[s].chip)}>
                  {STATUS_INFO[s].label}: <b className="tabular">{counts[s]}</b>
                </span>
              ))}
              {unmarked > 0 && <span className="rounded-full bg-ivory-100 px-2.5 py-1 text-muted">Chưa ghi: {unmarked}</span>}
            </div>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {finalized && (
                <span className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-2.5 py-1 text-[12px] text-ivory-50">
                  <Lock aria-hidden className="size-3" /> Đã chốt
                </span>
              )}
              {date === today && !finalized && (
                <Button size="sm" variant="secondary" onClick={() => setCodeOpen(true)}>
                  <KeyRound aria-hidden className="size-4" /> Mã điểm danh
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={allPresent} disabled={unmarked === 0 || future}>
                <CheckCheck aria-hidden className="size-4" /> Còn lại có mặt
              </Button>
            </div>
          </div>

          {d.students.length === 0 ? (
            <EmptyState className="mt-6" icon={<Users aria-hidden />} title="Lớp chưa có học sinh" description="Thêm học sinh ở trang lớp học trước khi điểm danh." />
          ) : (
            <ol className="mt-3 divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
              {d.students.map((s, i) => {
                const st = marks[s.id];
                return (
                  <li key={s.id} className="grid grid-cols-[minmax(0,1fr)] gap-2 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-ivory-100 text-[12.5px] font-semibold text-muted">{s.number ?? i + 1}</span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{s.fullName}</div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-subtle">
                          <span>{s.code}</span>
                          {s.leave && (
                            <span className="font-medium text-sky-600">
                              Có đơn xin nghỉ{s.leave.periods.length ? ` tiết ${s.leave.periods.join(', ')}` : ''}: {s.leave.reason}
                            </span>
                          )}
                          {s.method === 'QR' && (
                            <span className="inline-flex items-center gap-0.5 text-sky-600">
                              <MonitorSmartphone aria-hidden className="size-3" /> tự điểm danh
                              {s.checkedInAt ? ` ${new Date(s.checkedInAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 md:items-end">
                      <div role="radiogroup" aria-label={`Điểm danh ${s.fullName}`} className="grid grid-cols-4 gap-1 md:flex">
                        {(['PRESENT', 'LATE', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT'] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            role="radio"
                            aria-checked={st === k}
                            disabled={future}
                            onClick={() => set(s.id, k)}
                            title={STATUS_INFO[k].label}
                            className={cn(
                              'min-h-9 rounded-sm border px-2 text-[12.5px] font-medium transition-colors md:min-w-[4.5rem]',
                              st === k ? STATUS_INFO[k].solid : 'border-ivory-300 bg-white text-muted hover:border-navy-300 hover:text-ink',
                            )}
                          >
                            {k === 'PRESENT' ? 'Có mặt' : k === 'LATE' ? 'Muộn' : k === 'EXCUSED_ABSENT' ? 'Có phép' : 'Không phép'}
                          </button>
                        ))}
                      </div>
                      {st && st !== 'PRESENT' && (
                        <Input
                          value={notes[s.id] ?? ''}
                          maxLength={255}
                          onChange={(e) => {
                            setNotes((n) => ({ ...n, [s.id]: e.target.value }));
                            setDirty(true);
                          }}
                          placeholder="Ghi chú (lý do, giờ đến…)"
                          className="h-8 text-[12.5px] md:w-72"
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {d.students.length > 0 && !future && (
            <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-ivory-300 bg-ivory-50/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0">
              {dirty && <span className="mr-auto text-[12.5px] text-warning">Có thay đổi chưa lưu</span>}
              <Button variant="secondary" onClick={() => submit(false)} loading={save.isPending && !save.variables?.finalize} disabled={!dirty}>
                <Save aria-hidden className="size-4" /> Lưu
              </Button>
              <Button onClick={() => submit(true)} loading={save.isPending && !!save.variables?.finalize}>
                <Check aria-hidden className="size-4" /> {finalized ? 'Lưu & chốt lại' : 'Lưu & chốt'}
              </Button>
            </div>
          )}
        </>
      )}
      {q.isPending && <ListSkeleton rows={6} />}

      {d && <CodeDialog open={codeOpen} onClose={() => setCodeOpen(false)} classId={classId} date={date} entry={entry} present={d.students.filter((s) => s.method === 'QR').length} total={d.students.length} sessionId={d.session?.id ?? null} />}
    </div>
  );
}

/** Mã điểm danh 6 số cỡ lớn để chiếu lên bảng; tự đổi mã mỗi 30 giây. */
function CodeDialog({
  open,
  onClose,
  classId,
  date,
  entry,
  present,
  total,
  sessionId,
}: {
  open: boolean;
  onClose: () => void;
  classId: string;
  date: string;
  entry: string | null;
  present: number;
  total: number;
  sessionId: string | null;
}) {
  const openCode = useOpenCode(classId);
  const closeCode = useCloseCode();
  const [code, setCode] = useState<{ code: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!open) return;
    let stop = false;
    const rotate = async () => {
      try {
        const r = await openCode.mutateAsync({ date, timetableEntryId: entry ?? undefined });
        if (!stop) setCode({ code: r.code, expiresAt: Date.now() + 30_000 });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Không mở được mã');
        onClose();
      }
    };
    void rotate();
    const t = setInterval(rotate, 30_000);
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => {
      stop = true;
      clearInterval(t);
      clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date, entry]);

  const finish = async () => {
    const id = sessionId ?? openCode.data?.sessionId;
    if (id) await closeCode.mutateAsync(id).catch(() => undefined);
    setCode(null);
    onClose();
  };
  const left = code ? Math.max(0, Math.ceil((code.expiresAt - now) / 1000)) : 0;

  return (
    <Dialog
      open={open}
      onClose={finish}
      size="lg"
      title="Mã điểm danh"
      description="Chiếu màn hình này lên bảng. Học sinh đăng nhập, vào mục Điểm danh và nhập mã. Mã tự đổi mỗi 30 giây để không gửi cho bạn ở nhà được."
      footer={
        <Button onClick={finish}>
          <X aria-hidden className="size-4" /> Kết thúc nhận mã
        </Button>
      }
    >
      <div className="chalkboard grid place-items-center rounded-sm px-4 py-8 text-ivory-50">
        <div className="tabular select-all font-mono text-[56px] font-bold leading-none tracking-[0.2em] text-sun-500 sm:text-[88px]">
          {code ? `${code.code.slice(0, 3)} ${code.code.slice(3)}` : '··· ···'}
        </div>
        <div className="mt-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-ivory-50/15">
          <div className="h-full bg-sun-500 transition-[width] duration-500" style={{ width: `${(left / 30) * 100}%` }} />
        </div>
        <p className="mt-2 text-[13px] text-ivory-50/70">Đổi mã sau {left} giây</p>
      </div>
      <p className="mt-4 text-center text-[15px]">
        Đã tự điểm danh: <b className="tabular text-[20px] text-leaf-600">{present}</b> / {total} học sinh
      </p>
      <p className="mt-1 text-center text-[12.5px] text-muted">Học sinh không có thiết bị: thầy chọn “Có mặt” trực tiếp trên danh sách.</p>
    </Dialog>
  );
}

// ═════════════════════════ Thống kê ═════════════════════════

function SummaryPanel({ classId }: { classId: string }) {
  const today = todayYmd();
  const [from, setFrom] = useState(addDays(today, -60));
  const [to, setTo] = useState(today);
  const q = useAttendanceSummary(classId, from, to);
  const d = q.data;

  const exportCsv = () => {
    if (!d) return;
    const head = ['STT', 'Mã HS', 'Họ và tên', ...d.sessions.map((s) => `${s.date.slice(8, 10)}/${s.date.slice(5, 7)}${s.period ? ` T${s.period}` : ''}`), 'Có mặt', 'Muộn', 'Có phép', 'Không phép', 'Tỉ lệ (%)'];
    const rows = d.students.map((s, i) => [
      s.number ?? i + 1,
      s.code,
      s.fullName,
      ...s.marks.map((m) => (m ? STATUS_INFO[m].short : '')),
      s.counts.PRESENT,
      s.counts.LATE,
      s.counts.EXCUSED_ABSENT,
      s.counts.UNEXCUSED_ABSENT,
      s.rate ?? '',
    ]);
    const csv = [head, ...rows].map((r) => csvRow(r)).join('\r\n');
    saveBlob(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }), `diem-danh-${d.class.name}-${from}-${to}.csv`);
  };

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-[12.5px] text-muted">
          Từ ngày
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="mt-1 block h-9 rounded-sm border border-ivory-300 bg-white px-2 text-[13.5px] text-ink" />
        </label>
        <label className="text-[12.5px] text-muted">
          Đến ngày
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className="mt-1 block h-9 rounded-sm border border-ivory-300 bg-white px-2 text-[13.5px] text-ink" />
        </label>
        <Button variant="secondary" onClick={exportCsv} disabled={!d?.sessions.length} className="sm:ml-auto">
          <Download aria-hidden className="size-4" /> Xuất Excel (CSV)
        </Button>
      </div>
      {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {d && d.sessions.length === 0 && <EmptyState className="mt-6" icon={<ClipboardCheck aria-hidden />} title="Chưa có buổi điểm danh nào trong khoảng này" />}
      {d && d.sessions.length > 0 && (
        <>
          <SectionRule className="mt-6" title={`${d.sessions.length} buổi điểm danh`} aside="C: có mặt · M: muộn · P: có phép · K: không phép" />
          <div className="overflow-x-auto rounded-sm border border-ivory-300 bg-white">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-ivory-100">
                  <th className="sticky left-0 z-[1] min-w-[180px] bg-ivory-100 px-3 py-2 text-left font-semibold">Học sinh</th>
                  {d.sessions.map((s) => (
                    <th key={s.id} className="whitespace-nowrap px-1.5 py-2 text-center text-[11px] font-semibold text-subtle">
                      {s.date.slice(8, 10)}/{s.date.slice(5, 7)}
                      {s.period ? <div className="font-normal">T{s.period}</div> : null}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-center font-semibold">Vắng</th>
                  <th className="px-3 py-2 text-right font-semibold">Chuyên cần</th>
                </tr>
              </thead>
              <tbody>
                {d.students.map((s, i) => {
                  const absent = s.counts.EXCUSED_ABSENT + s.counts.UNEXCUSED_ABSENT;
                  return (
                    <tr key={s.id} className="border-t border-ivory-200">
                      <td className="sticky left-0 z-[1] bg-white px-3 py-1.5">
                        <span className="tabular mr-1.5 text-subtle">{s.number ?? i + 1}.</span>
                        {s.fullName}
                      </td>
                      {s.marks.map((m, k) => (
                        <td key={k} className="px-1 py-1 text-center">
                          {m ? (
                            <span title={STATUS_INFO[m].label} className={cn('inline-grid size-6 place-items-center rounded-[5px] text-[11px] font-bold', STATUS_INFO[m].chip)}>
                              {STATUS_INFO[m].short}
                            </span>
                          ) : (
                            <span className="text-ivory-300">·</span>
                          )}
                        </td>
                      ))}
                      <td className={cn('tabular px-2 text-center', absent ? 'font-semibold text-coral-600' : 'text-subtle')}>{absent}</td>
                      <td
                        className={cn(
                          'tabular px-3 text-right font-semibold',
                          s.rate === null ? 'text-subtle' : s.rate < 80 ? 'text-coral-600' : s.rate < 95 ? 'text-amber-600' : 'text-leaf-600',
                        )}
                      >
                        {s.rate === null ? '–' : `${s.rate}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Tỉ lệ chuyên cần dưới 80% được tô đỏ để thầy kịp trao đổi với phụ huynh.</p>
        </>
      )}
    </div>
  );
}
