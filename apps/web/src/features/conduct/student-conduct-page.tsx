'use client';

import { SectionRule } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useMyConduct } from './api';
import { BadgeGrid, BadgeIcon, RecordList, signed, WeekBars } from './conduct-parts';

export function StudentConductPage() {
  const q = useMyConduct();
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={6} />;
  const d = q.data;
  const earned = d.badges.filter((b) => b.earned);
  const next = d.badges.filter((b) => !b.earned && b.value > 0).sort((a, b) => b.value / b.goal - a.value / a.goal)[0];
  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <h1 className="font-serif text-[28px] font-semibold leading-9">Khen thưởng của em</h1>
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
          <p>
            <span className="tabular block font-serif text-[52px] font-semibold leading-none text-sun-500">{d.total}</span>
            <span className="text-[14px] text-ivory-50/80">điểm nề nếp</span>
          </p>
          <p className="text-[14.5px] text-ivory-50/85">
            Được cộng {signed(d.plus)} trong {d.plusCount} lần
            {d.minus > 0 && (
              <>
                <br />
                Bị trừ {d.minus} điểm trong {d.minusCount} lần
              </>
            )}
          </p>
          {earned.length > 0 && (
            <p className="flex flex-wrap gap-2">
              {earned.map((b) => (
                <BadgeIcon key={b.key} badge={b.key} className="size-10" />
              ))}
            </p>
          )}
        </div>
        {next && (
          <p className="mt-4 text-[14px] text-ivory-50/85">
            Em còn thiếu {next.goal - next.value} để đạt huy hiệu <b className="text-sun-500">{next.name}</b>.
          </p>
        )}
      </section>
      <section className="mt-8">
        <SectionRule title="Huy hiệu" aside={`${earned.length}/${d.badges.length} đã đạt`} />
        <BadgeGrid badges={d.badges} />
      </section>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section>
          <SectionRule title="Theo tuần" />
          <WeekBars weeks={d.weeks} />
        </section>
        <section>
          <SectionRule title="Các lần ghi điểm" />
          <RecordList records={d.records} showClass />
        </section>
      </div>
    </div>
  );
}
