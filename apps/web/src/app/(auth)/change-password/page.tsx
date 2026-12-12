'use client';

import { FullPageLoader } from '@/features/auth/require-role';
import { AuthLayout } from '@/features/auth/auth-layout';
import { ForcedChangePassword } from '@/features/auth/password-forms';
import { useSession } from '@/features/auth/session-store';

export default function ChangePasswordPage() {
  const status = useSession((s) => s.status);
  if (status === 'loading') return <FullPageLoader />;
  return (
    <AuthLayout>
      <ForcedChangePassword />
    </AuthLayout>
  );
}
