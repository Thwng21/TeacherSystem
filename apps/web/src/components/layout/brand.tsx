/* eslint-disable @next/next/no-img-element -- logo tĩnh trong /public, cần hiện ngay cả trên màn hình chờ */
import { cn } from '@/lib/cn';

export const LOGO_SRC = '/brand/logo-256.png';
export const LOGO_LARGE_SRC = '/brand/logo-512.png';

/**
 * Logo Thầy Thương: đặt trên ô trắng bo góc để nổi rõ cả trên nền tối (sidebar, bảng phấn)
 * lẫn nền sáng.
 */
export function Logo({ className, title, plain = false }: { className?: string; title?: string; plain?: boolean }) {
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center overflow-hidden', !plain && 'rounded-[11px] bg-white p-[3px] shadow-sm ring-1 ring-black/5', className)}>
      <img src={LOGO_SRC} alt={title ?? ''} aria-hidden={title ? undefined : true} width={256} height={256} draggable={false} className="size-full object-contain" />
    </span>
  );
}

/** Giữ tên cũ cho các chỗ đang dùng. */
export function Monogram({ className }: { className?: string; inverted?: boolean }) {
  return <Logo className={className} />;
}

export function Wordmark({ inverted = false, compact = false, className }: { inverted?: boolean; compact?: boolean; className?: string }) {
  return (
    <div className={cn('group/brand flex min-w-0 items-center gap-2.5', className)}>
      <Logo title="Thầy Thương" className="transition-transform duration-300 group-hover/brand:-rotate-3 group-hover/brand:scale-105" />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className={cn('text-[18px] tracking-tight', inverted ? 'text-ivory-50' : 'text-brand-900')}>
            <span className="font-serif font-semibold">Teacher</span>
            <span className={cn('font-sans font-bold', inverted ? 'text-cyan-500' : 'text-cyan-500')}>OS</span>
          </div>
          <div className={cn('text-[11px] italic leading-[14px]', inverted ? 'text-navy-300' : 'text-subtle')}>Góc dạy học của Thầy Thương</div>
        </div>
      )}
    </div>
  );
}

/**
 * Logo động: logo bật lên, bay nhẹ, có vệt sáng quét qua nét chữ, quầng sáng và
 * vòng quỹ đạo màu thương hiệu; bên dưới là thanh tải. Dùng cho màn hình chờ.
 */
export function LogoLoader({ label = 'Đang tải', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex flex-col items-center', className)}>
      <div className="relative grid size-44 place-items-center sm:size-52">
        {/* quầng sáng */}
        <div aria-hidden className="animate-logo-glow absolute inset-3 rounded-full bg-[radial-gradient(circle,rgb(15_179_211/0.35),rgb(26_55_168/0.12)_55%,transparent_72%)]" />
        {/* vòng quỹ đạo với hai "chấm mạch điện" như trong logo */}
        <div aria-hidden className="animate-logo-orbit absolute inset-0 rounded-full border border-dashed border-brand-700/20">
          <span className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-cyan-500 shadow-[0_0_12px_2px_rgb(15_179_211/0.6)]" />
          <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-sun-500 shadow-[0_0_10px_2px_rgb(242_182_50/0.6)]" />
        </div>
        <div className="animate-logo-in relative size-32 sm:size-36">
          <div className="animate-logo-float relative size-full">
            <img src={LOGO_SRC} alt="Thầy Thương" width={256} height={256} draggable={false} fetchPriority="high" className="size-full object-contain drop-shadow-[0_8px_18px_rgb(26_55_168/0.25)]" />
            <div aria-hidden className="logo-shine absolute inset-0" />
          </div>
        </div>
      </div>
      <div aria-hidden className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-brand-100">
        <div className="animate-load-bar h-full w-2/5 rounded-full bg-gradient-to-r from-brand-700 via-cyan-500 to-sun-500" />
      </div>
      <p className="mt-3 text-[13px] font-medium tracking-wide text-brand-900/70">
        {label}
        <span aria-hidden className="animate-dot">.</span>
        <span aria-hidden className="animate-dot [animation-delay:200ms]">.</span>
        <span aria-hidden className="animate-dot [animation-delay:400ms]">.</span>
      </p>
    </div>
  );
}
