'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import { authApi } from './auth-api';
import { homeFor } from './session-store';

const schema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ tên quá ngắn')
      .max(120)
      .regex(/^[\p{L}\p{M}' .-]+$/u, 'Họ tên chỉ gồm chữ cái và khoảng trắng'),
    email: z.string().trim().toLowerCase().min(1, 'Vui lòng nhập email').email('Email không hợp lệ'),
    password: z.string().regex(PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp' });
type Values = z.input<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const info = useQuery({ queryKey: ['registration-info'], queryFn: authApi.registrationInfo });
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: '', email: '', password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ fullName, email, password }) => {
    setFormError(null);
    try {
      const res = await authApi.registerTeacher({ fullName, email, password });
      if (res.pending) setPendingMessage(res.message);
      else router.replace(homeFor(res.user));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setError('email', { message: err.message });
      else setFormError(err instanceof ApiError ? err.message : 'Không đăng ký được. Vui lòng thử lại.');
    }
  });

  if (pendingMessage) {
    return (
      <div>
        <p className="eyebrow">Đã gửi đăng ký</p>
        <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 text-navy-900">Chờ duyệt tài khoản</h1>
        <p className="mt-3 text-muted">{pendingMessage}</p>
        <Link href="/login" className="mt-6 inline-block text-[13px] font-medium text-navy-700 hover:underline">
          ← Về trang đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold leading-9 text-navy-900">Tạo tài khoản giáo viên</h1>
      {info.isPending && <Skeleton className="mt-3 h-5 w-64" />}
      {info.isError && <ErrorState className="mt-4" error={info.error} onRetry={() => info.refetch()} />}
      {info.data && !info.data.enabled && (
        <p className="mt-3 text-muted">Hệ thống đang tắt chức năng tự đăng ký. Thầy/cô liên hệ quản trị để được cấp tài khoản.</p>
      )}
      {info.data?.enabled && (
        <>
          <p className="mt-1 text-muted">
            {info.data.firstAccount
              ? 'Đây là tài khoản đầu tiên của hệ thống — thầy/cô sẽ là quản trị và dùng được ngay.'
              : info.data.requiresApproval
                ? 'Sau khi đăng ký, tài khoản cần được quản trị hệ thống duyệt trước khi đăng nhập.'
                : 'Đăng ký xong là dùng được ngay. Mỗi giáo viên chỉ thấy lớp và học sinh của mình.'}
          </p>
          <form onSubmit={onSubmit} noValidate className="mt-7 flex flex-col gap-4">
            {formError && (
              <div role="alert" className="border-l-2 border-critical bg-critical-soft/70 px-3 py-2 text-[13px] text-critical">
                {formError}
              </div>
            )}
            <Field label="Họ và tên" error={errors.fullName?.message} required>
              {(p) => <Input {...p} {...form.register('fullName')} autoComplete="name" placeholder="Nguyễn Văn Thương" />}
            </Field>
            <Field label="Email" error={errors.email?.message} hint="Dùng để đăng nhập và lấy lại mật khẩu." required>
              {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="email" spellCheck={false} placeholder="ten@truong.edu.vn" />}
            </Field>
            <Field label="Mật khẩu" error={errors.password?.message} hint={PASSWORD_RULE_MESSAGE} required>
              {(p) => <Input {...p} {...form.register('password')} type="password" autoComplete="new-password" />}
            </Field>
            <Field label="Nhập lại mật khẩu" error={errors.confirm?.message} required>
              {(p) => <Input {...p} {...form.register('confirm')} type="password" autoComplete="new-password" />}
            </Field>
            <Button type="submit" loading={isSubmitting} className="mt-2 w-full">
              Tạo tài khoản
            </Button>
          </form>
        </>
      )}
      <p className="mt-5 text-[13px] text-muted">
        Đã có tài khoản?{' '}
        <Link href="/login" className="text-navy-700 underline-offset-4 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
