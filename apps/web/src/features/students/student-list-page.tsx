'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { MailPlus, Search, X } from 'lucide-react';
import { Button, buttonClass } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { PageHeader, Pagination, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { GENDER_LABEL, relativeTime, shortDate } from '@/lib/format';
import { useArea } from '@/lib/use-area';
import { AccountBadge } from './account-badge';
import { useStudents } from './api';
import { inviteHref } from './invite-link';

/** Tìm kiếm học sinh trong mọi lớp thầy/cô được phân công. Bộ lọc nằm trên URL để chia sẻ/quay lại được. */
export function StudentListPage() {
  const router = useRouter();
  const { base, office } = useArea();
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.get('search') ?? '';
  const classId = params.get('classId') ?? '';
  const accountStatus = (params.get('status') ?? '') as '' | 'ACTIVE' | 'INACTIVE';
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const [term, setTerm] = useState(search);
  // Giữ lựa chọn khi lật trang hoặc đổi bộ lọc
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => setTerm(search), [search]);

  const setParam = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    router.replace(`${pathname}?${next.toString()}`);
  };

  // Tìm theo gõ phím, trễ 300ms
  useEffect(() => {
    if (term === search) return;
    const t = setTimeout(() => setParam({ search: term.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const classes = useClasses();
  const q = useStudents({ page, search: search || undefined, classId: classId || undefined, accountStatus: accountStatus || undefined });

  return (
    <div>
      <PageHeader eyebrow="Học sinh" title="Học sinh các lớp" description={office ? 'Tra cứu theo họ tên hoặc mã học sinh trong cả trường.' : 'Tra cứu nhanh theo họ tên hoặc mã học sinh trong các lớp thầy đang dạy.'}
        actions={
          <Link href={inviteHref(base, { classId })} className={buttonClass('secondary')}>
            <MailPlus aria-hidden className="size-4" /> Giấy mời phụ huynh
          </Link>
        }
      />

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm học sinh" placeholder="Họ tên hoặc mã học sinh" value={term} onChange={(e) => setTerm(e.target.value)} className="pl-8" />
        </div>
        <Select aria-label="Lọc theo lớp" value={classId} onChange={(e) => setParam({ classId: e.target.value })} className="w-40">
          <option value="">Tất cả lớp</option>
          {classes.data?.items.map((c) => (
            <option key={c.id} value={c.id}>
              Lớp {c.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Lọc theo tài khoản" value={accountStatus} onChange={(e) => setParam({ status: e.target.value })} className="w-48">
          <option value="">Mọi trạng thái tài khoản</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="INACTIVE">Ngừng kích hoạt</option>
        </Select>
      </div>

      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.items.length === 0 && (
          <EmptyState
            title={search || classId || accountStatus ? 'Không tìm thấy học sinh phù hợp' : 'Chưa có học sinh nào'}
            description={search || classId || accountStatus ? 'Thử bỏ bớt bộ lọc hoặc kiểm tra lại chính tả.' : 'Học sinh xuất hiện ở đây sau khi được thêm vào lớp.'}
            action={
              !(search || classId || accountStatus) && (
                <Link href={`${base}/classes`} className="text-[13px] font-medium text-navy-700 hover:underline">
                  Đi đến Lớp học →
                </Link>
              )
            }
          />
        )}
        {picked.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-navy-300 bg-navy-100/50 px-3 py-2 text-sm">
            <span className="mr-auto">Đã chọn {picked.length} em</span>
            <Link href={inviteHref(base, { ids: picked })} className={buttonClass('primary', 'sm')}>
              <MailPlus aria-hidden className="size-4" /> Làm giấy mời phụ huynh
            </Link>
            <Button variant="ghost" size="sm" onClick={() => setPicked([])}>
              <X aria-hidden className="size-4" /> Bỏ chọn
            </Button>
          </div>
        )}
        {q.isSuccess && q.data.items.length > 0 && (
          <>
            <Table grid className={q.isFetching ? 'opacity-60 transition-opacity' : undefined}>
              <thead>
                <tr>
                  <Th className="w-10" align="center">
                    <input
                      type="checkbox"
                      aria-label="Chọn cả trang"
                      checked={q.data.items.every((s) => picked.includes(s.id))}
                      onChange={(e) => {
                        const ids = q.data.items.map((s) => s.id);
                        setPicked((v) => (e.target.checked ? [...new Set([...v, ...ids])].slice(0, 100) : v.filter((x) => !ids.includes(x))));
                      }}
                      className="size-4 accent-navy-900"
                    />
                  </Th>
                  <Th className="w-12" align="center">
                    STT
                  </Th>
                  <Th>Mã học sinh</Th>
                  <Th>Họ và tên</Th>
                  <Th>Lớp</Th>
                  <Th>Ngày sinh</Th>
                  <Th>Giới tính</Th>
                  <Th>Tài khoản</Th>
                  <Th>Đăng nhập gần nhất</Th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((s, i) => (
                  <tr key={s.id} className="hover:bg-ivory-100/60">
                    <Td align="center">
                      <input type="checkbox" aria-label={`Chọn ${s.fullName}`} checked={picked.includes(s.id)} onChange={() => setPicked((v) => (v.includes(s.id) ? v.filter((x) => x !== s.id) : [...v, s.id].slice(0, 100)))} className="size-4 accent-navy-900" />
                    </Td>
                    <Td align="center" className="tabular text-muted">
                      {(q.data.meta.page - 1) * 25 + i + 1}
                    </Td>
                    <Td className="tabular font-mono text-[12.5px] tracking-wide text-muted">{s.studentCode}</Td>
                    <Td>
                      <Link href={`${base}/students/${s.id}`} className="font-medium hover:text-navy-700 hover:underline">
                        {s.fullName}
                      </Link>
                    </Td>
                    <Td className="text-muted">{s.classes.map((c) => c.name).join(', ') || '—'}</Td>
                    <Td className="tabular text-muted">{shortDate(s.dateOfBirth)}</Td>
                    <Td className="text-muted">{s.gender ? GENDER_LABEL[s.gender] : '—'}</Td>
                    <Td>
                      <AccountBadge status={s.accountStatus} lastLoginAt={s.lastLoginAt} mustChangePassword={s.mustChangePassword} />
                    </Td>
                    <Td className="text-[13px] text-subtle">
                      <span suppressHydrationWarning>{relativeTime(s.lastLoginAt)}</span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={q.data.meta.page} totalPages={q.data.meta.totalPages} total={q.data.meta.total} onChange={(p) => setParam({ page: String(p) })} />
          </>
        )}
      </div>
    </div>
  );
}
