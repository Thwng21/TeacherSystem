'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Phone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { type LessonState, type OfficeDay, useOfficeDay } from './api';

const STATE: Record<LessonState, { label: string; tone: 'critical' | 'warning' | 'positive' | 'neutral' }> = {
  MISSING: { label: 'Chưa điểm danh', tone: 'critical' },
  OPEN: { label: 'Đang điểm danh', tone: 'warning' },
  DONE: { label: 'Đã điểm danh', tone: 'positive' },
  UPCOMING: { label: 'Chưa tới giờ', tone: 'neutral' },
  OFF: { label: 'Nghỉ tiết', tone: 'warning' },
};

function Call({ phone, name }: { phone: string; name: string }) {
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={`Gọi ${name}, ${phone}`} className="tabular inline-flex items-center gap-1 whitespace-nowrap font-medium text-navy-700 hover:underline">
      <Phone aria-hidden className="size-3.5" /> {phone}
    </a>
  );
}

type Filter = LessonState | 'ALL';

/** Giáo vụ mở đầu ngày: tiết nào chưa điểm danh, em nào vắng, gọi ai. */
export function OfficeDayPage() {
  const [date, setDate] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const q = useOfficeDay(date);
  const d = q.data;

  return (
    <div>
      <PageHeader
        eyebrow="Giáo vụ"
        title={!d || d.date === d.today ? 'Hôm nay' : `Ngày ${d.date.split('-').reverse().join('/')}`}
        description="Tiết nào chưa điểm danh, em nào vắng và số gọi cho phụ huynh. Trang tự cập nhật mỗi phút."
        actions={<Input type="date" aria-label="Chọn ngày" value={date || d?.date || ''} onChange={(e) => setDate(e.target.value)} className="w-44" />}
      />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={8} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {d && <Day d={d} filter={filter} onFilter={setFilter} />}
      </div>
    </div>
  );
}

function Day({ d, filter, onFilter }: { d: OfficeDay; filter: Filter; onFilter: (f: Filter) => void }) {
  const count = (s: LessonState) => d.lessons.filter((l) => l.state === s).length;
  const tiles: { key: Filter; label: string; value: number; tone?: string }[] = [
    { key: 'ALL', label: 'Tất cả tiết', value: d.lessons.length },
    { key: 'MISSING', label: 'Chưa điểm danh', value: count('MISSING'), tone: 'text-critical' },
    { key: 'DONE', label: 'Đã điểm danh', value: count('DONE') + count('OPEN'), tone: 'text-positive' },
    { key: 'OFF', label: 'Nghỉ tiết', value: count('OFF'), tone: 'text-warning' },
  ];
  const lessons = d.lessons.filter((l) => filter === 'ALL' || l.state === filter || (filter === 'DONE' && l.state === 'OPEN'));

  return (
    <div className="space-y-10">
      <section aria-labelledby="absent">
        <SectionRule
          id="absent"
          title={`Học sinh vắng (${d.absences.length})`}
          aside={
            <Link href="/office/leaves" className="text-navy-700 hover:underline">
              {d.leaves ? `${d.leaves} em có đơn xin nghỉ` : 'Ghi đơn xin nghỉ'}
            </Link>
          }
        />
        {d.absences.length === 0 ? (
          <p className="text-muted">Chưa ghi nhận em nào vắng.</p>
        ) : (
          <Table grid>
            <thead>
              <tr>
                <Th className="w-12" align="center">
                  STT
                </Th>
                <Th>Họ và tên</Th>
                <Th>Lớp</Th>
                <Th>Tiết vắng</Th>
                <Th>Lý do</Th>
                <Th>Phụ huynh</Th>
              </tr>
            </thead>
            <tbody>
              {d.absences.map((a, i) => {
                const phones = a.guardians.filter((g) => g.phone);
                return (
                  <tr key={`${a.classId}-${a.studentId}`}>
                    <Td align="center" className="tabular text-muted">
                      {i + 1}
                    </Td>
                    <Td>
                      <Link href={`/office/students/${a.studentId}`} className="font-medium hover:text-navy-700 hover:underline">
                        {a.fullName}
                      </Link>
                    </Td>
                    <Td>{a.className}</Td>
                    <Td className="tabular">{a.periods.length ? a.periods.join(', ') : 'Cả buổi'}</Td>
                    <Td>
                      <Badge tone={a.unexcused ? 'critical' : 'neutral'}>{a.unexcused ? 'Không phép' : 'Có phép'}</Badge>
                      {(a.note || a.leave) && <span className="mt-1 block text-[13px] text-muted">{a.note || a.leave}</span>}
                      {a.leave && a.unexcused && <span className="mt-1 block text-[13px] text-warning">Đã có đơn, chờ giáo viên sửa lại</span>}
                    </Td>
                    <Td>
                      {phones.length ? (
                        <ul className="space-y-1">
                          {phones.map((g, k) => (
                            <li key={k} className="flex flex-wrap items-center gap-x-2 text-[13px]">
                              <span>{[g.relation, g.name].filter(Boolean).join(' ') || 'Phụ huynh'}</span>
                              <Call phone={g.phone} name={g.name || g.relation || 'phụ huynh'} />
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <Link href={`/office/students/${a.studentId}`} className="text-[13px] text-navy-700 hover:underline">
                          Chưa có số, bấm để thêm
                        </Link>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </section>

      <section aria-labelledby="lessons">
        <SectionRule id="lessons" title="Các tiết trong ngày" />
        {d.lessons.length === 0 ? (
          <EmptyState title="Không có tiết nào trong ngày này" description="Các tiết hiện ở đây khi giáo viên đã nhập thời khóa biểu." />
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {tiles.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={filter === t.key}
                  onClick={() => onFilter(t.key)}
                  className={cn('rounded-md border bg-white px-4 py-3 text-left', filter === t.key ? 'border-navy-900 ring-1 ring-navy-900' : 'border-ivory-300 hover:border-navy-300')}
                >
                  <span className={cn('tabular block text-2xl font-semibold', t.value ? (t.tone ?? 'text-navy-900') : 'text-subtle')}>{t.value}</span>
                  <span className="text-[13px] text-muted">{t.label}</span>
                </button>
              ))}
            </div>
            {lessons.length === 0 ? (
              <p className="text-muted">Không có tiết nào thuộc nhóm này.</p>
            ) : (
              <Table grid>
                <thead>
                  <tr>
                    <Th align="center">Tiết</Th>
                    <Th>Giờ</Th>
                    <Th>Lớp</Th>
                    <Th>Môn</Th>
                    <Th>Phòng</Th>
                    <Th>Giáo viên</Th>
                    <Th>Điểm danh</Th>
                  </tr>
                </thead>
                <tbody>
                  {lessons.map((l) => (
                    <tr key={l.id}>
                      <Td align="center" className="tabular">
                        {l.period}
                      </Td>
                      <Td className="tabular whitespace-nowrap text-muted">
                        {l.startTime} – {l.endTime}
                      </Td>
                      <Td>
                        <Link href={`/office/classes/${l.classId}`} className="font-medium hover:text-navy-700 hover:underline">
                          {l.className}
                        </Link>
                      </Td>
                      <Td>{l.subject}</Td>
                      <Td className="text-muted">{l.room ?? '—'}</Td>
                      <Td>
                        <span className={cn('block', l.cover !== null && 'text-subtle line-through')}>{l.teacher}</span>
                        {l.cover !== null && <span className="block font-medium">{l.cover ? `${l.cover} dạy thay` : 'Lớp tự học'}</span>}
                        {l.state === 'MISSING' && l.teacherPhone && (
                          <span className="text-[13px]">
                            <Call phone={l.teacherPhone} name={l.cover || l.teacher} />
                          </span>
                        )}
                      </Td>
                      <Td>
                        <Badge tone={STATE[l.state].tone}>{STATE[l.state].label}</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </>
        )}
      </section>
    </div>
  );
}
