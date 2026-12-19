'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, Info, NotebookTabs } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useGradebook } from './api';
import { errMsg, fmtScore, KindBadge, scoreTone } from './shared-ui';

export function GradebookPage() {
  const classes = useClasses();
  const list = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string | null>(null);
  const classId = picked ?? list[0]?.id ?? null;
  const q = useGradebook(classId);
  const gb = q.data;

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/assignments" className="hover:underline">
            Bài tập và kiểm tra
          </Link>
        }
        title="Sổ điểm lớp"
        description="Gom điểm mọi bài kiểm tra giấy, bài trực tuyến và bài thực hành của lớp. ĐTB tính theo Thông tư 22 khi có đủ điểm thường xuyên, giữa kỳ và cuối kỳ."
        actions={
          <>
            <Select aria-label="Chọn lớp" className="w-48" value={classId ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={!gb}
              onClick={() => gb && downloadFile(`/assignments/gradebook/export?classId=${gb.class.id}`, `So_diem_${gb.class.name}.xlsx`).catch((e) => toast.error(errMsg(e, 'Không tải được')))}
            >
              <Download aria-hidden className="size-4" /> Xuất Excel
            </Button>
          </>
        }
      />

      <div className="mt-6">
        {classes.isPending && <ListSkeleton rows={6} />}
        {classes.isSuccess && !list.length && <EmptyState icon={<NotebookTabs aria-hidden />} title="Chưa có lớp nào trong năm học hiện tại" />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {classId && q.isPending && <ListSkeleton rows={8} />}
        {gb && gb.columns.length === 0 && (
          <EmptyState
            icon={<NotebookTabs aria-hidden />}
            title={`Lớp ${gb.class.name} chưa có bài nào có điểm`}
            description="Tạo bài kiểm tra trên giấy hoặc bài trực tuyến rồi giao cho lớp — cột điểm sẽ xuất hiện ở đây."
          />
        )}
        {gb && gb.columns.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-sm border border-ivory-300 bg-white">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="bg-ivory-100">
                    <th scope="col" className="sticky left-0 z-10 min-w-[180px] border-b border-r border-ivory-300 bg-ivory-100 px-3 py-2 text-left font-semibold">
                      Học sinh
                    </th>
                    {gb.columns.map((c) => (
                      <th key={c.assignmentClassId} scope="col" className="min-w-[96px] max-w-[160px] border-b border-ivory-300 px-2 py-2 text-center align-bottom font-medium">
                        <Link
                          href={c.mode === 'PRACTICE' && c.practiceId ? `/teacher/scratch/${c.practiceId}` : `/teacher/assignments/${c.id}`}
                          className="line-clamp-2 text-[12.5px] leading-4 hover:underline"
                          title={c.title}
                        >
                          {c.title}
                        </Link>
                        <span className="mt-1 flex justify-center gap-1">
                          <KindBadge kind={c.kind} className="!text-[10.5px]" />
                          {c.totalPoints !== 10 && <span className="text-[10.5px] text-subtle">/{c.totalPoints}</span>}
                        </span>
                      </th>
                    ))}
                    <th scope="col" className="min-w-[80px] border-b border-l border-ivory-300 bg-sun-100 px-2 py-2 text-center font-semibold">
                      ĐTB
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {gb.rows.map((r, i) => (
                    <tr key={r.studentId} className="hover:bg-ivory-50">
                      <th scope="row" className="sticky left-0 z-10 border-b border-r border-ivory-200 bg-white px-3 py-2 text-left font-normal">
                        <span className="mr-2 tabular text-[12px] text-subtle">{r.studentNumber ?? i + 1}</span>
                        <span className="font-medium">{r.fullName}</span>
                      </th>
                      {r.scores.map((s, j) => (
                        <td key={j} className={cn('border-b border-ivory-200 px-2 py-2 text-center tabular font-semibold', scoreTone(s.score, gb.columns[j].totalPoints))}>
                          {s.assigned === false && s.score === null ? (
                            <span className="text-[11px] font-normal text-subtle" title="Bài này giao riêng cho một số em, không giao cho em này">
                              không giao
                            </span>
                          ) : s.score !== null ? (
                            <span title={s.published ? 'Đã trả bài' : 'Chưa trả bài'}>
                              {fmtScore(s.score)}
                              {!s.published && <sup className="ml-0.5 text-[9px] text-subtle">•</sup>}
                            </span>
                          ) : s.absent ? (
                            <span className="text-[12px] font-medium text-coral-600">Vắng</span>
                          ) : (
                            <span className="text-subtle">·</span>
                          )}
                        </td>
                      ))}
                      <td className={cn('border-b border-l border-ivory-200 bg-sun-100/40 px-2 py-2 text-center font-serif text-[15px] font-bold tabular', scoreTone(r.average.value))}>
                        {r.average.value !== null ? (
                          <span title={r.average.complete ? 'Theo TT22' : 'Trung bình tạm (chưa đủ TX/GK/CK)'}>
                            {fmtScore(r.average.value)}
                            {!r.average.complete && <span className="text-[11px] text-subtle">*</span>}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-ivory-100 text-[12.5px] italic">
                    <th scope="row" className="sticky left-0 border-r border-ivory-300 bg-ivory-100 px-3 py-2 text-left font-medium">
                      Trung bình lớp
                    </th>
                    {gb.columnAverages.map((v, j) => (
                      <td key={j} className="px-2 py-2 text-center tabular">
                        {fmtScore(v)}
                      </td>
                    ))}
                    <td className="border-l border-ivory-300" />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[12px] text-muted">
              <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span>
                <sup>•</sup> điểm chưa trả cho học sinh. <span className="font-semibold">*</span> trung bình tạm khi chưa có đủ điểm thường xuyên, giữa kỳ và cuối kỳ. ĐTB = (Tổng ĐĐGtx + 2×ĐĐGgk +
                3×ĐĐGck) / (số ĐĐGtx + 5), điểm quy về thang 10.
              </span>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
