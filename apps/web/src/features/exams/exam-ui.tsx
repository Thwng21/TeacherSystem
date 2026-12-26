import { ClipboardList, GraduationCap, Languages, Sparkles, type LucideIcon } from 'lucide-react';
import type { ExamCategory, ExamTemplate } from '@teacheros/shared';
import { cn } from '@/lib/cn';

/** Mọi mẫu đề dùng chung một màu; phân biệt bằng nhãn và biểu tượng. */
const NEUTRAL = { soft: 'bg-navy-100', solid: 'bg-navy-700', text: 'text-navy-700', ring: 'border-ivory-200' };
export const TINT: Record<ExamTemplate['tint'], { soft: string; solid: string; text: string; ring: string }> = {
  sun: NEUTRAL,
  sky: NEUTRAL,
  coral: NEUTRAL,
  leaf: NEUTRAL,
  grape: NEUTRAL,
  teal: NEUTRAL,
  rose: NEUTRAL,
  amber: NEUTRAL,
};

/** Màu từng phần trên thanh cấu trúc đề. */
export const SEGMENT = ['bg-navy-800', 'bg-navy-300', 'bg-sky-600', 'bg-navy-600', 'bg-teal-600', 'bg-navy-300', 'bg-navy-800', 'bg-sky-600'];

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
