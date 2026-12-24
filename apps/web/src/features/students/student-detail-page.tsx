'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, MailPlus, UserCheck, UserX } from 'lucide-react';
import { toast } from 'sonner';
import type { StudentCredential } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { ErrorState, Skeleton } from '@/components/ui/states';
import { CredentialsSheet } from '@/features/classes/credentials-sheet';
import { ApiError } from '@/lib/api-client';
import { dateTime, shortDate } from '@/lib/format';
import { useArea } from '@/lib/use-area';
import type { StudentDetail } from '@/types/api';
import { AccountBadge } from './account-badge';
import { ContactForm } from './contact-form';
import { inviteHref } from './invite-link';
import { StudentTeachingRecords } from './teaching-records';
import { useResetStudentPassword, useSetStudentStatus, useStudent, useUpdateStudent } from './api';

const schema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ tên quá ngắn')
    .max(120)
    .regex(/^[\p{L}\p{M}\p{N}' .-]+$/u, 'Họ tên chỉ gồm chữ, số và khoảng trắng'),
  dateOfBirth: z.string(),
  gender: z.enum(['', 'MALE', 'FEMALE', 'OTHER']),
});
type Values = z.infer<typeof schema>;

function ProfileForm({ s }: { s: StudentDetail }) {
  const update = useUpdateStudent(s.id);
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  const { errors, isDirty } = form.formState;
  useEffect(() => {
    form.reset({ fullName: s.fullName, dateOfBirth: s.dateOfBirth?.slice(0, 10) ?? '', gender: s.gender ?? '' });
  }, [s, form]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync({ fullName: v.fullName, dateOfBirth: v.dateOfBirth || null, gender: v.gender || null });
      toast.success('Đã lưu thông tin học sinh');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không lưu được');
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Họ và tên" error={errors.fullName?.message} required className="sm:col-span-2">
        {(p) => <Input {...p} {...form.register('fullName')} />}
      </Field>
      <Field label="Ngày sinh" error={errors.dateOfBirth?.message}>
        {(p) => <Input {...p} {...form.register('dateOfBirth')} type="date" />}
      </Field>
      <Field label="Giới tính" error={errors.gender?.message}>
        {(p) => (
          <Select {...p} {...form.register('gender')}>
            <option value="">Không ghi</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </Select>
        )}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" loading={update.isPending} disabled={!isDirty}>
          Lưu thay đổi
        </Button>
      </div>
    </form>
  );
}

export function StudentDetailPage({ id }: { id: string }) {
  const q = useStudent(id);
  const { base, office } = useArea();
  const reset = useResetStudentPassword();
  const setStatus = useSetStudentStatus();
  const [confirm, setConfirm] = useState<'reset' | 'toggle' | null>(null);
  const [credential, setCredential] = useState<StudentCredential[] | null>(null);

  if (q.isError) {
    return (
      <div>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <Link href={`${base}/students`} className="mt-4 inline-block text-[13px] text-navy-700 hover:underline">
          ← Về danh sách học sinh
        </Link>
      </div>
    );
  }
  const s = q.data;
  const activeClass = s?.memberships.find((m) => m.status === 'ACTIVE');

  const run = async () => {
    if (!s) return;
    try {
      if (confirm === 'reset') {
        const c = await reset.mutateAsync(s.id);
        setCredential([{ ...c, className: activeClass?.class.name }]);
      } else {
        await setStatus.mutateAsync({ id: s.id, active: s.accountStatus !== 'ACTIVE' });
        toast.success(s.accountStatus === 'ACTIVE' ? 'Đã ngừng kích hoạt tài khoản' : 'Đã kích hoạt lại tài khoản');
      }
      setConfirm(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác không thành công');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow={s ? <span className="font-mono tracking-wider">{s.studentCode}</span> : <Skeleton className="h-4 w-28" />}
        title={s?.fullName ?? <Skeleton className="h-8 w-56" />}
        description={s && (activeClass ? `Lớp ${activeClass.class.name} · Năm học ${activeClass.class.academicYear}` : 'Hiện không thuộc lớp nào')}
        actions={
          s && (
            <>
              {activeClass && (
                <Link href={inviteHref(base, { ids: [s.id], doc: 'private' })} className={buttonClass('secondary')}>
                  <MailPlus aria-hidden className="size-4" /> Giấy mời phụ huynh
                </Link>
              )}
              <Button variant="secondary" onClick={() => setConfirm('reset')} disabled={s.accountStatus !== 'ACTIVE'}>
                <KeyRound aria-hidden className="size-4" /> Cấp lại mật khẩu
              </Button>
              <Button variant={s.accountStatus === 'ACTIVE' ? 'secondary' : 'primary'} onClick={() => setConfirm('toggle')}>
                {s.accountStatus === 'ACTIVE' ? <UserX aria-hidden className="size-4" /> : <UserCheck aria-hidden className="size-4" />}
                {s.accountStatus === 'ACTIVE' ? 'Ngừng kích hoạt' : 'Kích hoạt lại'}
              </Button>
            </>
          )
        }
      />

      {!s ? (
        <Skeleton className="mt-8 h-64" />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          <section aria-labelledby="profile" className="lg:col-span-7">
            <SectionRule id="profile" title="Thông tin học sinh" />
            <ProfileForm s={s} />
            {/* Máy chủ chưa cập nhật thì chưa có phần này */}
            {s.contact && (
              <div className="mt-9">
                <SectionRule id="contact" title="Phụ huynh và liên hệ" />
                <ContactForm s={s} />
              </div>
            )}
            {!office && <StudentTeachingRecords studentId={s.id} />}
          </section>

          <aside className="flex flex-col gap-9 lg:col-span-5">
            <section aria-labelledby="account">
              <SectionRule id="account" title="Tài khoản" />
              <dl className="grid grid-cols-[150px_1fr] gap-y-2 text-sm">
                <dt className="text-muted">Trạng thái</dt>
                <dd>
                  <AccountBadge status={s.accountStatus} locked={s.locked} lastLoginAt={s.lastLoginAt} mustChangePassword={s.mustChangePassword} />
                </dd>
                <dt className="text-muted">Tên đăng nhập</dt>
                <dd className="font-mono tracking-wider">{s.studentCode}</dd>
                <dt className="text-muted">Đăng nhập gần nhất</dt>
                <dd className="tabular">{s.lastLoginAt ? dateTime(s.lastLoginAt) : 'Chưa đăng nhập'}</dd>
                <dt className="text-muted">Tạo tài khoản</dt>
                <dd className="tabular">{dateTime(s.createdAt)}</dd>
              </dl>
            </section>

            <section aria-labelledby="history">
              <SectionRule id="history" title="Lịch sử lớp học" />
              <ol className="relative border-l border-ivory-300 pl-5">
                {s.memberships.map((m) => (
                  <li key={m.id} className="relative pb-4 last:pb-0">
                    <span aria-hidden className={`absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-ivory-50 ${m.status === 'ACTIVE' ? 'bg-positive' : 'bg-ivory-300'}`} />
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-serif text-[17px] font-semibold text-navy-900">Lớp {m.class.name}</span>
                      <span className="text-[13px] text-subtle">Năm học {m.class.academicYear}</span>
                      {m.status === 'ACTIVE' ? <Badge tone="positive">Đang học</Badge> : <Badge>{m.status === 'TRANSFERRED' ? 'Đã chuyển lớp' : 'Đã rời lớp'}</Badge>}
                    </div>
                    <div className="tabular text-[13px] text-muted">
                      {shortDate(m.joinedAt)} – {m.leftAt ? shortDate(m.leftAt) : 'nay'}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={run}
        loading={reset.isPending || setStatus.isPending}
        tone={confirm === 'toggle' && s?.accountStatus === 'ACTIVE' ? 'danger' : 'primary'}
        title={confirm === 'reset' ? 'Cấp lại mật khẩu?' : s?.accountStatus === 'ACTIVE' ? 'Ngừng kích hoạt tài khoản?' : 'Kích hoạt lại tài khoản?'}
        description={
          confirm === 'reset'
            ? 'Học sinh nhận mật khẩu tạm mới, phải đổi khi đăng nhập; mọi phiên đăng nhập hiện tại bị đăng xuất.'
            : s?.accountStatus === 'ACTIVE'
              ? 'Học sinh sẽ không đăng nhập được cho đến khi được kích hoạt lại. Dữ liệu học tập vẫn được giữ.'
              : 'Học sinh đăng nhập lại được bằng mật khẩu hiện có.'
        }
        confirmLabel={confirm === 'reset' ? 'Cấp mật khẩu mới' : s?.accountStatus === 'ACTIVE' ? 'Ngừng kích hoạt' : 'Kích hoạt lại'}
      />
      <CredentialsSheet credentials={credential} title="Mật khẩu tạm mới" onClose={() => setCredential(null)} />
    </div>
  );
}
