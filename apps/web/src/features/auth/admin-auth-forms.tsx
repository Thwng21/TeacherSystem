'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { authApi } from './auth-api';
import { useSession } from './session-store';

/**
 * Cổng riêng của quản trị hệ thống — không có liên kết nào dẫn tới đây; chỉ mở bằng cách gõ đường dẫn.
 * Đăng nhập: /quan-tri/dang-nhap · Tạo tài khoản quản trị: /quan-tri/dang-ky (cần mã thiết lập trên máy chủ).
 */
const ADMIN_HOME = '/admin';

function useGoAdminWhenSignedIn() {
  const router = useRouter();
  const { status, user } = useSession();
  useEffect(() => {
    if (status === 'authenticated' && user?.roles.includes('SYSTEM_ADMIN')) router.replace(user.mustChangePassword ? '/change-password' : ADMIN_HOME);
  }, [status, user, router]);
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-sun-500">
        <ShieldCheck aria-hidden className="size-3.5" /> Quản trị hệ thống
      </span>
      <h1 className="mt-3 font-serif text-[28px] font-semibold leading-9 text-navy-900">{title}</h1>
      <p className="mt-1 text-muted">{text}</p>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="border-l-2 border-critical bg-critical-soft/70 px-3 py-2 text-[13px] text-critical">
      {message}
    </div>
  );
}

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Vui lòng nhập email').email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export function AdminLoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useGoAdminWhenSignedIn();
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const res = await authApi.loginAdmin(email, password);
      router.replace(res.user.mustChangePassword ? '/change-password' : ADMIN_HOME);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đăng nhập được. Vui lòng thử lại.');
      form.setValue('password', '');
      form.setFocus('password');
    }
  });

  return (
    <div>
      <Heading title="Đăng nhập quản trị" text="Chỉ dành cho tài khoản quản trị hệ thống." />
      <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-4">
        <FormError message={error} />
        <Field label="Email" error={form.formState.errors.email?.message} required>
          {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="username" spellCheck={false} />}
        </Field>
        <Field label="Mật khẩu" error={form.formState.errors.password?.message} required>
          {(p) => <Input {...p} {...form.register('password')} type="password" autoComplete="current-password" />}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting} className="mt-2 w-full">
          Đăng nhập
        </Button>
      </form>
    </div>
  );
}

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Họ tên quá ngắn').max(120),
    email: z.string().trim().min(1, 'Vui lòng nhập email').email('Email không hợp lệ'),
    password: z.string().regex(PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE),
    confirm: z.string(),
    setupKey: z.string().trim().min(1, 'Nhập mã thiết lập'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp' });

export function AdminRegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useGoAdminWhenSignedIn();
  const info = useQuery({ queryKey: ['admin-registration'], queryFn: authApi.adminRegistration, retry: false });
  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirm: '', setupKey: '' },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async ({ fullName, email, password, setupKey }) => {
    setError(null);
    try {
      await authApi.registerAdmin({ fullName, email, password, setupKey });
      router.replace(ADMIN_HOME);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tạo được tài khoản. Vui lòng thử lại.');
    }
  });

  return (
    <div>
      <Heading title="Tạo tài khoản quản trị" text="Cần mã thiết lập ADMIN_SETUP_KEY trong tệp apps/api/.env trên máy chủ." />
      {info.data && !info.data.enabled && (
        <p role="status" className="mt-5 border-l-2 border-amber-500 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          Chức năng đang tắt. Đặt ADMIN_SETUP_KEY (ít nhất 8 ký tự) trong apps/api/.env rồi khởi động lại máy chủ.
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-4">
        <FormError message={error} />
        <Field label="Họ và tên" error={errors.fullName?.message} required>
          {(p) => <Input {...p} {...form.register('fullName')} autoComplete="name" />}
        </Field>
        <Field label="Email" error={errors.email?.message} hint="Nếu email đã có tài khoản giáo viên: nhập đúng mật khẩu của tài khoản đó để cấp thêm quyền quản trị." required>
          {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="username" spellCheck={false} />}
        </Field>
        <Field label="Mật khẩu" error={errors.password?.message} hint={PASSWORD_RULE_MESSAGE} required>
          {(p) => <Input {...p} {...form.register('password')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Nhập lại mật khẩu" error={errors.confirm?.message} required>
          {(p) => <Input {...p} {...form.register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Mã thiết lập" error={errors.setupKey?.message} required>
          {(p) => (
            <div className="relative">
              <KeyRound aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input {...p} {...form.register('setupKey')} type="password" autoComplete="off" className="pl-9" />
            </div>
          )}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting} disabled={info.data?.enabled === false} className="mt-2 w-full">
          Tạo tài khoản quản trị
        </Button>
      </form>
    </div>
  );
}
