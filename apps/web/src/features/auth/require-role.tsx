'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { RoleCode } from '@teacheros/shared';
import { LogoLoader } from '@/components/layout/brand';
import { homeFor, useSession } from './session-store';

/**
 * Điều hướng phía client theo phiên đăng nhập. Đây chỉ là trải nghiệm người dùng:
 * quyền thật được kiểm tra ở API cho MỌI request.
 */
export function RequireRole({ roles, children }: { roles: RoleCode[]; children: ReactNode }) {
  const { status, user } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !!user && !user.mustChangePassword && roles.some((r) => user.roles.includes(r));

  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (status === 'authenticated' && !allowed) router.replace(homeFor(user));
  }, [status, allowed, user, router, pathname]);

  if (!allowed) return <FullPageLoader />;
  return <>{children}</>;
}

export function FullPageLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_center,#ffffff_0%,var(--color-ivory-50)_55%,var(--color-brand-100)_100%)]">
      <LogoLoader label="Đang mở góc dạy học" />
    </div>
  );
}
