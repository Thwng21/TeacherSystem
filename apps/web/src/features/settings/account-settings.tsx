'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ROLE_LABELS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { authApi } from '@/features/auth/auth-api';
import { ChangePasswordForm } from '@/features/auth/password-forms';
import { useSession } from '@/features/auth/session-store';
import { PushCard } from '@/features/push/push-card';
import { ApiError } from '@/lib/api-client';

const teacherSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên quá ngắn').max(120),
  displayName: z.string().trim().max(120),
  title: z.string().trim().max(120),
  schoolName: z.string().trim().max(200),
});
type TeacherValues = z.infer<typeof teacherSchema>;

/** Hồ sơ giáo viên — khu vực nhận diện cá nhân (tên hiển thị dùng cho lời chào dashboard). */
function TeacherProfileForm() {
  const user = useSession((s) => s.user);
  const form = useForm<TeacherValues>({ resolver: zodResolver(teacherSchema) });
  const { errors, isSubmitting, isDirty } = form.formState;
  useEffect(() => {
    if (user) form.reset({ fullName: user.fullName, displayName: user.displayName ?? '', title: user.title ?? '', schoolName: user.schoolName ?? '' });
  }, [user, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await authApi.updateProfile({ fullName: v.fullName, displayName: v.displayName || undefined, title: v.title || undefined, ...(v.schoolName !== (user?.schoolName ?? '') ? { schoolName: v.schoolName } : {}) });
      toast.success('Đã lưu hồ sơ');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không lưu được hồ sơ');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Họ và tên" error={errors.fullName?.message} required>
        {(p) => <Input {...p} {...form.register('fullName')} />}
      </Field>
      <Field label="Tên hiển thị" error={errors.displayName?.message} hint='Dùng trong lời chào, vd "Thầy Thương"'>
        {(p) => <Input {...p} {...form.register('displayName')} />}
      </Field>
      <Field label="Trường đang dạy" error={errors.schoolName?.message} hint="Hiện trên trang phụ huynh, đề in và giáo án Word. Dạy nhiều trường thì đặt tên riêng cho từng lớp ở trang Phụ huynh." className="sm:col-span-2">
        {(p) => <Input {...p} {...form.register('schoolName')} placeholder="Trường THCS Nguyễn Du" />}
      </Field>
      <Field label="Chức danh chuyên môn" error={errors.title?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...form.register('title')} placeholder="Giáo viên Tin học" />}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          Lưu hồ sơ
        </Button>
      </div>
    </form>
  );
}

const emailSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại để xác nhận'),
});
type EmailValues = z.infer<typeof emailSchema>;

/** Đổi email đăng nhập — xác nhận bằng mật khẩu hiện tại. */
function EmailForm() {
  const user = useSession((s) => s.user);
  const form = useForm<EmailValues>({ resolver: zodResolver(emailSchema), defaultValues: { email: user?.email ?? '', currentPassword: '' } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const updated = await authApi.changeEmail(v.email, v.currentPassword);
      form.reset({ email: updated.email ?? v.email, currentPassword: '' });
      toast.success('Đã đổi email đăng nhập. Lần sau thầy/cô đăng nhập bằng email mới.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setError('email', { message: err.message });
      else if (err instanceof ApiError && err.status === 400) form.setError('currentPassword', { message: err.message });
      else toast.error(err instanceof ApiError ? err.message : 'Không đổi được email');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Email đăng nhập" error={errors.email?.message} required>
        {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="email" spellCheck={false} />}
      </Field>
      <Field label="Mật khẩu hiện tại" error={errors.currentPassword?.message} required>
        {(p) => <Input {...p} {...form.register('currentPassword')} type="password" autoComplete="current-password" />}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" loading={isSubmitting}>
          Đổi email
        </Button>
      </div>
    </form>
  );
}

function StudentProfileForm() {
  const user = useSession((s) => s.user);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="flex max-w-md flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          await authApi.updateProfile({ displayName: displayName.trim() || undefined });
          toast.success('Đã lưu');
        } catch (err) {
          toast.error(err instanceof ApiError ? err.message : 'Không lưu được');
        } finally {
          setSaving(false);
        }
      }}
    >
      <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
        <dt className="text-muted">Họ và tên</dt>
        <dd>{user?.fullName}</dd>
        <dt className="text-muted">Mã học sinh</dt>
        <dd className="font-mono tracking-wider">{user?.username}</dd>
      </dl>
      <Field label="Tên em muốn được gọi" hint="Họ tên chính thức do thầy/cô quản lý.">
        {(p) => <Input {...p} value={displayName} maxLength={120} onChange={(e) => setDisplayName(e.target.value)} />}
      </Field>
      <Button type="submit" loading={saving} className="self-start">
        Lưu
      </Button>
    </form>
  );
}

export function AccountSettings({ area }: { area: 'teacher' | 'student' | 'admin' }) {
  const user = useSession((s) => s.user);
  const router = useRouter();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <div>
      <PageHeader
        eyebrow="Cài đặt"
        title="Tài khoản của tôi"
        description={user && user.roles.map((r) => ROLE_LABELS[r]).join(' · ')}
      />
      <div className="mt-8 grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="s-profile">
          <SectionRule id="s-profile" title="Hồ sơ" />
          {area === 'student' ? <StudentProfileForm /> : <TeacherProfileForm />}
          {area !== 'student' && (
            <div className="mt-10">
              <SectionRule title="Email đăng nhập" />
              <EmailForm />
            </div>
          )}
        </section>
        <section aria-labelledby="s-password">
          <SectionRule id="s-password" title="Mật khẩu" />
          <ChangePasswordForm />
          {area !== 'admin' && (
            <div className="mt-10">
              <SectionRule title="Thông báo trên máy" />
              <PushCard area={area} />
            </div>
          )}
          <div className="mt-10">
            <SectionRule title="Phiên đăng nhập" />
            <p className="mb-3 max-w-md text-[13px] text-muted">
              Dùng khi quên đăng xuất trên máy tính phòng máy hoặc máy dùng chung. Tất cả thiết bị, kể cả máy này, sẽ phải đăng nhập lại.
            </p>
            <Button variant="secondary" onClick={() => setConfirmAll(true)}>
              Đăng xuất khỏi mọi thiết bị
            </Button>
          </div>
        </section>
      </div>
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        loading={busy}
        title="Đăng xuất khỏi mọi thiết bị?"
        description="Mọi phiên đăng nhập của tài khoản này sẽ bị thu hồi."
        confirmLabel="Đăng xuất tất cả"
        tone="danger"
        onConfirm={async () => {
          setBusy(true);
          try {
            await authApi.logoutAll();
            router.replace('/login');
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Không thực hiện được');
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
