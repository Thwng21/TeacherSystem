'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useSession } from '@/features/auth/session-store';
import type { ClassItem } from '@/types/api';
import { useArea } from '@/lib/use-area';
import { useAcademicYears, useClasses } from './api';
import { CreateClassDialog } from './create-class-dialog';

/** Danh sách lớp dạng "sổ đăng ký": nhóm theo khối, mỗi lớp một dòng. */
export function ClassListPage() {
  const router = useRouter();
  const { base, office } = useArea();
  const isAdmin = useSession((s) => s.user?.roles.includes('SYSTEM_ADMIN'));
  const years = useAcademicYears();
  const currentYear = years.data?.find((y) => y.isCurrent) ?? years.data?.[0];
  const [yearId, setYearId] = useState<string>('');
  const activeYearId = yearId || currentYear?.id;
  const classes = useClasses({ academicYearId: activeYearId });
  const [creating, setCreating] = useState(false);

  const byGrade = useMemo(() => {
    const map = new Map<number, ClassItem[]>();
    for (const c of classes.data?.items ?? []) map.set(c.gradeLevel, [...(map.get(c.gradeLevel) ?? []), c]);
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [classes.data]);

  const noYear = years.isSuccess && years.data.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Lớp học"
        title={office ? 'Các lớp trong trường' : 'Các lớp thầy đang dạy'}
        description="Mỗi lớp gồm danh sách học sinh, tài khoản đăng nhập và lịch sử học tập theo năm học."
        actions={
          <>
            {years.data && years.data.length > 1 && (
              <Select aria-label="Năm học" value={activeYearId ?? ''} onChange={(e) => setYearId(e.target.value)} className="h-10 w-44">
                {years.data.map((y) => (
                  <option key={y.id} value={y.id}>
                    Năm học {y.name}
                  </option>
                ))}
              </Select>
            )}
            {!office && (
              <Button onClick={() => setCreating(true)} disabled={!years.data?.length}>
                <Plus aria-hidden className="size-4" /> Tạo lớp
              </Button>
            )}
          </>
        }
      />

      <div className="mt-6">
        {years.isError && <ErrorState error={years.error} onRetry={() => years.refetch()} />}
        {noYear && (
          <EmptyState
            title="Chưa có năm học nào"
            description={isAdmin ? 'Tạo năm học trước, sau đó tạo lớp.' : 'Cần quản trị viên tạo năm học trước khi tạo lớp.'}
            action={
              isAdmin && (
                <Link href="/admin/academic-years" className="text-[13px] font-medium text-navy-700 hover:underline">
                  Đi đến Năm học →
                </Link>
              )
            }
          />
        )}
        {classes.isError && <ErrorState error={classes.error} onRetry={() => classes.refetch()} />}
        {(years.isPending || (classes.isPending && !!activeYearId)) && <ListSkeleton rows={6} />}

        {classes.isSuccess && byGrade.length === 0 && (
          <EmptyState
            title="Chưa có lớp nào trong năm học này"
            description={office ? 'Lớp hiện ở đây sau khi giáo viên hoặc quản trị tạo.' : 'Tạo lớp đầu tiên, sau đó nhập danh sách học sinh từ file Excel.'}
            action={
              !office && (
                <Button size="sm" onClick={() => setCreating(true)}>
                  <Plus aria-hidden className="size-4" /> Tạo lớp
                </Button>
              )
            }
          />
        )}

        {byGrade.map(([grade, list]) => (
          <section key={grade} aria-labelledby={`grade-${grade}`} className="mb-8 grid gap-x-8 md:grid-cols-[120px_1fr]">
            <h2 id={`grade-${grade}`} className="mb-2 border-b border-navy-900 pb-1 font-serif text-[20px] font-semibold text-navy-900 md:mb-0 md:border-b-0 md:border-r md:pb-0 md:pr-4 md:text-right">
              Khối {grade}
            </h2>
            <ul className="border-t border-ivory-300 md:border-t-0">
              {list.map((c) => (
                <li key={c.id} className="border-b border-ivory-200">
                  <Link
                    href={`${base}/classes/${c.id}`}
                    className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-1 py-3.5 hover:bg-ivory-100/70 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_120px_100px]"
                  >
                    <span className="min-w-0">
                      <span className="block break-words font-serif text-[20px] font-semibold leading-7 text-navy-900 group-hover:underline">{c.name}</span>
                      <span className="mt-0.5 inline-block rounded-full bg-sky-100 px-2 text-[11px] font-semibold text-sky-600">{c.term?.name ?? 'Cả năm học'}</span>
                    </span>
                    <span className="col-span-2 row-start-2 min-w-0 text-[13px] text-muted sm:col-span-1 sm:row-start-auto">
                      <span className="block truncate">{c.teachers.map((t) => t.name).join(', ') || 'Chưa phân công giáo viên'}</span>
                      {c.room && <span className="block truncate text-subtle">{c.room}</span>}
                    </span>
                    <span className="tabular col-start-2 row-start-1 whitespace-nowrap text-right text-ink sm:col-start-auto">
                      {c.studentCount}
                      <span className="text-[13px] text-subtle"> học sinh</span>
                    </span>
                    <span className="hidden text-right font-mono text-[12px] tracking-wider text-subtle sm:block" title="Mã lớp">
                      {c.code}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <CreateClassDialog
        open={creating}
        onClose={() => setCreating(false)}
        years={years.data ?? []}
        defaultYearId={activeYearId}
        onCreated={(id) => router.push(`${base}/classes/${id}`)}
      />
    </div>
  );
}
