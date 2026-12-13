import type { Metadata } from 'next';
import { AdminLoginForm } from '@/features/auth/admin-auth-forms';
import { AuthLayout } from '@/features/auth/auth-layout';

export const metadata: Metadata = { title: 'Đăng nhập quản trị', robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <AuthLayout>
      <AdminLoginForm />
    </AuthLayout>
  );
}
