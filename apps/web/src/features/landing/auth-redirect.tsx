'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { homeFor, useSession } from '@/features/auth/session-store';

/** Người đã đăng nhập mở trang chủ → chuyển thẳng vào khu làm việc theo vai trò. Khách ở lại xem giới thiệu. */
export function AuthRedirect() {
  const { status, user } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === 'authenticated') router.replace(homeFor(user));
  }, [status, user, router]);
  return null;
}
