import type { Metadata } from 'next';
import { openGraphFor } from '@/lib/site';
import { AuthLayout } from '@/features/auth/auth-layout';
import { RegisterForm } from '@/features/auth/register-form';

export const metadata: Metadata = {
  title: 'Đăng ký tài khoản giáo viên',
  description: 'Đăng ký tài khoản giáo viên TeacherOS miễn phí: soạn giáo án Công văn 5512, tạo đề kiểm tra nhiều mã đề, quản lý lớp, điểm danh, sổ điểm Thông tư 22.',
  alternates: { canonical: '/register' },
  openGraph: openGraphFor('/register', 'Đăng ký giáo viên TeacherOS – miễn phí'),
};

export default function RegisterPage() {
  return (
    <AuthLayout>
      <RegisterForm />
    </AuthLayout>
  );
}
