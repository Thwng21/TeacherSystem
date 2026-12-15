import { ClipboardList, GraduationCap, Languages, Sparkles, type LucideIcon } from 'lucide-react';
import type { ExamCategory, ExamTemplate } from '@teacheros/shared';
import { cn } from '@/lib/cn';

/** Màu theo token globals.css cho thẻ mẫu đề. */
export const TINT: Record<ExamTemplate['tint'], { soft: string; solid: string; text: string; ring: string }> = {
  sun: { soft: 'bg-sun-100', solid: 'bg-sun-500', text: 'text-amber-600', ring: 'border-sun-500/50' },
  sky: { soft: 'bg-sky-100', solid: 'bg-sky-600', text: 'text-sky-600', ring: 'border-sky-600/40' },
  coral: { soft: 'bg-coral-100', solid: 'bg-coral-600', text: 'text-coral-600', ring: 'border-coral-600/40' },
  leaf: { soft: 'bg-leaf-100', solid: 'bg-leaf-600', text: 'text-leaf-600', ring: 'border-leaf-600/40' },
  grape: { soft: 'bg-grape-100', solid: 'bg-grape-600', text: 'text-grape-600', ring: 'border-grape-600/40' },
  teal: { soft: 'bg-teal-100', solid: 'bg-teal-600', text: 'text-teal-600', ring: 'border-teal-600/40' },
  rose: { soft: 'bg-rose-100', solid: 'bg-rose-600', text: 'text-rose-600', ring: 'border-rose-600/40' },
  amber: { soft: 'bg-amber-100', solid: 'bg-amber-600', text: 'text-amber-600', ring: 'border-amber-600/40' },
};

/** Màu từng phần trên thanh cấu trúc đề. */
export const SEGMENT = ['bg-sky-600', 'bg-coral-600', 'bg-leaf-600', 'bg-grape-600', 'bg-amber-600', 'bg-teal-600', 'bg-rose-600', 'bg-sun-500'];

export const CATEGORY_ICON: Record<ExamCategory, LucideIcon | string> = {
  THPT: GraduationCap,
  DINHKY: ClipboardList,
  EN: Languages,
  ZH: '汉',
  OTHER: Sparkles,
};

export function CategoryIcon({ category, className }: { category: ExamCategory; className?: string }) {
  const I = CATEGORY_ICON[category];
  if (typeof I === 'string')
    return (
      <span aria-hidden className={cn('font-serif text-[18px] font-bold leading-none', className)}>
        {I}
      </span>
    );
  return <I aria-hidden className={cn('size-5', className)} />;
}

/** Thanh tỉ lệ số câu từng phần của đề. */
export function StructureBar({ parts, className }: { parts: { section: string; count: number }[]; className?: string }) {
  const total = parts.reduce((t, p) => t + p.count, 0) || 1;
  return (
    <div className={cn('flex h-2 w-full overflow-hidden rounded-full bg-ivory-200', className)} aria-hidden>
      {parts.map((p, i) => (
        <span key={i} className={cn('h-full', SEGMENT[i % SEGMENT.length], i > 0 && 'border-l border-white')} style={{ width: `${(p.count / total) * 100}%` }} />
      ))}
    </div>
  );
}

export const fmtPts = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
