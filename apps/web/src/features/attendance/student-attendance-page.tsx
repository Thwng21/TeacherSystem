'use client';

import { useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { dmy, dowLong } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import { STATUS_INFO, STATUS_ORDER, useCheckin, useStudentAttendance } from './api';

export function StudentAttendancePage() {
  const q = useStudentAttendance();
  const checkin = useCheckin();
  const [code, setCode] = useState('');
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.replace(/\D/g, '');
    if (c.length !== 6) {
      toast.error('Mã điểm danh gồm 6 chữ số');
      return;
    }
    try {
      const r = await checkin.mutateAsync(c);
      setDone(r.already ? `Em đã điểm danh lớp ${r.className} rồi.` : `Điểm danh thành công — lớp ${r.className}!`);
      setCode('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không điểm danh được');
    }
  };

  const d = q.data;
  return (
    <div>
      <PageHeader eyebrow="Lớp học" title="Điểm danh" description="Nhập mã 6 số thầy/cô chiếu trên bảng để điểm danh cho buổi học hôm nay." />

      <section className="chalkboard mt-6 rounded-sm px-5 py-6 text-ivory-50 sm:px-8">
        {done ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <CheckCircle2 aria-hidden className="size-14 text-sun-500 animate-pop" />
            <p className="font-serif text-[22px] font-semibold">{done}</p>
            <Button variant="secondary" onClick={() => setDone(null)}>
              Nhập mã khác
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mx-auto flex max-w-md flex-col items-center gap-4">
            <KeyRound aria-hidden className="size-9 text-sun-500" />
            <label htmlFor="code" className="font-serif text-[20px] font-semibold">
              Mã điểm danh
            </label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
              placeholder="000 000"
              className="tabular w-full rounded-sm border-2 border-ivory-50/30 bg-ivory-50/10 px-4 py-3 text-center font-mono text-[34px] font-bold tracking-[0.25em] text-ivory-50 placeholder:text-ivory-50/25 focus:border-sun-500 focus:outline-none"
            />
            <button type="submit" disabled={checkin.isPending} className="w-full rounded-sm bg-sun-500 py-3 text-[16px] font-semibold text-navy-900 hover:brightness-105 disabled:opacity-60">
              {checkin.isPending ? 'Đang gửi…' : 'Điểm danh'}
            </button>
          </form>
        )}
      </section>

      <section className="mt-8">
        <SectionRule title="Chuyên cần của em" aside={d?.rate != null ? `${d.rate}% có mặt` : undefined} />
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isPending && <ListSkeleton rows={4} />}
        {d && (
          <div className="mb-4 flex flex-wrap gap-2 text-[12.5px]">
            {STATUS_ORDER.filter((s) => d.counts[s] > 0).map((s) => (
              <span key={s} className={cn('rounded-full px-2.5 py-1 font-medium', STATUS_INFO[s].chip)}>
                {STATUS_INFO[s].label}: <b className="tabular">{d.counts[s]}</b>
              </span>
            ))}
          </div>
        )}
        {d && d.records.length === 0 && <EmptyState icon={<KeyRound aria-hidden />} title="Chưa có buổi điểm danh nào" />}
        {d && d.records.length > 0 && (
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {d.records.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="font-medium">
                    {dowLong(r.date)}, {dmy(r.date)}
                  </div>
                  <div className="text-[12.5px] text-muted">
                    Lớp {r.className}
                    {r.period ? ` · tiết ${r.period}` : ''}
                    {r.note ? ` · ${r.note}` : ''}
                  </div>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[12px] font-medium', STATUS_INFO[r.status].chip)}>{STATUS_INFO[r.status].label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
