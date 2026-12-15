'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { LogoLoader } from './brand';

/** Thời gian tối thiểu màn hình chờ hiện (tính từ lúc trình duyệt bắt đầu tải trang). */
const MIN_MS = 1300;
const FADE_MS = 450;

/**
 * Màn hình chờ có logo động, hiện mỗi khi tải lại trang (F5) hoặc mở trang lần đầu.
 * Được dựng sẵn trong HTML từ máy chủ nên hiện ngay lập tức; chuyển trang trong ứng dụng
 * không hiện lại. Có lớp dự phòng CSS tự ẩn sau 6 giây nếu JavaScript gặp lỗi.
 */
export function AppSplash() {
  const [phase, setPhase] = useState<'show' | 'leave' | 'gone'>('show');

  useEffect(() => {
    const wait = Math.max(200, MIN_MS - performance.now());
    const t1 = window.setTimeout(() => setPhase('leave'), wait);
    const t2 = window.setTimeout(() => setPhase('gone'), wait + FADE_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (phase === 'gone') return null;
  return (
    <div
      aria-hidden={phase === 'leave'}
      className={cn(
        'splash-failsafe fixed inset-0 z-[100] grid place-items-center bg-[radial-gradient(ellipse_at_center,#ffffff_0%,var(--color-ivory-50)_55%,var(--color-brand-100)_100%)] transition-[opacity,transform] ease-out',
        phase === 'leave' && 'pointer-events-none scale-[1.03] opacity-0',
      )}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-700 via-cyan-500 to-sun-500" />
      <LogoLoader label="Đang mở góc dạy học" />
    </div>
  );
}
