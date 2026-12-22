'use client';

import { useState } from 'react';
import { Bell, CheckCheck, Megaphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { PushCard } from '@/features/push/push-card';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { useMarkAllRead, useNotifications, useRetract, useSentAnnouncements, useUnreadCount } from './api';
import { AnnounceDialog, NotificationRow } from './notification-ui';

export function NotificationsPage({ area }: { area: 'teacher' | 'student' }) {
  const teacher = area === 'teacher';
  const [tab, setTab] = useState<'inbox' | 'unread' | 'sent'>('inbox');
  const [compose, setCompose] = useState(false);
  const unread = useUnreadCount();
  const markAll = useMarkAllRead();

  return (
    <div>
      <PageHeader
        eyebrow={teacher ? 'Lớp học' : 'Học tập'}
        title="Thông báo"
        description={
          teacher
            ? 'Nhắc lịch dạy hôm nay, bài chờ chấm và các thông báo thầy/cô gửi cho lớp. Học sinh nhận thông báo khi được giao bài, trả điểm hoặc chia sẻ tài liệu.'
            : 'Bài mới, bài sắp hết hạn, điểm vừa trả và lời nhắn của thầy cô.'
        }
        actions={
          <>
            {(unread.data ?? 0) > 0 && (
              <Button variant="secondary" onClick={() => markAll.mutate()} loading={markAll.isPending}>
                <CheckCheck aria-hidden className="size-4" /> Đánh dấu đã đọc hết
              </Button>
            )}
            {teacher && (
              <Button onClick={() => setCompose(true)}>
                <Megaphone aria-hidden className="size-4" /> Gửi thông báo cho lớp
              </Button>
            )}
          </>
        }
      />

      <div className="mt-5">
        <PushCard area={area} />
      </div>

      <div role="tablist" aria-label="Loại thông báo" className="mt-5 flex flex-wrap gap-1 border-b border-ivory-200">
        {(
          [
            ['inbox', 'Tất cả'],
            ['unread', `Chưa đọc${unread.data ? ` (${unread.data})` : ''}`],
            ...(teacher ? [['sent', 'Đã gửi cho lớp'] as const] : []),
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px] font-medium', tab === k ? 'border-coral-600 text-ink' : 'border-transparent text-subtle hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4">{tab === 'sent' ? <SentList /> : <Inbox unreadOnly={tab === 'unread'} />}</div>
      {teacher && <AnnounceDialog open={compose} onClose={() => setCompose(false)} />}
    </div>
  );
}

function Inbox({ unreadOnly }: { unreadOnly: boolean }) {
  const q = useNotifications(unreadOnly);
  if (q.isPending) return <ListSkeleton rows={6} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const items = q.data.pages.flatMap((p) => p.items);
  if (!items.length)
    return <EmptyState icon={<Bell aria-hidden />} title={unreadOnly ? 'Không còn thông báo chưa đọc' : 'Chưa có thông báo nào'} description="Thông báo mới sẽ xuất hiện ở đây." />;
  return (
    <>
      <ul className="overflow-hidden rounded-sm border border-ivory-300 bg-white">
        {items.map((n) => (
          <NotificationRow key={n.id} n={n} />
        ))}
      </ul>
      {q.hasNextPage && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => q.fetchNextPage()} loading={q.isFetchingNextPage}>
            Xem thêm
          </Button>
        </div>
      )}
    </>
  );
}

function SentList() {
  const q = useSentAnnouncements();
  const retract = useRetract();
  const [confirm, setConfirm] = useState<string | null>(null);
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.length) return <EmptyState icon={<Megaphone aria-hidden />} title="Thầy/cô chưa gửi thông báo nào" description="Bấm “Gửi thông báo cho lớp” để nhắn tới cả lớp cùng lúc." />;
  return (
    <>
      <ul className="space-y-3">
        {q.data.map((a) => (
          <li key={a.id} className="rounded-sm border border-ivory-300 bg-white p-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold text-ink">{a.title}</p>
                {a.body && <p className="mt-1 whitespace-pre-line break-words text-[13px] text-muted">{a.body}</p>}
                <p className="mt-2 text-[12px] text-subtle">
                  {dateTime(a.createdAt)} · {a.classes.join(', ') || '—'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <p className="tabular font-serif text-lg font-semibold text-navy-900">
                    {a.read}/{a.recipients}
                  </p>
                  <p className="text-[11.5px] text-subtle">đã đọc</p>
                </div>
                <Button variant="ghost" size="sm" aria-label="Thu hồi thông báo" onClick={() => setConfirm(a.id)}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ivory-200">
              <div className="h-full rounded-full bg-leaf-600" style={{ width: `${a.recipients ? (a.read / a.recipients) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title="Thu hồi thông báo?"
        description="Thông báo sẽ biến mất khỏi hộp thư của mọi học sinh đã nhận."
        confirmLabel="Thu hồi"
        tone="danger"
        loading={retract.isPending}
        onConfirm={() =>
          confirm &&
          retract.mutate(confirm, {
            onSuccess: () => {
              toast.success('Đã thu hồi');
              setConfirm(null);
            },
          })
        }
      />
    </>
  );
}
