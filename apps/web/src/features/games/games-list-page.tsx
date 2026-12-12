'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Copy, FileUp, Gamepad2, MoreHorizontal, Sparkles, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO, GAME_TEMPLATES } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Menu, MenuItem } from '@/components/ui/menu';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import type { GameListItem } from '@/types/teaching';
import { useDeleteGame, useDuplicateGame, useGames } from './api';
import { ImportExamDialog } from './import-exam-dialog';
import { COLOR, TEMPLATE_ICON } from './templates';

export const GAME_STATUS: Record<GameListItem['status'], { label: string; tone: 'neutral' | 'positive' | 'critical' }> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  PUBLISHED: { label: 'Đang mở', tone: 'positive' },
  CLOSED: { label: 'Đã đóng', tone: 'critical' },
};

export function TemplateGallery({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={cn('grid gap-3', compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4')}>
      {GAME_TEMPLATES.map((t) => {
        const info = GAME_TEMPLATE_INFO[t];
        const Icon = TEMPLATE_ICON[t];
        const c = COLOR[info.color];
        return (
          <li key={t}>
            <Link
              href={`/teacher/games/new?template=${t}`}
              className="group flex h-full flex-col rounded-sm border border-ivory-300 bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-paper focus-visible:shadow-paper"
            >
              <div className="flex items-start gap-3">
                <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl text-white shadow-sm', c.bg)}>
                  <Icon aria-hidden className="size-6" />
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-[17px] font-semibold leading-6 text-navy-900">{info.name}</p>
                  <p className="text-[12.5px] leading-5 text-muted">{info.tagline}</p>
                </div>
              </div>
              {!compact && <p className="mt-3 flex-1 text-[13px] leading-5 text-muted">{info.description}</p>}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className={cn('truncate rounded-full px-2 py-0.5 text-[11px] font-semibold', c.soft, c.text)}>{info.pedagogy}</span>
                <span className={cn('inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium', c.text)}>
                  Tạo <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function GamesListPage() {
  const router = useRouter();
  const games = useGames();
  const dup = useDuplicateGame();
  const del = useDeleteGame();
  const [deleting, setDeleting] = useState<GameListItem | null>(null);
  const [importing, setImporting] = useState(false);

  return (
    <div>
      {/* Băng tiêu đề kiểu bảng phấn */}
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-6 -top-8 hidden size-44 rounded-full bg-sun-500/15 sm:block" />
        <div aria-hidden className="absolute bottom-0 right-24 hidden h-2 w-24 rounded-full bg-ivory-50/40 sm:block" />
        <div className="relative max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Học mà chơi · Chơi mà học</p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 sm:text-[32px]">Trò chơi học tập</h1>
          <p className="mt-2 text-[14.5px] leading-6 text-ivory-50/80">
            Chọn một mẫu, soạn nội dung (hoặc dán nhanh từ Word), chơi thử rồi giao cho lớp. Học sinh chơi trên máy tính hoặc điện thoại, hệ thống tự chấm và
            cho thầy biết câu nào cả lớp còn hay sai.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setImporting(true)}
              className="inline-flex items-center gap-2 rounded-sm bg-sun-500 px-4 py-2 text-[14px] font-semibold text-navy-900 shadow-sm hover:brightness-105"
            >
              <FileUp aria-hidden className="size-4" /> Nhập đề từ file Word
            </button>
            <Link href="/teacher/games/new?template=QUIZ" className="inline-flex items-center gap-2 rounded-sm border border-ivory-50/30 px-4 py-2 text-[14px] font-medium hover:bg-ivory-50/10">
              Soạn đề trắc nghiệm
            </Link>
          </div>
        </div>
      </section>
      <ImportExamDialog open={importing} onClose={() => setImporting(false)} />

      <section aria-labelledby="tpl" className="mt-8">
        <SectionRule id="tpl" title="Chọn mẫu trò chơi" aside={<span className="inline-flex items-center gap-1"><Sparkles aria-hidden className="size-3.5 text-amber-600" /> 8 mẫu</span>} />
        <TemplateGallery />
      </section>

      <section aria-labelledby="mine" className="mt-10">
        <SectionRule id="mine" title="Trò chơi của thầy" aside={games.data ? `${games.data.length} trò chơi` : undefined} />
        {games.isError && <ErrorState error={games.error} onRetry={() => games.refetch()} />}
        {games.isPending && <ListSkeleton rows={4} />}
        {games.isSuccess && games.data.length === 0 && (
          <EmptyState icon={<Gamepad2 aria-hidden />} title="Chưa có trò chơi nào" description="Bấm vào một mẫu ở trên để tạo trò chơi đầu tiên. Có sẵn nội dung mẫu môn Tin học để thử ngay." />
        )}
        {games.isSuccess && games.data.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {games.data.map((g) => {
              const info = GAME_TEMPLATE_INFO[g.template];
              const Icon = TEMPLATE_ICON[g.template];
              const c = COLOR[info.color];
              const st = GAME_STATUS[g.status];
              return (
                <li key={g.id} className="flex min-w-0 items-stretch rounded-sm border border-ivory-300 bg-white transition-shadow hover:shadow-paper">
                  <span className={cn('w-1.5 shrink-0 rounded-l-sm', c.bg)} aria-hidden />
                  <Link href={`/teacher/games/${g.id}`} className="flex min-w-0 flex-1 gap-3 p-4">
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', c.soft, c.text)}>
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{g.title}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                        {info.name} · {g.itemCount} mục · cập nhật {relativeTime(g.updatedAt)}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {g.classes.slice(0, 4).map((k) => (
                          <Badge key={k.id} tone="navy">
                            {k.name}
                          </Badge>
                        ))}
                        {g.classes.length > 4 && <Badge>+{g.classes.length - 4}</Badge>}
                        {g.players > 0 && (
                          <span className="inline-flex items-center gap-1 text-[12px] text-muted">
                            <Users aria-hidden className="size-3.5" /> {g.players} học sinh · {g.plays} lượt
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                  <div className="shrink-0 p-2">
                    <Menu label={`Thao tác với ${g.title}`} trigger={<MoreHorizontal aria-hidden className="size-4" />}>
                      {(close) => (
                        <>
                          <MenuItem
                            onSelect={async () => {
                              close();
                              try {
                                const copy = await dup.mutateAsync(g.id);
                                toast.success('Đã nhân bản trò chơi');
                                router.push(`/teacher/games/${copy.id}`);
                              } catch (e) {
                                toast.error(e instanceof ApiError ? e.message : 'Không nhân bản được');
                              }
                            }}
                          >
                            <Copy aria-hidden /> Nhân bản
                          </MenuItem>
                          <MenuItem
                            tone="critical"
                            onSelect={() => {
                              close();
                              setDeleting(g);
                            }}
                          >
                            <Trash2 aria-hidden /> Xóa
                          </MenuItem>
                        </>
                      )}
                    </Menu>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa trò chơi?"
        tone="danger"
        confirmLabel="Xóa"
        loading={del.isPending}
        description={`"${deleting?.title}" sẽ bị gỡ khỏi các lớp đã giao. Kết quả cũ vẫn được lưu trong hệ thống.`}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await del.mutateAsync(deleting.id);
            toast.success('Đã xóa trò chơi');
            setDeleting(null);
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : 'Không xóa được');
          }
        }}
      />
    </div>
  );
}
