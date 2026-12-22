'use client';

import { useState } from 'react';
import { Hand } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useMyHelp, useMyHelpActions } from './classroom-api';

const REASONS = ['Em chưa hiểu bài', 'Máy của em bị lỗi', 'Em không biết làm bước tiếp theo', 'Nhờ thầy cô xem giúp bài em làm'];

/** Nút gọi giáo viên trên thanh đầu trang của học sinh; chỉ hiện trong giờ học. */
export function HelpButton() {
  const q = useMyHelp();
  const { raise, lower } = useMyHelpActions();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const d = q.data;
  if (!d?.lesson) return null;
  const busy = raise.isPending || lower.isPending;

  const call = async (text: string) => {
    try {
      await raise.mutateAsync(text);
      toast.success('Đã báo thầy cô. Em chờ một chút nhé!');
      setNote('');
      setOpen(false);
    } catch (e) {
      toast.error(errMsg(e, 'Chưa gọi được, em thử lại nhé'));
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold', d.hand ? 'bg-coral-600 text-white' : 'bg-sun-500 text-navy-950 hover:bg-sun-500/90')}
      >
        <Hand aria-hidden className="size-4" /> {d.hand ? `Đang chờ, số ${d.hand.position}` : 'Cần giúp'}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        title={d.hand ? 'Em đang chờ thầy cô' : 'Em cần giúp gì?'}
        description={d.hand ? (d.hand.position === 1 ? 'Em là người tiếp theo.' : `Còn ${d.hand.position - 1} bạn trước em.`) : 'Thầy cô thấy tên em ngay và tới lần lượt.'}
      >
        {d.hand ? (
          <div className="space-y-4">
            {d.hand.note && <p className="rounded-xs bg-sun-100 px-3 py-2">{d.hand.note}</p>}
            <Button
              variant="secondary"
              loading={busy}
              onClick={async () => {
                try {
                  await lower.mutateAsync();
                  setOpen(false);
                } catch (e) {
                  toast.error(errMsg(e, 'Chưa hủy được'));
                }
              }}
            >
              Em làm được rồi, không cần nữa
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2">
              {REASONS.map((r) => (
                <button key={r} type="button" disabled={busy} onClick={() => call(r)} className="min-h-11 rounded-sm border border-ivory-300 bg-white px-4 py-2 text-left font-medium hover:border-navy-300 disabled:opacity-50">
                  {r}
                </button>
              ))}
            </div>
            <form
              className="flex items-end gap-2 border-t border-ivory-200 pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                void call(note);
              }}
            >
              <div className="min-w-0 flex-1">
                <Field label="Việc khác">{(p) => <Input {...p} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />}</Field>
              </div>
              <Button type="submit" loading={busy} disabled={!note.trim()}>
                Gọi
              </Button>
            </form>
          </div>
        )}
      </Dialog>
    </>
  );
}
