'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Bell, BookOpenCheck, CalendarClock, CheckCheck, ClipboardList, Hourglass, Megaphone, Send, Trophy, X, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useClasses } from '@/features/classes/api';
import { useSession } from '@/features/auth/session-store';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import { useAnnounce, useDismiss, useMarkAllRead, useMarkRead, useNotifications, useUnreadCount, type NotificationItem, type NotificationType } from './api';

const TYPE_STYLE: Record<NotificationType, { icon: LucideIcon; chip: string; label: string }> = {
  LESSON_UPCOMING: { icon: CalendarClock, chip: 'bg-ivory-100 text-navy-700', label: 'Lịch dạy' },
  ASSIGNMENT_NEW: { icon: ClipboardList, chip: 'bg-ivory-100 text-navy-700', label: 'Bài mới' },
  ASSIGNMENT_DUE_SOON: { icon: Hourglass, chip: 'bg-ivory-100 text-navy-700', label: 'Sắp hết hạn' },
  SUBMISSION_NEW: { icon: BookOpenCheck, chip: 'bg-ivory-100 text-navy-700', label: 'Bài nộp' },
  GRADING_PENDING: { icon: BookOpenCheck, chip: 'bg-ivory-100 text-navy-700', label: 'Chờ chấm' },
  GRADE_PUBLISHED: { icon: Trophy, chip: 'bg-ivory-100 text-navy-700', label: 'Có điểm' },
  TEACHER_ANNOUNCEMENT: { icon: Megaphone, chip: 'bg-ivory-100 text-navy-700', label: 'Thông báo' },
  SYSTEM: { icon: Bell, chip: 'bg-ivory-100 text-muted', label: 'Hệ thống' },
};

export function NotificationIcon({ type, className }: { type: NotificationType; className?: string }) {
  const s = TYPE_STYLE[type] ?? TYPE_STYLE.SYSTEM;
  const Icon = s.icon;
  return (
    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', s.chip, className)}>
      <Icon aria-hidden className="size-[18px]" />
    </span>
  );
}

export function typeLabel(type: NotificationType) {
  return (TYPE_STYLE[type] ?? TYPE_STYLE.SYSTEM).label;
}

/** Một dòng thông báo; bấm = đánh dấu đã đọc + mở liên kết. */
export function NotificationRow({ n, compact, onOpen }: { n: NotificationItem; compact?: boolean; onOpen?: () => void }) {
  const router = useRouter();
  const read = useMarkRead();
  const dismiss = useDismiss();
  const unread = !n.readAt;
  const open = () => {
    if (unread) read.mutate(n.id);
    onOpen?.();
    if (n.link) router.push(n.link);
  };
  return (
    <li className={cn('group relative flex gap-3 border-b border-ivory-200 last:border-0', compact ? 'px-3 py-2.5' : 'px-4 py-3', unread && 'bg-sun-100/35')}>
      <NotificationIcon type={n.type} className={compact ? 'size-8' : undefined} />
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <span className="flex items-start gap-2">
          <span className={cn('min-w-0 flex-1 break-words text-[13.5px] leading-5', unread ? 'font-semibold text-ink' : 'text-ink')}>{n.title}</span>
          {unread && <span aria-label="Chưa đọc" className="mt-1.5 size-2 shrink-0 rounded-full bg-coral-600" />}
        </span>
        {n.body && <span className={cn('mt-0.5 block whitespace-pre-line break-words text-[12.5px] leading-[18px] text-muted', compact && 'line-clamp-2')}>{n.body}</span>}
        <span className="mt-1 block text-[11.5px] text-subtle">
          {typeLabel(n.type)}
          {n.sender ? ` · ${n.sender}` : ''} · <span suppressHydrationWarning>{relativeTime(n.createdAt)}</span>
        </span>
      </button>
      {!compact && (
        <button
          type="button"
          aria-label="Xóa thông báo"
          title="Xóa"
          onClick={() => dismiss.mutate(n.id)}
          className="self-start rounded-xs p-1 text-subtle opacity-70 hover:bg-ivory-100 hover:text-critical group-hover:opacity-100"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
    </li>
  );
}

/** Chuông thông báo trên thanh trên cùng. */
export function NotificationBell({ area }: { area: 'teacher' | 'student' | 'admin' }) {
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount();
  const list = useNotifications(false);
  const markAll = useMarkAllRead();
  const items = (list.data?.pages[0]?.items ?? []).slice(0, 8);
  const count = unread.data ?? 0;
  const href = `/${area === 'admin' ? 'teacher' : area}/notifications`;

  return (
    <div
      className="relative"
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={count ? `Thông báo, ${count} chưa đọc` : 'Thông báo'}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) void list.refetch();
        }}
        className="relative inline-flex items-center rounded-xs p-1.5 text-muted hover:bg-ivory-100 hover:text-ink"
      >
        <Bell aria-hidden className="size-[18px]" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-coral-600 px-1 text-[10.5px] font-bold leading-[18px] text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(false)} />
          <div className="fixed inset-x-2 top-16 z-30 rounded-sm border border-ivory-300 bg-white shadow-paper sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-1 sm:w-[380px]">
            <div className="flex items-center justify-between gap-2 border-b border-ivory-200 px-3 py-2">
              <p className="eyebrow !text-navy-800">Thông báo</p>
              {count > 0 && (
                <button type="button" className="inline-flex items-center gap-1 text-[12px] font-medium text-navy-700 hover:underline" onClick={() => markAll.mutate()}>
                  <CheckCheck aria-hidden className="size-3.5" /> Đánh dấu đã đọc hết
                </button>
              )}
            </div>
            {list.isPending ? (
              <p className="px-4 py-6 text-center text-sm text-subtle">Đang tải…</p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell aria-hidden className="mx-auto mb-2 size-7 text-ivory-300" />
                <p className="text-sm text-muted">Chưa có thông báo nào.</p>
              </div>
            ) : (
              <ul className="max-h-[60vh] overflow-y-auto">
                {items.map((n) => (
                  <NotificationRow key={n.id} n={n} compact onOpen={() => setOpen(false)} />
                ))}
              </ul>
            )}
            <Link href={href} onClick={() => setOpen(false)} className="block border-t border-ivory-200 px-3 py-2 text-center text-[13px] font-medium text-navy-700 hover:bg-ivory-100">
              Xem tất cả thông báo
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

const LINK_PRESETS = [
  { value: '', label: 'Không kèm liên kết' },
  { value: '/student/assignments', label: 'Trang Bài tập' },
  { value: '/student/schedule', label: 'Lịch học' },
  { value: '/student/grades', label: 'Điểm của em' },
  { value: '/student/library', label: 'Tài liệu' },
  { value: '/student/games', label: 'Trò chơi học tập' },
  { value: '/student/scratch', label: 'Thực hành' },
];

/** Hộp thoại gửi thông báo cho các lớp (dùng ở trang Thông báo và Trợ lý AI). */
export function AnnounceDialog({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: { title?: string; body?: string } }) {
  const isTeacher = useSession((s) => !!s.user?.roles.includes('TEACHER'));
  const classes = useClasses();
  const list = useMemo(() => (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent), [classes.data]);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [link, setLink] = useState('');
  const announce = useAnnounce();
  // Muốn nạp nội dung mới (initial) → đổi `key` của hộp thoại ở nơi gọi.

  const submit = () => {
    if (!picked.length) return toast.error('Hãy chọn ít nhất một lớp');
    if (title.trim().length < 2) return toast.error('Hãy nhập tiêu đề');
    announce.mutate(
      { classIds: picked, title: title.trim(), body: body.trim() || undefined, link: link || undefined },
      {
        onSuccess: (r) => {
          toast.success(`Đã gửi tới ${r.recipients} học sinh`);
          setPicked([]);
          setTitle('');
          setBody('');
          onClose();
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Không gửi được'),
      },
    );
  };

  return (
    <Dialog
      open={open && isTeacher}
      onClose={onClose}
      title="Gửi thông báo cho lớp"
      description="Học sinh thấy thông báo ở chuông trên cùng và trang Thông báo."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={announce.isPending}>
            <Send aria-hidden className="size-4" /> Gửi
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink">
            Gửi tới lớp<span className="ml-0.5 text-critical">*</span>
          </legend>
          {list.length === 0 ? (
            <p className="text-sm text-subtle">{classes.isPending ? 'Đang tải lớp…' : 'Chưa có lớp nào trong năm học hiện tại.'}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {list.map((c) => {
                const on = picked.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition-colors',
                      on ? 'border-navy-700 bg-navy-900 text-white' : 'border-ivory-300 bg-white hover:border-navy-300',
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== c.id) : [...p, c.id]))} />
                    {c.name}
                  </label>
                );
              })}
              {list.length > 1 && (
                <button type="button" className="text-[12.5px] font-medium text-navy-700 hover:underline" onClick={() => setPicked(picked.length === list.length ? [] : list.map((c) => c.id))}>
                  {picked.length === list.length ? 'Bỏ chọn' : 'Chọn tất cả'}
                </button>
              )}
            </div>
          )}
        </fieldset>
        <Field label="Tiêu đề" required>
          {(p) => <Input {...p} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Kiểm tra giữa kỳ vào thứ Năm" />}
        </Field>
        <Field label="Nội dung" hint={`${body.length}/2000 ký tự`}>
          {(p) => <Textarea {...p} value={body} maxLength={2000} rows={5} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        <Field label="Liên kết cho học sinh bấm vào">
          {(p) => (
            <Select {...p} value={link} onChange={(e) => setLink(e.target.value)}>
              {LINK_PRESETS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}
