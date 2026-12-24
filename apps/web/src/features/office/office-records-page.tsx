'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { type RegisterStudent, useOfficeRegister } from './api';

const CHECKS: { key: string; label: string; missing: (s: RegisterStudent) => boolean }[] = [
  { key: 'phone', label: 'Số phụ huynh', missing: (s) => !s.hasPhone },
  { key: 'dob', label: 'Ngày sinh', missing: (s) => !s.dateOfBirth },
  { key: 'gender', label: 'Giới tính', missing: (s) => !s.gender },
  { key: 'address', label: 'Địa chỉ', missing: (s) => !s.address },
];
const PAGE = 100;

/** Rà hồ sơ học sinh: em nào còn thiếu gì, lớp nào thiếu nhiều. */
export function OfficeRecordsPage() {
  const q = useOfficeRegister();
  const [check, setCheck] = useState('any');
  const [classId, setClassId] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const all = q.data?.students ?? [];
  const classes = [...new Map(all.map((s) => [s.classId, s.className])).entries()];
  const scoped = all.filter((s) => !classId || s.classId === classId);
  const active = CHECKS.find((c) => c.key === check);
  const rows = scoped.filter((s) => (active ? active.missing(s) : CHECKS.some((c) => c.missing(s))));
  const pick = (k: string) => {
    setCheck(k);
    setLimit(PAGE);
  };
  const tiles = [{ key: 'any', label: 'Hồ sơ còn thiếu', n: scoped.filter((s) => CHECKS.some((c) => c.missing(s))).length }, ...CHECKS.map((c) => ({ key: c.key, label: `Thiếu ${c.label.toLowerCase()}`, n: scoped.filter(c.missing).length }))];

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Kiểm tra hồ sơ"
        description={q.data ? `${new Set(all.map((s) => s.id)).size} học sinh đang học${q.data.year ? ` năm học ${q.data.year}` : ''}. Bấm vào tên để bổ sung.` : 'Em nào còn thiếu thông tin.'}
        actions={
          <Button onClick={() => downloadFile('/office/register/export', 'hoc-sinh-toan-truong.xlsx').catch((e: Error) => toast.error(e.message))} disabled={!all.length}>
            <Download aria-hidden className="size-4" /> Xuất danh sách toàn trường
          </Button>
        }
      />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data && all.length === 0 && <EmptyState title="Chưa có học sinh nào trong năm học hiện hành" description="Vào Lớp học, tạo lớp rồi nhập danh sách từ Excel." />}
        {all.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {tiles.map((t) => (
                <button key={t.key} type="button" aria-pressed={check === t.key} onClick={() => pick(t.key)} className={cn('rounded-md border bg-white px-4 py-3 text-left', check === t.key ? 'border-navy-900 ring-1 ring-navy-900' : 'border-ivory-300 hover:border-navy-300')}>
                  <span className={cn('tabular block text-2xl font-semibold', t.n ? 'text-critical' : 'text-positive')}>{t.n}</span>
                  <span className="text-[13px] text-muted">{t.label}</span>
                </button>
              ))}
            </div>
            <Select aria-label="Lớp" value={classId} onChange={(e) => (setClassId(e.target.value), setLimit(PAGE))} className="my-4 !w-48">
              <option value="">Tất cả lớp</option>
              {classes.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
            {rows.length === 0 ? (
              <p className="text-muted">Không còn em nào thiếu mục này.</p>
            ) : (
              <Table grid>
                <thead>
                  <tr>
                    <Th align="center" className="w-12">
                      STT
                    </Th>
                    <Th>Mã học sinh</Th>
                    <Th>Họ và tên</Th>
                    <Th>Lớp</Th>
                    <Th>Còn thiếu</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, limit).map((s, i) => (
                    <tr key={`${s.classId}-${s.id}`}>
                      <Td align="center" className="tabular text-muted">
                        {i + 1}
                      </Td>
                      <Td className="font-mono text-[12.5px] text-muted">{s.studentCode}</Td>
                      <Td>
                        <Link href={`/office/students/${s.id}`} className="font-medium hover:text-navy-700 hover:underline">
                          {s.fullName}
                        </Link>
                      </Td>
                      <Td>{s.className}</Td>
                      <Td>
                        <span className="flex flex-wrap gap-1">
                          {CHECKS.filter((c) => c.missing(s)).map((c) => (
                            <Badge key={c.key} tone="warning">
                              {c.label}
                            </Badge>
                          ))}
                        </span>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {rows.length > limit && (
              <Button variant="secondary" className="mt-4" onClick={() => setLimit(limit + PAGE)}>
                Xem thêm ({rows.length - limit} em)
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
