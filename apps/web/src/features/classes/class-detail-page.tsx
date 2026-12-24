'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, FileUp, KeyRound, MailPlus, Pencil, Search, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import type { StudentCredential } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { Figure, PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton, Skeleton } from '@/components/ui/states';
import { useSession } from '@/features/auth/session-store';
import { useResetStudentPassword, useSetStudentStatus } from '@/features/students/api';
import { inviteHref } from '@/features/students/invite-link';
import { TransferDialog } from '@/features/students/transfer-dialog';
import { ApiError, downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useArea } from '@/lib/use-area';
import type { EnrollResult, MembershipStatus, RosterRow } from '@/types/api';
import { AddStudentDialog } from './add-student-dialog';
import { useClass, useIssueCredentials, useRoster } from './api';
import { CredentialsSheet } from './credentials-sheet';
import { EditClassDialog } from './edit-class-dialog';
import { ImportStudentsDialog } from './import-students-dialog';
import { RosterAction, RosterTable } from './roster-table';
import { TeachersPanel } from './teachers-panel';

type Pending = { action: RosterAction; row: RosterRow } | null;

export function ClassDetailPage({ id }: { id: string }) {
  const isAdmin = useSession((s) => !!s.user?.roles.includes('SYSTEM_ADMIN'));
  const { base, office } = useArea();
  const klass = useClass(id);
  const [tab, setTab] = useState<MembershipStatus>('ACTIVE');
  const roster = useRoster(id, tab);
  const [search, setSearch] = useState('');

  const [dialog, setDialog] = useState<'add' | 'import' | 'edit' | 'issue' | null>(null);
  const [credentials, setCredentials] = useState<StudentCredential[] | null>(null);
  const [extraNote, setExtraNote] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const reset = useResetStudentPassword();
  const setStatus = useSetStudentStatus();
  const issue = useIssueCredentials(id);

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return roster.data ?? [];
    return (roster.data ?? []).filter((r) => r.fullName.toLowerCase().includes(term) || r.studentCode.toLowerCase().includes(term));
  }, [roster.data, search]);

  const showEnroll = (r: EnrollResult) => {
    const notes = [
      r.enrolled.length ? `${r.enrolled.length} học sinh đã có tài khoản được ghi danh vào lớp (dùng mật khẩu cũ).` : '',
      r.skipped.length ? `${r.skipped.length} học sinh đã có trong lớp, bỏ qua.` : '',
    ].filter(Boolean);
    if (r.credentials.length) {
      setExtraNote(notes.join(' ') || null);
      setCredentials(r.credentials);
    } else if (notes.length) toast.success(notes.join(' '));
  };

  const confirmPending = async () => {
    if (!pending) return;
    const { action, row } = pending;
    try {
      if (action === 'reset') {
        const cred = await reset.mutateAsync(row.studentId);
        setExtraNote(null);
        setCredentials([{ ...cred, className: klass.data?.name }]);
      } else if (action === 'deactivate' || action === 'activate') {
        await setStatus.mutateAsync({ id: row.studentId, active: action === 'activate' });
        toast.success(action === 'activate' ? `Đã kích hoạt lại tài khoản ${row.fullName}` : `Đã ngừng kích hoạt tài khoản ${row.fullName}`);
      }
      setPending(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Thao tác không thành công');
    }
  };

  const doIssue = async () => {
    try {
      const res = await issue.mutateAsync({ onlyNeverLoggedIn: true });
      setDialog(null);
      if (res.credentials.length === 0) toast.info('Tất cả học sinh đều đã đăng nhập — không cần cấp lại.');
      else {
        setExtraNote(null);
        setCredentials(res.credentials);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không cấp được mật khẩu');
    }
  };

  if (klass.isError) {
    return (
      <div>
        <ErrorState error={klass.error} onRetry={() => klass.refetch()} />
        <Link href={`${base}/classes`} className="mt-4 inline-block text-[13px] text-navy-700 hover:underline">
          ← Về danh sách lớp
        </Link>
      </div>
    );
  }
  const k = klass.data;

  return (
    <div>
      <PageHeader
        eyebrow={
          k ? (
            <>
              Khối {k.gradeLevel} · {k.term?.name ?? 'Cả năm học'} · Năm học {k.academicYear.name}
            </>
          ) : (
            <Skeleton className="h-4 w-40" />
          )
        }
        title={k ? `Lớp ${k.name}` : <Skeleton className="h-8 w-32" />}
        description={
          k && (
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>{k.room ?? 'Chưa đặt phòng học'}</span>
              <span>
                Mã lớp <span className="font-mono tracking-wider text-ink">{k.code}</span>
              </span>
            </span>
          )
        }
        actions={
          k && (
            <>
              <Button variant="secondary" onClick={() => setDialog('edit')}>
                <Pencil aria-hidden className="size-4" /> Sửa
              </Button>
              <Button variant="secondary" onClick={() => setDialog('import')}>
                <FileUp aria-hidden className="size-4" /> Nhập Excel
              </Button>
              <Button onClick={() => setDialog('add')}>
                <UserPlus aria-hidden className="size-4" /> Thêm học sinh
              </Button>
            </>
          )
        }
      />

      <div className="mt-8 grid gap-10 lg:grid-cols-12">
        <section aria-labelledby="roster" className="lg:col-span-9">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div role="tablist" aria-label="Danh sách" className="flex gap-6 border-b border-ivory-300">
              {(
                [
                  ['ACTIVE', 'Đang học'],
                  ['TRANSFERRED', 'Đã chuyển lớp'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={cn(
                    '-mb-px border-b-2 pb-2 text-sm font-medium',
                    tab === value ? 'border-navy-900 text-navy-900' : 'border-transparent text-subtle hover:text-ink',
                  )}
                >
                  {label}
                  {value === 'ACTIVE' && k && <span className="tabular ml-1.5 text-subtle">{k.studentCount}</span>}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <Input aria-label="Lọc trong lớp" placeholder="Lọc theo tên, mã…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 w-52 pl-8 text-[13px]" />
              </div>
              {tab === 'ACTIVE' && !!k?.studentCount && (
                <Link href={inviteHref(base, { classId: id })} className={buttonClass('secondary', 'sm', '!h-9')}>
                  <MailPlus aria-hidden className="size-4" /> Giấy mời
                </Link>
              )}
              {tab === 'ACTIVE' && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="h-9"
                  disabled={!k?.studentCount}
                  onClick={() => downloadFile(`/classes/${id}/students/export`, `danh-sach-${k?.name}.xlsx`).catch((e) => toast.error(e.message))}
                >
                  <Download aria-hidden className="size-4" /> Xuất Excel
                </Button>
              )}
            </div>
          </div>
          <h2 id="roster" className="sr-only">
            Danh sách học sinh
          </h2>

          {roster.isPending && <ListSkeleton rows={8} />}
          {roster.isError && <ErrorState error={roster.error} onRetry={() => roster.refetch()} />}
          {roster.isSuccess && roster.data.length === 0 && tab === 'ACTIVE' && (
            <EmptyState
              title="Lớp chưa có học sinh"
              description="Nhập danh sách từ file Excel (khuyến nghị cho cả lớp) hoặc thêm từng học sinh. Hệ thống sẽ tạo mã học sinh và mật khẩu tạm để thầy/cô in phiếu phát cho các em."
              action={
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => setDialog('import')}>
                    <FileUp aria-hidden className="size-4" /> Nhập Excel
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setDialog('add')}>
                    <UserPlus aria-hidden className="size-4" /> Thêm một học sinh
                  </Button>
                </div>
              }
            />
          )}
          {roster.isSuccess && roster.data.length === 0 && tab !== 'ACTIVE' && <p className="text-muted">Chưa có học sinh nào chuyển khỏi lớp.</p>}
          {roster.isSuccess && roster.data.length > 0 && rows.length === 0 && <p className="text-muted">Không có học sinh khớp “{search}”.</p>}
          {rows.length > 0 && <RosterTable rows={rows} historical={tab !== 'ACTIVE'} onAction={(action, row) => setPending({ action, row })} />}
        </section>

        <aside className="flex flex-col gap-9 lg:col-span-3">
          <section aria-labelledby="accounts">
            <SectionRule id="accounts" title="Tài khoản học sinh" />
            {k ? (
              <>
                <Figure label="Sĩ số" value={k.studentCount} />
                <Figure label="Chưa đăng nhập lần đầu" value={k.accounts.neverLoggedIn} tone={k.accounts.neverLoggedIn ? 'warning' : undefined} />
                {k.accounts.inactive > 0 && <Figure label="Ngừng kích hoạt" value={k.accounts.inactive} tone="critical" />}
                <Button variant="secondary" size="sm" className="mt-3 w-full" disabled={!k.accounts.neverLoggedIn} onClick={() => setDialog('issue')}>
                  <KeyRound aria-hidden className="size-4" /> Phát lại phiếu tài khoản
                </Button>
                <p className="mt-2 text-[12px] leading-4 text-subtle">Cấp mật khẩu tạm mới cho các em chưa đăng nhập lần nào, rồi in phiếu.</p>
              </>
            ) : (
              <Skeleton className="h-28" />
            )}
          </section>
          {k && <TeachersPanel klass={k} canManage={isAdmin || office} />}
          {k?.description && (
            <section aria-labelledby="note">
              <SectionRule id="note" title="Ghi chú" />
              <p className="whitespace-pre-line text-[13px] text-muted">{k.description}</p>
            </section>
          )}
          <p className="text-[12px] text-subtle">
            <Badge>P2–P3</Badge> Thời khóa biểu, điểm danh và bài tập của lớp sẽ hiển thị tại đây ở các phase tiếp theo.
          </p>
        </aside>
      </div>

      {k && (
        <>
          <AddStudentDialog open={dialog === 'add'} onClose={() => setDialog(null)} classId={id} className={k.name} onResult={showEnroll} />
          <ImportStudentsDialog open={dialog === 'import'} onClose={() => setDialog(null)} classId={id} className={k.name} onResult={showEnroll} />
          <EditClassDialog open={dialog === 'edit'} onClose={() => setDialog(null)} klass={k} />
          <ConfirmDialog
            open={dialog === 'issue'}
            onClose={() => setDialog(null)}
            onConfirm={doIssue}
            loading={issue.isPending}
            title="Phát lại phiếu tài khoản?"
            description={`${k.accounts.neverLoggedIn} học sinh lớp ${k.name} chưa đăng nhập lần nào sẽ nhận mật khẩu tạm MỚI. Phiếu cũ của các em sẽ không dùng được nữa.`}
            confirmLabel="Cấp mật khẩu mới"
          />
          <TransferDialog
            student={pending?.action === 'transfer' ? { id: pending.row.studentId, fullName: pending.row.fullName } : null}
            from={{ id: k.id, name: k.name, academicYearId: k.academicYear.id, gradeLevel: k.gradeLevel }}
            onClose={() => setPending(null)}
          />
        </>
      )}

      <ConfirmDialog
        open={!!pending && pending.action !== 'transfer'}
        onClose={() => setPending(null)}
        onConfirm={confirmPending}
        loading={reset.isPending || setStatus.isPending}
        tone={pending?.action === 'deactivate' ? 'danger' : 'primary'}
        title={
          pending?.action === 'reset'
            ? 'Cấp lại mật khẩu?'
            : pending?.action === 'deactivate'
              ? 'Ngừng kích hoạt tài khoản?'
              : 'Kích hoạt lại tài khoản?'
        }
        description={
          pending &&
          (pending.action === 'reset'
            ? `${pending.row.fullName} sẽ nhận mật khẩu tạm mới và phải đổi mật khẩu khi đăng nhập. Các phiên đăng nhập hiện tại của em bị đăng xuất.`
            : pending.action === 'deactivate'
              ? `${pending.row.fullName} sẽ không đăng nhập được nữa cho tới khi được kích hoạt lại. Dữ liệu học tập vẫn được giữ nguyên.`
              : `${pending.row.fullName} sẽ đăng nhập lại được bằng mật khẩu hiện có.`)
        }
        confirmLabel={pending?.action === 'reset' ? 'Cấp mật khẩu mới' : pending?.action === 'deactivate' ? 'Ngừng kích hoạt' : 'Kích hoạt lại'}
      />

      <CredentialsSheet
        credentials={credentials}
        onClose={() => setCredentials(null)}
        extra={extraNote && <p className="mb-4 text-[13px] text-muted">{extraNote}</p>}
      />
    </div>
  );
}
