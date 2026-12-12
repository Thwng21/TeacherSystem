import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { ResetPasswordForm } from '@/features/auth/password-forms';

export const metadata: Metadata = { title: 'Đặt lại mật khẩu' };

export default function ResetPasswordPage() {
  return (
    <AuthLayout>
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthLayout>
  );
}
