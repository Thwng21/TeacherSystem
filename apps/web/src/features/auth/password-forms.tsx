'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { authApi } from './auth-api';
import { homeFor, useSession } from './session-store';

const newPasswordFields = {
  newPassword: z.string().regex(PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE),
  confirm: z.string(),
};
const passwordsMatch = { path: ['confirm'], message: 'Mật khẩu nhập lại không khớp' };

// ───────── Đổi mật khẩu (bắt buộc lần đầu hoặc tự nguyện) ─────────

const changeSchema = z
  .object({ currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại'), ...newPasswordFields })
  .refine((v) => v.newPassword === v.confirm, passwordsMatch);

export function ChangePasswordForm({ onDone, submitLabel = 'Đổi mật khẩu' }: { onDone?: () => void; submitLabel?: string }) {
  const form = useForm<z.infer<typeof changeSchema>>({
    resolver: zodResolver(changeSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  });
  const [error, setError] = useState<string | null>(null);
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await authApi.changePassword(v.currentPassword, v.newPassword);
      form.reset();
      toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
      onDone?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được mật khẩu');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-sm flex-col gap-4">
      {error && (
        <div role="alert" className="border-l-2 border-critical bg-critical-soft/70 px-3 py-2 text-[13px] text-critical">
          {error}
        </div>
      )}
      <Field label="Mật khẩu hiện tại" error={errors.currentPassword?.message} required>
        {(p) => <Input {...p} {...form.register('currentPassword')} type="password" autoComplete="current-password" />}
      </Field>
      <Field label="Mật khẩu mới" error={errors.newPassword?.message} hint={PASSWORD_RULE_MESSAGE} required>
        {(p) => <Input {...p} {...form.register('newPassword')} type="password" autoComplete="new-password" />}
      </Field>
      <Field label="Nhập lại mật khẩu mới" error={errors.confirm?.message} required>
        {(p) => <Input {...p} {...form.register('confirm')} type="password" autoComplete="new-password" />}
      </Field>
      <Button type="submit" loading={isSubmitting} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}

export function ForcedChangePassword() {
  const router = useRouter();
  const { status, user } = useSession();
  useEffect(() => {
    if (status === 'anonymous') router.replace('/login');
    // Đã đổi xong (vd. mở lại trang) → không cần ở đây
    else if (status === 'authenticated' && user && !user.mustChangePassword) router.replace(homeFor(user));
  }, [status, user, router]);
  if (status !== 'authenticated' || !user?.mustChangePassword) return null;
  const isStudent = user?.roles.includes('STUDENT');
  return (
    <div>
      <p className="eyebrow">Bước cuối cùng</p>
      <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 text-navy-900">Đặt mật khẩu của {isStudent ? 'em' : 'thầy/cô'}</h1>
      <p className="mb-6 mt-1 text-muted">
        {isStudent
          ? 'Mật khẩu thầy/cô phát chỉ dùng một lần. Em hãy đặt mật khẩu riêng và không chia sẻ cho bạn khác.'
          : 'Tài khoản đang dùng mật khẩu tạm. Hãy đặt mật khẩu riêng để tiếp tục.'}
      </p>
      <ChangePasswordForm submitLabel="Lưu và tiếp tục" onDone={() => router.replace(homeFor(useSession.getState().user))} />
    </div>
  );
}

// ───────── Quên mật khẩu (giáo viên) ─────────

const forgotSchema = z.object({ email: z.string().trim().email('Email không hợp lệ') });

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const form = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });
  const onSubmit = form.handleSubmit(async ({ email }) => {
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không gửi được yêu cầu');
    }
  });

  if (sent) {
    return (
      <div>
        <CheckCircle2 aria-hidden className="size-6 text-positive" />
        <h1 className="mt-3 font-serif text-2xl font-semibold text-navy-900">Kiểm tra hộp thư</h1>
        <p className="mt-2 text-muted">Nếu email này có tài khoản giáo viên, liên kết đặt lại mật khẩu (hiệu lực 30 phút) đã được gửi.</p>
        <Link href="/login" className="mt-6 inline-block text-[13px] text-navy-700 hover:underline">
          ← Quay lại đăng nhập
        </Link>
      </div>
    );
  }
  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold leading-9 text-navy-900">Quên mật khẩu</h1>
      <p className="mb-6 mt-1 text-muted">Dành cho giáo viên. Học sinh vui lòng nhờ giáo viên cấp lại mật khẩu.</p>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Email" error={form.formState.errors.email?.message} required>
          {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="email" />}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Gửi liên kết đặt lại
        </Button>
      </form>
      <Link href="/login" className="mt-6 inline-block text-[13px] text-navy-700 hover:underline">
        ← Quay lại đăng nhập
      </Link>
    </div>
  );
}

// ───────── Đặt lại mật khẩu bằng token ─────────

const resetSchema = z.object(newPasswordFields).refine((v) => v.newPassword === v.confirm, passwordsMatch);

export function ResetPasswordForm() {
  const token = useSearchParams().get('token') ?? '';
  const router = useRouter();
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { newPassword: '', confirm: '' } });
  const [error, setError] = useState<string | null>(null);
  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await authApi.resetPassword(token, v.newPassword);
      toast.success('Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.');
      router.replace('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đặt lại được mật khẩu');
    }
  });

  if (!token) {
    return (
      <div>
        <h1 className="font-serif text-2xl font-semibold text-navy-900">Liên kết không hợp lệ</h1>
        <p className="mt-2 text-muted">Liên kết đặt lại mật khẩu bị thiếu hoặc sai. Hãy yêu cầu liên kết mới.</p>
        <Link href="/forgot-password" className="mt-6 inline-block text-[13px] text-navy-700 hover:underline">
          Yêu cầu liên kết mới
        </Link>
      </div>
    );
  }
  return (
    <div>
      <h1 className="font-serif text-[28px] font-semibold leading-9 text-navy-900">Đặt mật khẩu mới</h1>
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        {error && (
          <div role="alert" className="border-l-2 border-critical bg-critical-soft/70 px-3 py-2 text-[13px] text-critical">
            {error}
          </div>
        )}
        <Field label="Mật khẩu mới" error={form.formState.errors.newPassword?.message} hint={PASSWORD_RULE_MESSAGE} required>
          {(p) => <Input {...p} {...form.register('newPassword')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Nhập lại mật khẩu mới" error={form.formState.errors.confirm?.message} required>
          {(p) => <Input {...p} {...form.register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Đặt mật khẩu
        </Button>
      </form>
    </div>
  );
}
