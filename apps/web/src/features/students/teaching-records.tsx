'use client';

import Link from 'next/link';
import { SectionRule } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useStudentConduct } from '@/features/conduct/api';
import { BadgeIcon, pointTone, RecordList, signed } from '@/features/conduct/conduct-parts';
import { useStudentNotes } from '@/features/journal/api';
import { dmy } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';

/** Ghi chú trong nhật ký tiết dạy và điểm nề nếp của một học sinh. */
export function StudentTeachingRecords({ studentId }: { studentId: string }) {
  const notes = useStudentNotes(studentId);
  const conduct = useStudentConduct(studentId);
  return (
    <div className="mt-10 space-y-9">
      <section>
        <SectionRule title="Ghi chú trong tiết dạy" />
        {notes.isError && <ErrorState error={notes.error} onRetry={() => notes.refetch()} />}
        {notes.isPending && <ListSkeleton rows={2} />}
        {notes.data &&
          (notes.data.length ? (
            <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
              {notes.data.map((n) => (
                <li key={n.entryId} className="px-4 py-2.5">
                  <Link href={`/teacher/journal?entry=${n.entryId}`} className="tabular text-[12.5px] font-medium text-navy-700 hover:underline">
                    {dmy(n.date)}, tiết {n.period}, lớp {n.className}
                  </Link>
                  <p className="break-words">{n.note}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13.5px] text-muted">Chưa có ghi chú. Thầy cô thêm ở mục “Học sinh cần lưu ý” khi ghi nhật ký tiết dạy.</p>
          ))}
      </section>
      <section>
        <SectionRule title="Nề nếp" aside={conduct.data && <b className={cn('tabular text-[15px]', pointTone(conduct.data.total))}>{signed(conduct.data.total)} điểm</b>} />
        {conduct.isError && <ErrorState error={conduct.error} onRetry={() => conduct.refetch()} />}
        {conduct.isPending && <ListSkeleton rows={2} />}
        {conduct.data && (
          <>
            {conduct.data.badges.some((b) => b.earned) && (
              <p className="mb-3 flex flex-wrap gap-3">
                {conduct.data.badges
                  .filter((b) => b.earned)
                  .map((b) => (
                    <span key={b.key} className="inline-flex items-center gap-1.5 text-[13px]">
                      <BadgeIcon badge={b.key} className="size-6" /> {b.name}
                    </span>
                  ))}
              </p>
            )}
            <RecordList records={conduct.data.records.slice(0, 10)} />
          </>
        )}
      </section>
    </div>
  );
}
