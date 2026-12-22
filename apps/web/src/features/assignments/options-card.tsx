'use client';

import Link from 'next/link';
import { MonitorDot } from 'lucide-react';
import { toast } from 'sonner';
import { buttonClass } from '@/components/ui/button';
import { SectionRule } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { useAssignmentOptions, useSaveOptions, type AssignmentOptions } from './extras-api';
import { errMsg } from './shared-ui';

const ROWS: { key: keyof AssignmentOptions; label: string; hint: string; online: boolean }[] = [
  { key: 'monitorFocus', label: 'Theo dõi rời màn hình', hint: 'Ghi lại lúc học sinh chuyển sang trang hoặc ứng dụng khác, kèm số giây. Học sinh được báo trước.', online: true },
  { key: 'requireFull', label: 'Bắt buộc toàn màn hình', hint: 'Thoát toàn màn hình thì đề bị che cho đến khi mở lại. iPhone không hỗ trợ nên được bỏ qua.', online: true },
  { key: 'blockCopy', label: 'Chặn sao chép và dán', hint: 'Không chép được đề, không dán được câu trả lời vào ô tự luận.', online: true },
  { key: 'allowComments', label: 'Cho học sinh hỏi dưới bài', hint: 'Câu hỏi về trang Hỏi đáp. Khi đang làm bài có giới hạn thời gian thì phần hỏi được ẩn.', online: false },
];

/** Bật / tắt giám sát và hỏi đáp; mỗi lần gạt là lưu ngay. */
export function OptionsCard({ id, online, hasClass }: { id: string; online: boolean; hasClass: boolean }) {
  const q = useAssignmentOptions(id);
  const save = useSaveOptions(id);
  if (q.isError) return <ErrorState className="mt-10" error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={3} />;
  const set = async (key: keyof AssignmentOptions, on: boolean) => {
    try {
      await save.mutateAsync({ [key]: on });
      toast.success('Đã lưu');
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được'));
    }
  };
  return (
    <section className="mt-10 max-w-3xl">
      <SectionRule title={online ? 'Giám sát và hỏi đáp' : 'Hỏi đáp'} />
      <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
        {ROWS.filter((r) => online || !r.online).map((r) => {
          const on = q.data[r.key];
          return (
            <li key={r.key} className="flex items-start gap-4 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <p id={`opt-${r.key}`} className="font-medium text-ink">
                  {r.label}
                </p>
                <p className="mt-0.5 text-[13px] text-muted">{r.hint}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-labelledby={`opt-${r.key}`}
                disabled={save.isPending}
                onClick={() => void set(r.key, !on)}
                className={cn('relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60', on ? 'bg-leaf-600' : 'bg-ivory-300')}
              >
                <span aria-hidden className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform', on && 'translate-x-5')} />
              </button>
            </li>
          );
        })}
      </ul>
      {online && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-72 text-[13px] text-muted">Các lần rời màn hình chỉ là dấu hiệu để thầy cô hỏi lại, chưa đủ để kết luận học sinh gian lận.</p>
          {hasClass && (
            <Link href={`/teacher/assignments/${id}/monitor`} className={buttonClass('secondary', 'sm')}>
              <MonitorDot aria-hidden className="size-4" /> Mở trang theo dõi
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
