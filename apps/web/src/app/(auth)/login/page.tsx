import { Suspense } from 'react';
import type { Metadata } from 'next';
import { openGraphFor } from '@/lib/site';
import { AuthLayout } from '@/features/auth/auth-layout';
import { LoginForm } from '@/features/auth/login-form';

export const metadata: Metadata = {
  title: 'Đăng nhập',
  description: 'Đăng nhập TeacherOS của Thầy Thương dành cho giáo viên và học sinh: lịch dạy, bài tập, kiểm tra online, trò chơi học tập, điểm số.',
  alternates: { canonical: '/login' },
  openGraph: openGraphFor('/login', 'Đăng nhập TeacherOS – Thầy Thương'),
};

export default function LoginPage() {
  return (
    <AuthLayout>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
