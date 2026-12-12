import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'positive' | 'warning' | 'critical' | 'navy';

const tones: Record<Tone, string> = {
  neutral: 'bg-ivory-100 text-muted border-ivory-300',
  positive: 'bg-positive-soft text-positive border-positive/25',
  warning: 'bg-warning-soft text-warning border-warning/25',
  critical: 'bg-critical-soft text-critical border-critical/25',
  navy: 'bg-navy-100 text-navy-800 border-navy-300/60',
};

/** Badge luôn có chữ — trạng thái không chỉ truyền đạt bằng màu. */
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-xs border px-1.5 py-px text-[12px] font-medium leading-5', tones[tone], className)}>
      {children}
    </span>
  );
}
