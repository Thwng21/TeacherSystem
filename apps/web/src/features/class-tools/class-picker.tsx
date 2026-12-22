'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';

const KEY = 'tos-last-class';
const recall = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** Lớp đang làm việc: lấy từ ?class=, không có thì lớp dùng gần nhất, cuối cùng là lớp đầu tiên. */
export function useClassParam() {
  const q = useClasses();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const classes = useMemo(() => {
    const all = q.data?.items ?? [];
    const current = all.filter((c) => c.academicYear.isCurrent);
    return current.length ? current : all;
  }, [q.data]);
  const want = params.get('class');
  const klass = classes.find((c) => c.id === want) ?? (q.data ? (classes.find((c) => c.id === recall()) ?? classes[0]) : undefined) ?? null;
  const id = klass?.id;
  useEffect(() => {
    if (!id) return;
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* trình duyệt chặn lưu: chỉ mất phần nhớ lớp */
    }
  }, [id]);
  const pick = (next: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.set('class', next);
    router.replace(`${path}?${sp.toString()}`, { scroll: false });
  };
  return { query: q, classes, klass, pick };
}

export function ClassSelect({ classes, value, onChange, className }: { classes: { id: string; name: string; studentCount: number }[]; value: string | null; onChange: (id: string) => void; className?: string }) {
  return (
    <Select aria-label="Chọn lớp" value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={className ?? '!w-auto min-w-40 font-medium'}>
      {classes.map((c) => (
        <option key={c.id} value={c.id}>
          Lớp {c.name} ({c.studentCount} em)
        </option>
      ))}
    </Select>
  );
}

/** Trạng thái chờ / lỗi / chưa có lớp, dùng chung cho các trang theo lớp. Trả null khi đã sẵn sàng. */
export function ClassGate({ state }: { state: ReturnType<typeof useClassParam> }) {
  const { query, classes } = state;
  if (query.isError) return <ErrorState className="mt-6" error={query.error} onRetry={() => query.refetch()} />;
  if (query.isPending) return <ListSkeleton rows={6} />;
  if (!classes.length)
    return (
      <EmptyState
        className="mt-8"
        icon={<GraduationCap aria-hidden />}
        title="Thầy cô chưa có lớp nào"
        description="Tạo lớp và thêm học sinh trước, rồi quay lại trang này."
        action={
          <Link href="/teacher/classes" className={buttonClass('primary', 'sm')}>
            Tới trang Lớp học
          </Link>
        }
      />
    );
  return null;
}
