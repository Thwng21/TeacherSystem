'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BriefcaseBusiness, GraduationCap, Presentation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { authApi } from './auth-api';
import { homeFor, useSession } from './session-store';

type Mode = 'teacher' | 'student' | 'staff';
const MODES: Mode[] = ['teacher', 'student', 'staff'];
const INTRO: Record<Mode, string> = {
  teacher: 'Dùng email và mật khẩu của thầy/cô.',
  student: 'Dùng mã học sinh và mật khẩu thầy/cô đã cấp cho em.',
  staff: 'Dành cho giáo vụ. Dùng email và mật khẩu quản trị đã cấp.',
};

const teacherSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập email').email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});
const studentSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mã học sinh')
    .regex(/^[A-Za-z0-9]{3,32}$/, 'Mã học sinh chỉ gồm chữ và số'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});
type FormValues = z.infer<typeof teacherSchema>;

/** Chỉ chấp nhận đường dẫn nội bộ cho ?next= (chống open redirect). */
function safeNext(next: string | null): string | null {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { status, user } = useSession();
  const [mode, setMode] = useState<Mode>(MODES.find((m) => m === params.get('as')) ?? 'teacher');
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(mode === 'student' ? studentSchema : teacherSchema),
    defaultValues: { identifier: '', password: '' },
  });

  // Đã đăng nhập → đi thẳng vào khu vực của mình
  useEffect(() => {
    if (status === 'authenticated' && user) router.replace(user.mustChangePassword ? '/change-password' : (safeNext(params.get('next')) ?? homeFor(user)));
  }, [status, user, router, params]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setFormError(null);
    form.reset({ identifier: '', password: '' });
  };

  const onSubmit = form.handleSubmit(async ({ identifier, password }) => {
    setFormError(null);
    try {
      const res =
        mode === 'student'
          ? await authApi.loginStudent(identifier.toUpperCase(), password)
          : mode === 'staff'
            ? await authApi.loginStaff(identifier, password)
            : await authApi.loginTeacher(identifier, password);
      router.replace(res.user.mustChangePassword ? '/change-password' : (safeNext(params.get('next')) ?? homeFor(res.user)));
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không đăng nhập được. Vui lòng thử lại.');
      form.setValue('password', '');
      form.setFocus('password');
    }
  });

  const tabs: { id: Mode; label: string; icon: typeof GraduationCap }[] = [
    { id: 'teacher', label: 'Giáo viên', icon: Presentation },
    { id: 'student', label: 'Học sinh', icon: GraduationCap },
    { id: 'staff', label: 'Nhân viên', icon: BriefcaseBusiness },
  ];

  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold leading-9 text-navy-900">Đăng nhập</h1>
      <p className="mt-1 text-muted">{INTRO[mode]}</p>

      <div role="tablist" aria-label="Loại tài khoản" className="mt-7 grid grid-cols-3 border-b border-ivory-300">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={mode === t.id}
            onClick={() => switchMode(t.id)}
            className={cn(
              '-mb-px flex items-center justify-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition-colors',
              mode === t.id ? 'border-navy-900 text-navy-900' : 'border-transparent text-subtle hover:text-ink',
            )}
          >
            <t.icon aria-hidden className="size-4" />
            {t.label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {formError && (
          <div role="alert" className="border-l-2 border-critical bg-critical-soft/70 px-3 py-2 text-[13px] text-critical">
            {formError}
          </div>
        )}
        <Field label={mode === 'student' ? 'Mã học sinh' : 'Email'} error={form.formState.errors.identifier?.message} required>
          {(p) => (
            <Input
              {...p}
              {...form.register('identifier')}
              type={mode === 'student' ? 'text' : 'email'}
              autoComplete="username"
              autoCapitalize={mode === 'student' ? 'characters' : 'none'}
              spellCheck={false}
              placeholder={mode === 'student' ? 'VD: THCS260001' : 'ten@truong.edu.vn'}
              className={mode === 'student' ? 'uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal' : undefined}
            />
          )}
        </Field>
        <Field label="Mật khẩu" error={form.formState.errors.password?.message} required>
          {(p) => <Input {...p} {...form.register('password')} type="password" autoComplete="current-password" />}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting} className="mt-2 w-full">
          Đăng nhập
        </Button>
      </form>

      <p className="mt-5 text-[13px] text-muted">
        {mode !== 'student' ? (
          <span className="flex flex-wrap justify-between gap-2">
            <Link href="/forgot-password" className="text-navy-700 underline-offset-4 hover:underline">
              Quên mật khẩu?
            </Link>
            {mode === 'teacher' ? (
              <span>
                Chưa có tài khoản?{' '}
                <Link href="/register" className="font-medium text-navy-700 underline-offset-4 hover:underline">
                  Đăng ký giáo viên
                </Link>
              </span>
            ) : (
              <span>Chưa có tài khoản? Liên hệ quản trị.</span>
            )}
          </span>
        ) : (
          'Quên mật khẩu? Em hãy nhờ thầy/cô cấp lại mật khẩu mới.'
        )}
      </p>
    </div>
  );
}
