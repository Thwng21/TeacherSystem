import { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * Logo TeacherOS: cuốn sách mở có gáy tạo thành chữ "T", phía trên là đốm sáng tri thức,
 * đặt trên nền bảng xanh bo góc. Vẽ bằng SVG để sắc nét ở mọi kích thước và in được.
 */
export function Logo({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 48 48" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} className={cn('size-9 shrink-0', className)}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f6153" />
          <stop offset="1" stopColor="#12213a" />
        </linearGradient>
        <linearGradient id={`pg-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fcfaf5" />
          <stop offset="1" stopColor="#ece4d3" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="12" fill={`url(#bg-${id})`} />
      {/* khung bảng mảnh */}
      <rect x="4.5" y="4.5" width="39" height="39" rx="9" fill="none" stroke="#fcfaf5" strokeOpacity="0.14" />
      {/* tia sáng */}
      <g stroke="#f2b632" strokeWidth="1.8" strokeLinecap="round">
        <path d="M24 6.5v3.2" />
        <path d="M15.8 9.6l1.9 2.4" />
        <path d="M32.2 9.6l-1.9 2.4" />
      </g>
      <circle cx="24" cy="15.5" r="3.4" fill="#f2b632" />
      {/* hai trang sách */}
      <path d="M8.5 22.5c5.2-1.6 10.4-.9 14.4 2.2V39c-4-2.8-9.2-3.4-14.4-1.9z" fill={`url(#pg-${id})`} />
      <path d="M39.5 22.5c-5.2-1.6-10.4-.9-14.4 2.2V39c4-2.8 9.2-3.4 14.4-1.9z" fill={`url(#pg-${id})`} />
      {/* dòng chữ trên trang */}
      <g stroke="#9fb0cb" strokeWidth="1.1" strokeLinecap="round">
        <path d="M11.5 27.2c2.8-.5 5.6-.2 8 .9" />
        <path d="M11.5 30.7c2.8-.5 5.6-.2 8 .9" />
        <path d="M36.5 27.2c-2.8-.5-5.6-.2-8 .9" />
        <path d="M36.5 30.7c-2.8-.5-5.6-.2-8 .9" />
      </g>
      {/* gáy sách = chữ T */}
      <path d="M19.5 21.3h9" stroke="#f2b632" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M24 21.3V39.5" stroke="#f2b632" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Giữ tên cũ cho các chỗ đang dùng. */
export function Monogram({ className }: { className?: string; inverted?: boolean }) {
  return <Logo className={className} />;
}

export function Wordmark({ inverted = false, compact = false, className }: { inverted?: boolean; compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <Logo title="TeacherOS" />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={cn('text-[18px] tracking-tight', inverted ? 'text-ivory-50' : 'text-navy-900')}>
            <span className="font-serif font-semibold">Teacher</span>
            <span className={cn('font-sans font-bold', inverted ? 'text-sun-500' : 'text-chalk-700')}>OS</span>
          </div>
          <div className={cn('text-[11px] italic leading-[14px]', inverted ? 'text-navy-300' : 'text-subtle')}>Góc dạy học của Thầy Thương</div>
        </div>
      )}
    </div>
  );
}
