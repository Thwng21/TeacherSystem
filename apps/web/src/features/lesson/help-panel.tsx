'use client';

import { useEffect, useRef } from 'react';
import { Check, Hand } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useHelpActions, type HelpData } from './classroom-api';

const waitText = (s: number) => (s < 60 ? 'vừa gọi' : `chờ ${Math.floor(s / 60)} phút`);

/** Hàng chờ giúp đỡ, đầu trang Vào tiết. */
export function HelpPanel({ entryId, data }: { entryId: string; data: HelpData }) {
  const { done, setOpen } = useHelpActions(entryId);
  const seen = useRef<Set<string> | null>(null);

  // Báo khi có em mới gọi (không báo lại những em đã có lúc mở trang)
  useEffect(() => {
    const now = new Set(data.hands.map((h) => h.studentId));
    if (seen.current) for (const h of data.hands) if (!seen.current.has(h.studentId)) toast(`${h.fullName} cần giúp`, { duration: 10_000, description: h.note || undefined, icon: <Hand aria-hidden className="size-4 text-coral-600" /> });
    seen.current = now;
  }, [data.hands]);

  const run = (p: Promise<unknown>) => void p.catch((e) => toast.error(errMsg(e, 'Không cập nhật được')));
  const waiting = data.hands.length > 0;
  return (
    <section aria-label="Học sinh cần giúp" className={cn('mt-4 rounded-sm border px-4 py-3', waiting ? 'border-coral-600/40 bg-coral-100' : 'border-ivory-300 bg-white')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className={cn('inline-flex items-center gap-2 text-[15px] font-semibold', waiting ? 'text-coral-600' : 'text-navy-900')}>
          <Hand aria-hidden className="size-4" /> {waiting ? `${data.hands.length} em cần giúp` : 'Gọi giúp'}
        </h2>
        {!waiting && <p className="min-w-0 flex-1 basis-56 text-[13.5px] text-muted">{data.open ? 'Học sinh bấm “Cần giúp” trên máy, tên các em hiện ở đây theo thứ tự gọi.' : 'Đang tắt. Học sinh không thấy nút “Cần giúp”.'}</p>}
        <Button variant="ghost" size="sm" className="ml-auto" loading={setOpen.isPending} onClick={() => run(setOpen.mutateAsync(!data.open))}>
          {data.open ? 'Tắt trong tiết này' : 'Bật lại'}
        </Button>
      </div>
      {waiting && (
        <ol className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {data.hands.map((h, i) => (
            <li key={h.studentId} className="flex items-center gap-3 rounded-sm bg-white p-2.5">
              <span className="tabular grid size-8 shrink-0 place-items-center rounded-full bg-coral-600 text-[14px] font-bold text-white">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[14.5px] font-semibold">{h.fullName}</span>
                <span className="block break-words text-[13px] text-muted">
                  {h.note ? `${h.note} · ` : ''}
                  {waitText(h.waited)}
                </span>
              </span>
              <Button size="sm" variant="secondary" aria-label={`Đã giúp ${h.fullName}`} disabled={done.isPending} onClick={() => run(done.mutateAsync(h.studentId))}>
                <Check aria-hidden className="size-3.5 text-positive" /> Đã giúp
              </Button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
