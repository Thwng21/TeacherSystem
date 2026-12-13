import type { Metadata } from 'next';
import { AdminRegisterForm } from '@/features/auth/admin-auth-forms';
import { AuthLayout } from '@/features/auth/auth-layout';

export const metadata: Metadata = { title: 'Tạo tài khoản quản trị', robots: { index: false, follow: false } };

export default function AdminRegisterPage() {
  return (
    <AuthLayout>
      <AdminRegisterForm />
    </AuthLayout>
  );
}
