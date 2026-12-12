'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FullPageLoader } from '@/features/auth/require-role';
import { homeFor, useSession } from '@/features/auth/session-store';

/** Điểm vào: chuyển đến khu vực phù hợp với vai trò, hoặc trang đăng nhập. */
export default function Home() {
  const { status, user } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === 'anonymous') router.replace('/login');
    if (status === 'authenticated') router.replace(homeFor(user));
  }, [status, user, router]);
  return <FullPageLoader />;
}
