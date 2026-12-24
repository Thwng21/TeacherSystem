'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { downloadFile } from '@/lib/api-client';
import { useOfficeAbsences } from './api';
import { addDays, mondayOf, todayVN } from './office-lib';

const PRESETS = [
  { label: 'Tuần này', from: () => mondayOf(todayVN()) },
  { label: 'Tháng này', from: () => `${todayVN().slice(0, 8)}01` },
  { label: '30 ngày qua', from: () => addDays(todayVN(), -29) },
];

export function OfficeAbsencesPage() {
  const [range, setRange] = useState(() => ({ from: PRESETS[1].from(), to: todayVN() }));
  const [classId, setClassId] = useState('');
  const [min, setMin] = useState(1);
  const classes = useClasses();
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const query = { ...range, classId: classId || undefined };
  const q = useOfficeAbsences(valid ? query : { from: '', to: '' });
  const rows = q.data?.students.filter((s) => (min === 0 ? true : s.unexcused + s.excused >= min)) ?? [];

  const save = () =>
    downloadFile(`/office/absences/export?${new URLSearchParams({ ...range, ...(classId ? { classId } : {}) })}`, `chuyen-can-${range.from}-${range.to}.xlsx`).catch((e: Error) => toast.error(e.message));

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title="Chuyên cần"
        description="Tổng hợp từ các buổi giáo viên đã điểm danh."
        actions={
          <Button onClick={save} disabled={!valid || !q.data?.classes.length}>
            <Download aria-hidden className="size-4" /> Xuất Excel
          </Button>
        }
      />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <Field label="Từ ngày">{(p) => <Input {...p} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />}</Field>
        <Field label="Đến ngày">{(p) => <Input {...p} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />}</Field>
        <Field label="Lớp">
          {(p) => (
            <Select {...p} value={classId} onChange={(e) => setClassId(e.target.value)} className="!w-40">
              <option value="">Tất cả lớp</option>
              {classes.data?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Số tiết vắng">
          {(p) => (
            <Select {...p} value={min} onChange={(e) => setMin(Number(e.target.value))} className="!w-44">
              <option value={0}>Kể cả chỉ đi muộn</option>
              {[1, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  Từ {n} tiết
                </option>
              ))}
            </Select>
          )}
        </Field>
        <span className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.label} variant="secondary" size="sm" className="!h-10" onClick={() => setRange({ from: p.from(), to: todayVN() })}>
              {p.label}
            </Button>
          ))}
        </span>
      </div>

      <div className="mt-8 space-y-10">
        {!valid && <p className="text-critical">Ngày kết thúc phải sau ngày bắt đầu.</p>}
        {valid && q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {valid && q.data && (
          <>
            <section aria-labelledby="by-student">
              <SectionRule id="by-student" title={`Theo học sinh (${rows.length})`} />
              {rows.length === 0 ? (
                <p className="text-muted">Không có em nào trong khoảng này.</p>
              ) : (
                <Table grid>
                  <thead>
                    <tr>
                      <Th align="center" className="w-12">
                        STT
                      </Th>
                      <Th>Họ và tên</Th>
                      <Th>Lớp</Th>
                      <Th align="center">Vắng không phép</Th>
                      <Th align="center">Vắng có phép</Th>
                      <Th align="center">Số ngày vắng</Th>
                      <Th align="center">Đi muộn</Th>
                      <Th>Phụ huynh</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s, i) => (
                      <tr key={`${s.classId}-${s.studentId}`}>
                        <Td align="center" className="tabular text-muted">
                          {i + 1}
                        </Td>
                        <Td>
                          <Link href={`/office/students/${s.studentId}`} className="font-medium hover:text-navy-700 hover:underline">
                            {s.fullName}
                          </Link>
                        </Td>
                        <Td>{s.className}</Td>
                        <Td align="center" className={s.unexcused ? 'tabular font-semibold text-critical' : 'tabular text-subtle'}>
                          {s.unexcused}
                        </Td>
                        <Td align="center" className="tabular">
                          {s.excused}
                        </Td>
                        <Td align="center" className="tabular">
                          {s.days}
                        </Td>
                        <Td align="center" className="tabular">
                          {s.late}
                        </Td>
                        <Td className="text-[13px]">
                          {s.guardian ? (
                            <>
                              <span className="block">{s.guardian.name || 'Phụ huynh'}</span>
                              <a href={`tel:${s.guardian.phone}`} className="tabular inline-flex items-center gap-1 text-navy-700 hover:underline">
                                <Phone aria-hidden className="size-3.5" /> {s.guardian.phone}
                              </a>
                            </>
                          ) : (
                            <span className="text-subtle">Chưa có số</span>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </section>
            <section aria-labelledby="by-class">
              <SectionRule id="by-class" title="Theo lớp" />
              {q.data.classes.length === 0 ? (
                <p className="text-muted">Chưa có lớp nào điểm danh trong khoảng này.</p>
              ) : (
                <Table grid>
                  <thead>
                    <tr>
                      <Th>Lớp</Th>
                      <Th align="center">Số buổi điểm danh</Th>
                      <Th align="center">Lượt vắng</Th>
                      <Th align="center">Tỉ lệ đi học</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.classes.map((c) => (
                      <tr key={c.classId}>
                        <Td>
                          <Link href={`/office/classes/${c.classId}`} className="font-medium hover:underline">
                            {c.className}
                          </Link>
                        </Td>
                        <Td align="center" className="tabular">
                          {c.sessions}
                        </Td>
                        <Td align="center" className="tabular">
                          {c.absent}
                        </Td>
                        <Td align="center" className="tabular">
                          {c.marked ? `${((1 - c.absent / c.marked) * 100).toFixed(1).replace('.', ',')}%` : '—'}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
