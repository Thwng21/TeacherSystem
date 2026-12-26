'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE, ROLE_LABELS } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, Pagination, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useSession } from '@/features/auth/session-store';
import { useCreateOfficeStaff } from '@/features/office/api';
import { ApiError } from '@/lib/api-client';
import { relativeTime } from '@/lib/format';
import type { AdminUser } from '@/types/api';
import { useAdminUsers, useCreateTeacher, useSchools, useSetUserStatus } from './api';
import { DeleteUserDialog } from './delete-user-dialog';
import { ResetPasswordsDialog, useResetTargets, type ResetTarget } from './reset-passwords';

const targetOf = (u: AdminUser): ResetTarget => ({ id: u.id, fullName: u.fullName ?? '', login: u.email ?? u.username ?? '', roles: u.roles });

const teacherSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên quá ngắn').max(120),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().regex(PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE),
  schoolId: z.string().uuid('Chọn trường'),
  makeAdmin: z.boolean(),
  kind: z.enum(['TEACHER', 'OFFICE']),
});
type TeacherValues = z.infer<typeof teacherSchema>;

function CreateAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const schools = useSchools();
  const createTeacher = useCreateTeacher();
  const createOffice = useCreateOfficeStaff();
  const busy = createTeacher.isPending || createOffice.isPending;
  const form = useForm<TeacherValues>({ resolver: zodResolver(teacherSchema) });
  const { errors } = form.formState;
  const office = form.watch('kind') === 'OFFICE';
  useEffect(() => {
    if (open)
      form.reset({
        fullName: '',
        email: '',
        password: '',
        schoolId: schools.data?.[0]?.id ?? '',
        makeAdmin: false,
        kind: 'TEACHER',
      });
  }, [open, schools.data, form]);

  const onSubmit = form.handleSubmit(async ({ kind, makeAdmin, ...v }) => {
    try {
      if (kind === 'OFFICE') await createOffice.mutateAsync(v);
      else await createTeacher.mutateAsync({ ...v, makeAdmin });
      toast.success(`Đã tạo tài khoản ${v.email}. Người dùng phải đổi mật khẩu khi đăng nhập lần đầu.`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setError('email', { message: err.message });
      else toast.error(err instanceof ApiError ? err.message : 'Không tạo được tài khoản');
    }
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tạo tài khoản"
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" form="create-teacher" loading={busy}>
            Tạo tài khoản
          </Button>
        </>
      }
    >
      <form id="create-teacher" onSubmit={onSubmit} noValidate className="grid gap-4">
        <Field label="Vai trò" hint={office ? 'Giáo vụ xem điểm danh và quản lý hồ sơ học sinh của cả trường. Không vào được đề, điểm, giáo án. Đăng nhập ở mục Nhân viên.' : undefined} required>
          {(p) => (
            <Select {...p} {...form.register('kind')}>
              <option value="TEACHER">Giáo viên</option>
              <option value="OFFICE">Giáo vụ</option>
            </Select>
          )}
        </Field>
        <Field label="Họ và tên" error={errors.fullName?.message} required>
          {(p) => <Input {...p} {...form.register('fullName')} />}
        </Field>
        <Field label="Email đăng nhập" error={errors.email?.message} required>
          {(p) => <Input {...p} {...form.register('email')} type="email" autoComplete="off" />}
        </Field>
        <Field label="Mật khẩu tạm" error={errors.password?.message} hint={`${PASSWORD_RULE_MESSAGE}. Người dùng sẽ phải đổi khi đăng nhập.`} required>
          {(p) => <Input {...p} {...form.register('password')} type="text" autoComplete="off" />}
        </Field>
        <Field label="Trường" error={errors.schoolId?.message} required>
          {(p) => (
            <Select {...p} {...form.register('schoolId')}>
              {schools.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {!office && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" {...form.register('makeAdmin')} className="size-4 accent-navy-900" />
            Cấp thêm quyền quản trị hệ thống
          </label>
        )}
      </form>
    </Dialog>
  );
}

export function UsersPage() {
  const me = useSession((s) => s.user);
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [toggle, setToggle] = useState<AdminUser | null>(null);
  const [removing, setRemoving] = useState<AdminUser | null>(null);
  const [review, setReview] = useState<{
    user: AdminUser;
    approve: boolean;
  } | null>(null);
  const [picked, setPicked] = useState<Map<string, ResetTarget>>(new Map());
  const [resetting, setResetting] = useState<ResetTarget[] | null>(null);
  const targets = useResetTargets();
  const setUserStatus = useSetUserStatus();
  const waiting = useAdminUsers({ page: 1, status: 'PENDING' }).data?.meta.total ?? 0;

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(term.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [term]);

  const q = useAdminUsers({
    page,
    role: role || undefined,
    status: status || undefined,
    search: search || undefined,
  });

  const canReset = (u: AdminUser) => u.id !== me?.id && u.status === 'ACTIVE';
  const onPage = (q.data?.items ?? []).filter(canReset);
  const pageDone = onPage.length > 0 && onPage.every((u) => picked.has(u.id));
  const pick = (users: AdminUser[], on: boolean) =>
    setPicked((prev) => {
      const next = new Map(prev);
      for (const u of users) if (on) next.set(u.id, targetOf(u));
      else next.delete(u.id);
      return next;
    });
  const pickAll = async () => {
    try {
      const rows = await targets.mutateAsync({ role: role || undefined, search: search || undefined });
      setPicked(new Map(rows.map((r) => [r.id, r])));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không lấy được danh sách tài khoản');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Tài khoản"
        description="Giáo viên, giáo vụ, học sinh và quản trị viên. Tài khoản học sinh được tạo từ trang lớp học."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" /> Tạo tài khoản
          </Button>
        }
      />
      {waiting > 0 && status !== 'PENDING' && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning bg-white px-4 py-3">
          <p className="font-medium">Có {waiting} tài khoản đang chờ duyệt. Người đăng ký chưa đăng nhập được.</p>
          <Button
            size="sm"
            onClick={() => {
              setRole('');
              setTerm('');
              setStatus('PENDING');
              setPage(1);
            }}
          >
            Xem và duyệt
          </Button>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm tài khoản" placeholder="Email, mã học sinh, họ tên" value={term} onChange={(e) => setTerm(e.target.value)} className="pl-8" />
        </div>
        <Select aria-label="Vai trò" value={role} onChange={(e) => (setRole(e.target.value), setPage(1))} className="w-full! sm:w-44!">
          <option value="">Mọi vai trò</option>
          <option value="SYSTEM_ADMIN">Quản trị</option>
          <option value="TEACHER">Giáo viên</option>
          <option value="OFFICE">Giáo vụ</option>
          <option value="STUDENT">Học sinh</option>
        </Select>
        <Select aria-label="Trạng thái" value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="w-full! sm:w-44!">
          <option value="">Mọi trạng thái</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="INACTIVE">Ngừng kích hoạt</option>
        </Select>
      </div>
      {(!status || status === 'ACTIVE') && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-muted" aria-live="polite">
            {picked.size ? `Đã chọn ${picked.size} tài khoản` : 'Đánh dấu tài khoản để cấp lại mật khẩu cho nhiều người.'}
          </span>
          <Button variant="link" size="sm" onClick={pickAll} loading={targets.isPending}>
            {role || search ? 'Chọn tất cả theo bộ lọc' : 'Chọn tất cả tài khoản'}
          </Button>
          {picked.size > 0 && (
            <>
              <Button variant="link" size="sm" onClick={() => setPicked(new Map())}>
                Bỏ chọn
              </Button>
              <Button size="sm" onClick={() => setResetting([...picked.values()])}>
                <KeyRound aria-hidden className="size-4" /> Cấp lại mật khẩu
              </Button>
            </>
          )}
        </div>
      )}
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.items.length === 0 && <EmptyState title="Không có tài khoản phù hợp" />}
        {q.isSuccess && q.data.items.length > 0 && (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="w-10">
                    <input type="checkbox" aria-label="Chọn cả trang" className="size-4 accent-navy-900" checked={pageDone} disabled={!onPage.length} onChange={(e) => pick(onPage, e.target.checked)} />
                  </Th>
                  <Th>Họ và tên</Th>
                  <Th>Đăng nhập bằng</Th>
                  <Th>Vai trò</Th>
                  <Th>Trạng thái</Th>
                  <Th>Đăng nhập gần nhất</Th>
                  <Th align="right">
                    <span className="sr-only">Thao tác</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      {canReset(u) && (
                        <input type="checkbox" aria-label={`Chọn ${u.fullName ?? u.email ?? u.username}`} className="size-4 accent-navy-900" checked={picked.has(u.id)} onChange={(e) => pick([u], e.target.checked)} />
                      )}
                    </Td>
                    <Td className="font-medium">{u.fullName ?? '—'}</Td>
                    <Td className="font-mono text-[12.5px] text-muted">{u.email ?? u.username}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge key={r} tone={r === 'SYSTEM_ADMIN' ? 'navy' : 'neutral'}>
                            {ROLE_LABELS[r]}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td>
                      {u.status === 'PENDING' ? (
                        <Badge tone="warning">Chờ duyệt</Badge>
                      ) : u.status !== 'ACTIVE' ? (
                        <Badge tone="critical">Ngừng kích hoạt</Badge>
                      ) : u.locked ? (
                        <Badge tone="critical">Tạm khóa</Badge>
                      ) : u.mustChangePassword ? (
                        <Badge tone="warning">Chờ đổi mật khẩu</Badge>
                      ) : (
                        <Badge tone="positive">Hoạt động</Badge>
                      )}
                    </Td>
                    <Td className="text-[13px] text-subtle">
                      <span suppressHydrationWarning>{relativeTime(u.lastLoginAt)}</span>
                    </Td>
                    <Td align="right">
                      <span className="inline-flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                        {u.id !== me?.id && u.status === 'PENDING' && (
                          <span className="inline-flex gap-3">
                            <Button variant="link" size="sm" onClick={() => setReview({ user: u, approve: true })}>
                              Duyệt
                            </Button>
                            <Button variant="link" size="sm" className="text-critical" onClick={() => setReview({ user: u, approve: false })}>
                              Từ chối
                            </Button>
                          </span>
                        )}
                        {canReset(u) && (
                          <Button variant="link" size="sm" onClick={() => setResetting([targetOf(u)])}>
                            Cấp lại mật khẩu
                          </Button>
                        )}
                        {u.id !== me?.id && u.status !== 'PENDING' && (
                          <Button variant="link" size="sm" onClick={() => setToggle(u)}>
                            {u.status === 'ACTIVE' ? 'Ngừng kích hoạt' : 'Kích hoạt'}
                          </Button>
                        )}
                        {u.id !== me?.id && (
                          <Button variant="link" size="sm" className="text-critical" onClick={() => setRemoving(u)}>
                            Xoá
                          </Button>
                        )}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={q.data.meta.page} totalPages={q.data.meta.totalPages} total={q.data.meta.total} onChange={setPage} />
          </>
        )}
      </div>
      <CreateAccountDialog open={creating} onClose={() => setCreating(false)} />
      <ResetPasswordsDialog
        targets={resetting}
        onClose={() => setResetting(null)}
        onDone={() => {
          setResetting(null);
          setPicked(new Map());
        }}
      />
      <DeleteUserDialog user={removing} onClose={() => setRemoving(null)} />
      <ConfirmDialog
        open={!!review}
        onClose={() => setReview(null)}
        loading={setUserStatus.isPending}
        tone={review?.approve ? 'primary' : 'danger'}
        title={review?.approve ? 'Duyệt tài khoản giáo viên?' : 'Từ chối đăng ký?'}
        description={
          review &&
          (review.approve
            ? `${review.user.fullName ?? ''} (${review.user.email}) sẽ đăng nhập được với vai trò Giáo viên. Giáo viên chỉ thấy các lớp được phân công.`
            : `${review.user.fullName ?? ''} (${review.user.email}) sẽ không đăng nhập được. Có thể kích hoạt lại sau nếu cần.`)
        }
        confirmLabel={review?.approve ? 'Duyệt' : 'Từ chối'}
        onConfirm={async () => {
          if (!review) return;
          try {
            await setUserStatus.mutateAsync({
              id: review.user.id,
              status: review.approve ? 'ACTIVE' : 'INACTIVE',
            });
            toast.success(review.approve ? 'Đã duyệt tài khoản' : 'Đã từ chối đăng ký');
            setReview(null);
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Không cập nhật được');
          }
        }}
      />
      <ConfirmDialog
        open={!!toggle}
        onClose={() => setToggle(null)}
        loading={setUserStatus.isPending}
        tone={toggle?.status === 'ACTIVE' ? 'danger' : 'primary'}
        title={toggle?.status === 'ACTIVE' ? 'Ngừng kích hoạt tài khoản?' : 'Kích hoạt tài khoản?'}
        description={
          toggle &&
          (toggle.status === 'ACTIVE'
            ? `${toggle.fullName ?? toggle.email} sẽ bị đăng xuất khỏi mọi thiết bị và không đăng nhập được nữa.`
            : `${toggle.fullName ?? toggle.email} sẽ đăng nhập lại được.`)
        }
        confirmLabel={toggle?.status === 'ACTIVE' ? 'Ngừng kích hoạt' : 'Kích hoạt'}
        onConfirm={async () => {
          if (!toggle) return;
          try {
            await setUserStatus.mutateAsync({
              id: toggle.id,
              status: toggle.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
            });
            toast.success('Đã cập nhật trạng thái tài khoản');
            setToggle(null);
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : 'Không cập nhật được');
          }
        }}
      />
    </div>
  );
}
