'use client';

import Link from 'next/link';
import { BookOpenCheck, CheckCircle2, ChevronRight, ClipboardList, Clock, FileText, Gamepad2, MessageSquareQuote, PartyPopper, Puzzle, Trophy, type LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { StudentFeedItem, StudentFeedKind } from '@/types/api';

const KIND: Record<StudentFeedKind, { icon: LucideIcon; label: string; tint: string; verb: string }> = {
  assignment: { icon: ClipboardList, label: 'Bài tập / kiểm tra', tint: 'bg-coral-100 text-coral-600', verb: 'giao bài' },
  practice: { icon: Puzzle, label: 'Thực hành', tint: 'bg-teal-100 text-teal-600', verb: 'giao bài thực hành' },
  game: { icon: Gamepad2, label: 'Trò chơi', tint: 'bg-grape-100 text-grape-600', verb: 'giao trò chơi' },
  lesson: { icon: BookOpenCheck, label: 'Bài học', tint: 'bg-leaf-100 text-leaf-600', verb: 'giao bài học' },
  library: { icon: FileText, label: 'Tài liệu', tint: 'bg-amber-100 text-amber-600', verb: 'gửi tài liệu' },
  grade: { icon: Trophy, label: 'Điểm', tint: 'bg-sun-100 text-amber-600', verb: 'trả điểm' },
};

const DAY = 86_400_000;

/** “vừa xong”, “3 giờ trước”, “hôm qua”, “5 ngày trước” */
export function ago(iso: string, now = Date.now()) {
  const d = now - new Date(iso).getTime();
  if (d < 60_000) return 'vừa xong';
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} phút trước`;
  if (d < DAY) return `${Math.floor(d / 3_600_000)} giờ trước`;
  if (d < 2 * DAY) return 'hôm qua';
  if (d < 30 * DAY) return `${Math.floor(d / DAY)} ngày trước`;
  return dateTime(iso);
}

/** Hạn nộp dễ đọc + màu theo độ gấp */
export function dueInfo(dueAt: string | null, now = Date.now()): { text: string; tone: string } {
  if (!dueAt) return { text: 'Không đặt hạn', tone: 'bg-ivory-100 text-muted' };
  const ms = new Date(dueAt).getTime() - now;
  if (ms < 0) return { text: `Quá hạn · ${dateTime(dueAt)}`, tone: 'bg-critical-soft text-critical' };
  if (ms < 3 * 3_600_000) {
    const m = Math.max(1, Math.round(ms / 60_000));
    return { text: m < 60 ? `Còn ${m} phút` : `Còn ${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`, tone: 'bg-critical-soft text-critical' };
  }
  if (ms < DAY) return { text: `Hôm nay · còn ${Math.round(ms / 3_600_000)} giờ`, tone: 'bg-warning-soft text-warning' };
  if (ms < 3 * DAY) return { text: `Còn ${Math.ceil(ms / DAY)} ngày · ${dateTime(dueAt)}`, tone: 'bg-warning-soft text-warning' };
  return { text: `Hạn ${dateTime(dueAt)}`, tone: 'bg-sky-100 text-sky-600' };
}

const isNew = (iso: string) => Date.now() - new Date(iso).getTime() < 3 * DAY;

/** Việc em cần làm — bài chưa nộp, sắp theo hạn. */
export function TodoList({ items }: { items: StudentFeedItem[] }) {
  if (!items.length)
    return (
      <div className="flex items-center gap-3 rounded-sm border border-leaf-600/25 bg-leaf-100 px-4 py-3.5 text-leaf-600">
        <PartyPopper aria-hidden className="size-6 shrink-0" />
        <div>
          <p className="font-semibold">Em đã làm hết bài được giao!</p>
          <p className="text-[13px] text-leaf-600/80">Khi thầy cô giao bài mới, bài sẽ hiện ở đây.</p>
        </div>
      </div>
    );
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2">
      {items.map((t) => {
        const k = KIND[t.kind];
        const due = dueInfo(t.dueAt);
        return (
          <li key={t.id} className="min-w-0">
            <Link href={t.href} className="group flex h-full min-w-0 items-start gap-3 rounded-sm border border-ivory-300 bg-white p-3 transition-all hover:-translate-y-0.5 hover:shadow-paper">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', k.tint)}>
                <k.icon aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words font-medium text-navy-900 group-hover:underline" title={t.title}>{t.title}</span>
                <span className="block truncate text-[12px] text-muted">
                  {k.label} · Lớp {t.className}
                </span>
                <span className={cn('mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', due.tone)}>
                  <Clock aria-hidden className="size-3" /> {due.text}
                </span>
              </span>
              <ChevronRight aria-hidden className="mt-2 size-4 shrink-0 text-subtle" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** “Mới từ thầy cô” — mỗi tin một khung. */
export function FeedList({ items }: { items: StudentFeedItem[] }) {
  if (!items.length) return <EmptyState icon={<ClipboardList aria-hidden />} title="Chưa có gì mới" description="Bài tập, tài liệu và điểm thầy cô giao cho lớp em sẽ hiện ở đây." />;
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      {items.map((f) => {
        const k = KIND[f.kind];
        return (
          <li key={f.id} className="min-w-0">
            <Link href={f.href} className="group flex h-full min-w-0 items-start gap-3 rounded-sm border border-ivory-300 bg-white p-3.5 shadow-paper transition-all hover:-translate-y-0.5 hover:border-navy-300">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', k.tint)}>
                <k.icon aria-hidden className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words text-[15.5px] font-semibold leading-snug text-navy-900 group-hover:underline" title={f.title}>{f.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  <b className="font-semibold text-ink">{f.teacher ?? 'Thầy cô'}</b> {k.verb} · Lớp {f.className} · {ago(f.at)}
                  {isNew(f.at) && <span className="ml-1.5 whitespace-nowrap rounded-full bg-coral-600 px-1.5 py-px text-[11px] font-bold text-white">Mới</span>}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                  {f.kind === 'grade' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sun-100 px-2 py-0.5 font-bold text-amber-600">
                      <Trophy aria-hidden className="size-3.5" /> {f.score === null || f.score === undefined ? 'Chưa có điểm' : `${f.score.toLocaleString('vi-VN')} / ${f.maxScore}`}
                    </span>
                  )}
                  {f.hasComment && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-600">
                      <MessageSquareQuote aria-hidden className="size-3.5" /> Có lời nhận xét
                    </span>
                  )}
                  {f.state === 'done' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2 py-0.5 font-medium text-leaf-600">
                      <CheckCircle2 aria-hidden className="size-3.5" /> Đã làm
                    </span>
                  )}
                  {(f.state === 'todo' || f.state === 'overdue') && <span className={cn('rounded-full px-2 py-0.5 font-semibold', dueInfo(f.dueAt).tone)}>{f.state === 'overdue' ? 'Quá hạn — làm ngay' : `Chưa làm · ${dueInfo(f.dueAt).text}`}</span>}
                  {f.state === 'closed' && <span className="rounded-full bg-ivory-100 px-2 py-0.5 text-muted">Đã đóng</span>}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
