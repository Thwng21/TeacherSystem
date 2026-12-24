import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

/** Tiêu đề trang: eyebrow + tiêu đề serif + mô tả + hành động. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-4 border-b border-ivory-200 pb-6 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="font-serif text-[26px] font-semibold leading-8 text-navy-900">{title}</h1>
        {description && <div className="mt-1.5 max-w-2xl text-muted">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** Tiêu đề section: chữ hoa nhỏ + đường kẻ kéo dài, như đề mục trong sổ. */
export function SectionRule({ title, aside, className, id }: { title: ReactNode; aside?: ReactNode; className?: string; id?: string }) {
  return (
    <div className={cn('mb-3 flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      <h2 id={id} className="eyebrow min-w-0 !text-navy-800 sm:shrink-0">
        {title}
      </h2>
      <span aria-hidden className="hidden h-px min-w-6 flex-1 bg-ivory-300 sm:block" />
      {aside && <div className="ml-auto shrink-0 text-[13px] text-subtle">{aside}</div>}
    </div>
  );
}

/** Bảng kẻ ô đủ hàng và cột, tiêu đề có nền, dòng chẵn lẻ khác màu */
const GRID =
  'border border-navy-300 bg-white [&_th]:!border [&_th]:!border-navy-300 [&_th]:!bg-navy-100 [&_th]:!px-3 [&_th]:!text-navy-900 ' +
  '[&_td]:!border [&_td]:!border-ivory-300 [&_td]:!px-3 [&_td]:!py-2.5 [&_tbody_tr:nth-child(even)]:bg-ivory-50 [&_tbody_tr:hover]:!bg-navy-100/50';

export function Table({ children, className, grid }: { children: ReactNode; className?: string; grid?: boolean }) {
  return (
    <div className={cn('relative -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0', className)}>
      <table className={cn('w-full border-collapse text-left text-sm', grid ? cn('min-w-[880px]', GRID) : 'min-w-[640px]')}>{children}</table>
    </div>
  );
}

export function Th({ children, className, align = 'left' }: { children?: ReactNode; className?: string; align?: 'left' | 'right' | 'center' }) {
  return (
    <th scope="col" className={cn('eyebrow border-b border-ivory-300 px-3 py-2.5 font-semibold first:pl-0 last:pr-0', ALIGN[align], className)}>
      {children}
    </th>
  );
}

export function Td({ children, className, align = 'left' }: { children?: ReactNode; className?: string; align?: 'left' | 'right' | 'center' }) {
  return <td className={cn('border-b border-ivory-200 px-3 py-3 align-middle first:pl-0 last:pr-0', ALIGN[align], className)}>{children}</td>;
}

/** Số liệu dạng "dòng sổ": nhãn trái, con số phải — thay cho dãy card giống nhau. */
export function Figure({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'warning' | 'critical' }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-ivory-200 py-2.5 last:border-0">
      <div>
        <div className="text-[13px] text-muted">{label}</div>
        {note && <div className="text-[12px] text-subtle">{note}</div>}
      </div>
      <div
        className={cn(
          'tabular font-serif text-2xl font-semibold',
          tone === 'warning' ? 'text-warning' : tone === 'critical' ? 'text-critical' : 'text-navy-900',
        )}
      >
        {value}
      </div>
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  total,
  onChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return <p className="mt-3 text-[13px] text-subtle">{total} kết quả</p>;
  return (
    <nav aria-label="Phân trang" className="mt-4 flex items-center justify-between text-[13px] text-muted">
      <span>
        Trang <span className="tabular font-medium text-ink">{page}</span> / {totalPages} · {total} kết quả
      </span>
      <div className="flex gap-1">
        <button className="rounded-xs border border-ivory-300 px-3 py-1 hover:bg-ivory-100 disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Trước
        </button>
        <button className="rounded-xs border border-ivory-300 px-3 py-1 hover:bg-ivory-100 disabled:opacity-40" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Sau
        </button>
      </div>
    </nav>
  );
}
