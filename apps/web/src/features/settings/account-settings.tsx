'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Bell, PanelLeft, Presentation, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ROLE_LABELS } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { authApi } from '@/features/auth/auth-api';
import { ChangePasswordForm } from '@/features/auth/password-forms';
import { useSession } from '@/features/auth/session-store';
import { PushCard } from '@/features/push/push-card';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { Box, MenuPanel, NoticePanel, ParentContact, SessionsList, TeachingPanel } from './sections';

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

type Area = 'teacher' | 'student' | 'admin';
const TABS: { key: string; label: string; icon: LucideIcon; areas: Area[] }[] = [
  { key: 'ho-so', label: 'Hồ sơ', icon: UserRound, areas: ['teacher', 'student', 'admin'] },
  { key: 'day-hoc', label: 'Dạy học', icon: Presentation, areas: ['teacher'] },
  { key: 'thong-bao', label: 'Thông báo', icon: Bell, areas: ['teacher', 'student'] },
  { key: 'menu', label: 'Menu', icon: PanelLeft, areas: ['teacher'] },
  { key: 'bao-mat', label: 'Đăng nhập, bảo mật', icon: ShieldCheck, areas: ['teacher', 'student', 'admin'] },
];

export function AccountSettings({ area }: { area: Area }) {
  return (
    <Suspense>
      <Settings area={area} />
    </Suspense>
  );
}

function Settings({ area }: { area: Area }) {
  const user = useSession((s) => s.user);
  const tabs = TABS.filter((t) => t.areas.includes(area));
  const wanted = useSearchParams().get('muc');
  const tab = tabs.find((t) => t.key === wanted)?.key ?? tabs[0].key;
  // Mục đã mở được giữ nguyên khi chuyển qua lại, chữ đang gõ dở không mất
  const [opened, setOpened] = useState<string[]>([]);
  useEffect(() => setOpened((o) => (o.includes(tab) ? o : [...o, tab])), [tab]);

  const panels: Record<string, React.ReactNode> = {
    'ho-so': (
      <>
        <Box title={area === 'student' ? 'Thông tin của em' : 'Thông tin cá nhân'}>{area === 'student' ? <StudentProfileForm /> : <TeacherProfileForm />}</Box>
        {area === 'teacher' && <ParentContact />}
      </>
    ),
    'day-hoc': <TeachingPanel />,
    'thong-bao': area !== 'admin' && (
      <>
        <NoticePanel area={area} />
        <Box title="Báo ra màn hình điện thoại, máy tính">
          <PushCard area={area} />
        </Box>
      </>
    ),
    menu: <MenuPanel />,
    'bao-mat': <SecurityPanel area={area} />,
  };

  return (
    <div>
      <PageHeader title="Cài đặt" description={user && [user.fullName, user.roles.map((r) => ROLE_LABELS[r]).join(', ')].join(' · ')} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
        <nav aria-label="Nhóm cài đặt" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0 lg:sticky lg:top-24 lg:flex-col lg:self-start">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-current={tab === t.key ? 'page' : undefined}
              onClick={() => window.history.replaceState(null, '', `?muc=${t.key}`)}
              className={cn(
                'flex min-h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xs px-3 text-left text-[14px] transition-colors',
                tab === t.key ? 'bg-navy-100 font-semibold text-navy-900' : 'text-muted hover:bg-ivory-100 hover:text-ink',
              )}
            >
              <t.icon aria-hidden className="size-[18px]" /> {t.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {tabs.map((t) => (
            <div key={t.key} hidden={tab !== t.key} className="space-y-5">
              {(tab === t.key || opened.includes(t.key)) && panels[t.key]}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SecurityPanel({ area }: { area: Area }) {
  const router = useRouter();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Box title="Thiết bị đang đăng nhập" description="Quên đăng xuất ở phòng máy thì đăng xuất máy đó tại đây. Máy bị đăng xuất sẽ thoát ra trong vòng 15 phút.">
        <SessionsList />
        <div className="mt-5 border-t border-ivory-200 pt-4">
          <Button variant="ghost" className="-ml-3 text-critical" onClick={() => setConfirmAll(true)}>
            Đăng xuất tất cả, kể cả máy này
          </Button>
        </div>
      </Box>
      <Box title="Đổi mật khẩu">
        <ChangePasswordForm />
      </Box>
      {area !== 'student' && (
        <Box title="Email đăng nhập">
          <EmailForm />
        </Box>
      )}
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        loading={busy}
        title="Đăng xuất khỏi mọi thiết bị?"
        description="Tất cả thiết bị, kể cả máy này, sẽ phải đăng nhập lại."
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
    </>
  );
}
