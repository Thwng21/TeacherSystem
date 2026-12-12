'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { RoleCode } from '@teacheros/shared';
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
    <div role="status" aria-label="Đang tải" className="grid min-h-dvh place-items-center bg-ivory-50">
      <div className="flex flex-col items-center gap-3">
        <div className="grid size-10 place-items-center border border-navy-900 font-serif text-xl font-semibold text-navy-900 animate-pulse">T</div>
        <span className="eyebrow">TeacherOS</span>
      </div>
    </div>
  );
}
