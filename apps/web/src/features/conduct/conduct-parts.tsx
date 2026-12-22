'use client';

import { CalendarHeart, Handshake, Megaphone, Palette, Sprout, Star, Trophy, type LucideIcon } from 'lucide-react';
import { BADGES, type BadgeProgress, type BadgeTint } from '@teacheros/shared';
import { EmptyState } from '@/components/ui/states';
import { addDays, dayMonth, dmy } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import type { ConductBook } from './api';

const ICON: Record<string, LucideIcon> = { START: Sprout, STAR: Star, GOLD: Trophy, SPEAKER: Megaphone, HELPER: Handshake, MAKER: Palette, STEADY: CalendarHeart };
const TINT: Record<BadgeTint, { on: string; bar: string }> = {
  sun: { on: 'bg-sun-500 text-navy-950', bar: 'bg-sun-500' },
  sky: { on: 'bg-sky-600 text-white', bar: 'bg-sky-600' },
  coral: { on: 'bg-coral-600 text-white', bar: 'bg-coral-600' },
  leaf: { on: 'bg-leaf-600 text-white', bar: 'bg-leaf-600' },
  grape: { on: 'bg-grape-600 text-white', bar: 'bg-grape-600' },
  teal: { on: 'bg-teal-600 text-white', bar: 'bg-teal-600' },
  rose: { on: 'bg-rose-600 text-white', bar: 'bg-rose-600' },
};

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
export const pointTone = (n: number) => (n > 0 ? 'text-leaf-600' : n < 0 ? 'text-coral-600' : 'text-subtle');

export function BadgeIcon({ badge, className }: { badge: string; className?: string }) {
  const b = BADGES.find((x) => x.key === badge);
  if (!b) return null;
  const Icon = ICON[b.key] ?? Star;
  return (
    <span title={b.name} className={cn('grid size-5 shrink-0 place-items-center rounded-full', TINT[b.tint].on, className)}>
      <Icon aria-hidden className="size-[60%]" />
      <span className="sr-only">{b.name}</span>
    </span>
  );
}

export function BadgeGrid({ badges }: { badges: BadgeProgress[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {badges.map((b) => {
        const Icon = ICON[b.key] ?? Star;
        return (
          <li key={b.key} className={cn('flex gap-3 rounded-sm border p-3', b.earned ? 'border-ivory-300 bg-white' : 'border-dashed border-ivory-300')}>
            <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', b.earned ? TINT[b.tint].on : 'bg-ivory-200 text-subtle')}>
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-navy-900">{b.name}</p>
              <p className="text-[12.5px] leading-[18px] text-muted">{b.how}</p>
              {b.earned ? (
                <p className="mt-1 text-[12.5px] font-semibold text-leaf-600">Đã đạt</p>
              ) : (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ivory-200">
                    <div className={cn('h-full', TINT[b.tint].bar)} style={{ width: `${(b.value / b.goal) * 100}%` }} />
                  </div>
                  <span className="tabular text-[12px] text-muted">
                    {b.value}/{b.goal}
                  </span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Điểm cộng (trên) và điểm trừ (dưới) của 8 tuần gần nhất. */
export function WeekBars({ weeks }: { weeks: ConductBook['weeks'] }) {
  const max = Math.max(1, ...weeks.map((w) => Math.max(w.plus, w.minus)));
  const H = 64;
  const low = Math.max(0, ...weeks.map((w) => w.minus)) / max;
  return (
    <figure className="rounded-sm border border-ivory-300 bg-white p-4">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold text-navy-900">8 tuần gần đây</span>
        <span className="flex gap-3 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-xs bg-leaf-600" /> Cộng
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-xs bg-coral-600" /> Trừ
          </span>
        </span>
      </figcaption>
      <ol className="grid grid-cols-8 gap-1.5">
        {weeks.map((w) => (
          <li key={w.week} className="min-w-0 text-center" title={`${dmy(w.week)} – ${dmy(addDays(w.week, 6))}: cộng ${w.plus}, trừ ${w.minus}`}>
            <div className="flex flex-col justify-end" style={{ height: H + 18 }}>
              <span className="tabular h-[18px] text-[12px] font-semibold text-leaf-600">{w.plus || ''}</span>
              <div className="mx-auto w-full max-w-7 rounded-t-xs bg-leaf-600" style={{ height: (w.plus / max) * H }} />
            </div>
            <div className="border-t border-navy-300" />
            <div style={{ height: H * low + 18 }}>
              <div className="mx-auto w-full max-w-7 rounded-b-xs bg-coral-600" style={{ height: (w.minus / max) * H }} />
              <span className="tabular text-[12px] font-semibold text-coral-600">{w.minus || ''}</span>
            </div>
            <span className="tabular block text-[11px] text-subtle">{dayMonth(w.week)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function RecordList({ records, showClass }: { records: Omit<ConductBook['records'][number], 'id'>[]; showClass?: boolean }) {
  if (!records.length) return <EmptyState title="Chưa có lần ghi điểm nào" />;
  return (
    <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
      {records.map((r, i) => (
        <li key={i} className="flex items-start gap-3 px-4 py-2.5">
          <span className={cn('tabular w-9 shrink-0 font-serif text-[18px] font-semibold leading-6', pointTone(r.points))}>{signed(r.points)}</span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[14px] text-ink">{r.reason}</span>
            {r.note && <span className="block break-words text-[13px] text-muted">{r.note}</span>}
          </span>
          <span className="tabular shrink-0 text-right text-[12.5px] text-subtle">
            {dmy(r.date)}
            {showClass && <span className="block">{r.className}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
