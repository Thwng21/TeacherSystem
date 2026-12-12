'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { BarChart3, CalendarClock, Copy, Download, Lock, PencilLine, Send, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { PageHeader, SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { ApiError, saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';
import type { GameDetail, GameResults } from '@/types/teaching';
import { useAssignGame, useDuplicateGame, useGame, useGameResults, useUnassignGame, useUpdateGame } from './api';
import { GameForm } from './game-form';
import { GAME_STATUS } from './games-list-page';
import { COLOR, TEMPLATE_ICON } from './templates';

type Tab = 'results' | 'assign' | 'content';

const errMsg = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);

function scoreTone(s: number | null) {
  if (s === null) return 'text-subtle';
  if (s >= 8) return 'text-positive';
  if (s >= 5) return 'text-warning';
  return 'text-critical';
}

// ───────────────────────── Giao cho lớp ─────────────────────────

function AssignPanel({ game }: { game: GameDetail }) {
  const classes = useClasses();
  const assign = useAssignGame(game.id);
  const unassign = useUnassignGame(game.id);
  const assigned = new Set(game.classes.map((c) => c.id));
  const available = (classes.data?.items ?? []).filter((c) => !assigned.has(c.id) && c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const [allowLate, setAllowLate] = useState(true);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!picked.length) return toast.error('Chọn ít nhất một lớp');
    try {
      await assign.mutateAsync({ classIds: picked, dueAt: due ? new Date(`${due}:00+07:00`).toISOString() : undefined, allowLate });
      toast.success(`Đã giao cho ${picked.length} lớp. Học sinh thấy trò chơi ngay trong mục "Trò chơi học tập".`);
      setPicked([]);
    } catch (err) {
      toast.error(errMsg(err, 'Không giao được'));
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <SectionRule title="Đã giao cho" aside={`${game.classes.length} lớp`} />
        {game.classes.length === 0 ? (
          <EmptyState title="Chưa giao cho lớp nào" description="Chọn lớp ở bên cạnh để học sinh bắt đầu chơi." />
        ) : (
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {game.classes.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-[17px] font-semibold text-navy-900">{c.name}</p>
                  <p className="text-[12.5px] text-muted">
                    {c.dueAt ? `Hạn: ${dateTime(c.dueAt)}${c.allowLate ? ' · nhận trễ' : ''}` : 'Không đặt hạn'}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setRemoving({ id: c.id, name: c.name })} aria-label={`Thu hồi khỏi lớp ${c.name}`}>
                  <X aria-hidden className="size-4" /> Thu hồi
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <SectionRule title="Giao thêm lớp" />
        <form onSubmit={submit} className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4">
          {classes.isPending ? (
            <ListSkeleton rows={3} />
          ) : available.length === 0 ? (
            <p className="text-sm text-muted">{assigned.size ? 'Đã giao cho tất cả các lớp năm học hiện tại.' : 'Chưa có lớp nào trong năm học hiện tại.'}</p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">Chọn lớp</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {available.map((c) => {
                  const on = picked.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={cn('flex cursor-pointer items-center gap-2 rounded-xs border px-3 py-2 text-sm transition-colors', on ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 hover:border-navy-300')}
                    >
                      <input type="checkbox" className="size-4 accent-navy-700" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} />
                      <span className="min-w-0 truncate font-medium">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <Field label="Hạn chơi" hint="Để trống nếu không đặt hạn.">
            {(p) => <Input {...p} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-navy-700" checked={allowLate} onChange={(e) => setAllowLate(e.target.checked)} /> Vẫn cho chơi sau hạn (đánh dấu trễ)
          </label>
          <Button type="submit" loading={assign.isPending} disabled={!picked.length}>
            <Send aria-hidden className="size-4" /> Giao cho {picked.length || ''} lớp
          </Button>
        </form>
      </section>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Thu hồi khỏi lớp ${removing?.name}?`}
        tone="danger"
        confirmLabel="Thu hồi"
        loading={unassign.isPending}
        description="Học sinh lớp này sẽ không thấy trò chơi nữa và các lượt chơi của lớp sẽ bị xóa."
        onConfirm={async () => {
          if (!removing) return;
          try {
            await unassign.mutateAsync(removing.id);
            toast.success('Đã thu hồi');
            setRemoving(null);
          } catch (e) {
            toast.error(errMsg(e, 'Không thu hồi được'));
          }
        }}
      />
    </div>
  );
}

// ───────────────────────── Kết quả ─────────────────────────

function exportCsv(title: string, r: GameResults) {
  const rows = [['Lớp', 'STT', 'Mã HS', 'Họ tên', 'Điểm cao nhất', 'Số lượt', 'Lần chơi gần nhất']];
  for (const c of r.classes)
    for (const s of c.students)
      rows.push([c.className, String(s.studentNumber ?? ''), s.studentCode, s.fullName, s.bestScore === null ? '' : String(s.bestScore).replace('.', ','), String(s.attempts), s.lastPlayedAt ? dateTime(s.lastPlayedAt) : '']);
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\r\n');
  saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `ket-qua-${title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 50)}.csv`);
}

function ResultsPanel({ game }: { game: GameDetail }) {
  const q = useGameResults(game.id, game.classes.length > 0);
  const [classId, setClassId] = useState<string>('');
  const data = q.data;
  const current = data?.classes.find((c) => c.classId === classId) ?? data?.classes[0];
  const hard = useMemo(() => (data?.items ?? []).filter((i) => i.correctRate !== null && i.correctRate < 50), [data]);

  if (!game.classes.length) return <EmptyState icon={<BarChart3 aria-hidden />} title="Chưa có kết quả" description="Giao trò chơi cho lớp để bắt đầu thu kết quả." />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending || !data || !current) return <ListSkeleton rows={6} />;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Chọn lớp" className="flex flex-wrap gap-1.5">
          {data.classes.map((c) => (
            <button
              key={c.classId}
              role="tab"
              aria-selected={c.classId === current.classId}
              onClick={() => setClassId(c.classId)}
              className={cn('h-9 rounded-full border px-4 text-[13px] font-medium', c.classId === current.classId ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300')}
            >
              {c.className} <span className="opacity-70">· {c.summary.played}/{c.summary.total}</span>
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" className="ml-auto" onClick={() => exportCsv(game.title, data)}>
          <Download aria-hidden className="size-3.5" /> Tải bảng điểm (Excel/CSV)
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-sm border border-ivory-300 bg-white p-4">
          <p className="text-[12px] text-muted">Đã chơi</p>
          <p className="tabular font-serif text-[28px] font-semibold text-navy-900">
            {current.summary.played}
            <span className="text-[16px] text-subtle">/{current.summary.total}</span>
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200">
            <div className="h-full bg-sky-600" style={{ width: `${current.summary.total ? (current.summary.played / current.summary.total) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="rounded-sm border border-ivory-300 bg-white p-4">
          <p className="text-[12px] text-muted">Điểm trung bình (lần cao nhất)</p>
          <p className={cn('tabular font-serif text-[28px] font-semibold', scoreTone(current.summary.average))}>{current.summary.average?.toLocaleString('vi-VN') ?? '—'}</p>
        </div>
        <div className="rounded-sm border border-ivory-300 bg-white p-4">
          <p className="text-[12px] text-muted">Câu khó (dưới 50% đúng)</p>
          <p className={cn('tabular font-serif text-[28px] font-semibold', hard.length ? 'text-critical' : 'text-positive')}>{hard.length}</p>
        </div>
      </div>

      <section>
        <SectionRule title="Tỉ lệ đúng từng câu (tất cả lớp)" aside="Câu đỏ nên giảng lại" />
        <ol className="space-y-1.5">
          {data.items.map((it) => (
            <li key={it.index} className="grid grid-cols-[32px_minmax(0,1fr)_56px] items-center gap-3 text-[13px] sm:grid-cols-[32px_minmax(0,2fr)_minmax(0,1fr)_56px]">
              <span className="tabular font-semibold text-subtle">#{it.index + 1}</span>
              <span className="truncate" title={it.expected}>
                {it.expected}
              </span>
              <span className="hidden h-2.5 overflow-hidden rounded-full bg-ivory-200 sm:block">
                <span
                  className={cn('block h-full rounded-full', it.correctRate === null ? '' : it.correctRate >= 80 ? 'bg-positive' : it.correctRate >= 50 ? 'bg-sun-500' : 'bg-critical')}
                  style={{ width: `${it.correctRate ?? 0}%` }}
                />
              </span>
              <span className={cn('tabular text-right font-semibold', it.correctRate === null ? 'text-subtle' : it.correctRate >= 80 ? 'text-positive' : it.correctRate >= 50 ? 'text-warning' : 'text-critical')}>
                {it.correctRate === null ? '—' : `${it.correctRate}%`}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <SectionRule title={`Bảng điểm lớp ${current.className}`} aside="Tự làm mới mỗi 15 giây" />
        <Table>
          <thead>
            <tr>
              <Th className="w-12">STT</Th>
              <Th>Học sinh</Th>
              <Th align="right">Điểm cao nhất</Th>
              <Th align="right">Số lượt</Th>
              <Th align="right">Gần nhất</Th>
            </tr>
          </thead>
          <tbody>
            {current.students.map((s) => (
              <tr key={s.studentId} className={cn(s.bestScore === null && 'bg-ivory-100/50')}>
                <Td className="tabular text-subtle">{s.studentNumber ?? '—'}</Td>
                <Td>
                  <span className="font-medium">{s.fullName}</span>
                  <span className="ml-2 text-[12px] text-subtle">{s.studentCode}</span>
                  {s.late && (
                    <Badge tone="warning" className="ml-2">
                      Trễ
                    </Badge>
                  )}
                </Td>
                <Td align="right" className={cn('tabular font-serif text-[17px] font-semibold', scoreTone(s.bestScore))}>
                  {s.bestScore === null ? <span className="font-sans text-[13px] font-normal">Chưa chơi</span> : s.bestScore.toLocaleString('vi-VN')}
                </Td>
                <Td align="right" className="tabular">
                  {s.attempts}
                </Td>
                <Td align="right" className="text-[12.5px] text-muted">
                  {s.lastPlayedAt ? relativeTime(s.lastPlayedAt) : '—'}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>
    </div>
  );
}

// ───────────────────────── Trang ─────────────────────────

export function GameDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const q = useGame(id);
  const update = useUpdateGame(id);
  const dup = useDuplicateGame();
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) || 'results');

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.isPending) return <ListSkeleton rows={8} />;
  const g = q.data;
  const info = GAME_TEMPLATE_INFO[g.template];
  const Icon = TEMPLATE_ICON[g.template];
  const c = COLOR[info.color];
  const st = GAME_STATUS[g.status];

  const toggle = async () => {
    try {
      await update.mutateAsync({ status: g.status === 'PUBLISHED' ? 'CLOSED' : 'PUBLISHED' });
      toast.success(g.status === 'PUBLISHED' ? 'Đã đóng — học sinh không chơi thêm được' : 'Đã mở lại trò chơi');
    } catch (e) {
      toast.error(errMsg(e, 'Không cập nhật được'));
    }
  };

  const tabs: { key: Tab; label: string; icon: typeof BarChart3 }[] = [
    { key: 'results', label: 'Kết quả', icon: BarChart3 },
    { key: 'assign', label: 'Giao cho lớp', icon: CalendarClock },
    { key: 'content', label: 'Nội dung', icon: PencilLine },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href="/teacher/games" className="hover:underline">
            Trò chơi học tập
          </Link>
        }
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-white', c.bg)}>
              <Icon aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 break-words">{g.title}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            <span>{info.name}</span>
            <span>· {g.maxAttempts ? `tối đa ${g.maxAttempts} lượt` : 'không giới hạn lượt'}</span>
            <span>· {g.showAnswers ? 'có xem đáp án' : 'ẩn đáp án'}</span>
          </span>
        }
        actions={
          <>
            <Button
              variant="secondary"
              loading={dup.isPending}
              onClick={async () => {
                try {
                  const copy = await dup.mutateAsync(g.id);
                  router.push(`/teacher/games/${copy.id}?tab=content`);
                } catch (e) {
                  toast.error(errMsg(e, 'Không nhân bản được'));
                }
              }}
            >
              <Copy aria-hidden className="size-4" /> Nhân bản
            </Button>
            {g.classes.length > 0 && (
              <Button variant={g.status === 'PUBLISHED' ? 'secondary' : 'primary'} onClick={toggle} loading={update.isPending}>
                {g.status === 'PUBLISHED' ? <Lock aria-hidden className="size-4" /> : <Unlock aria-hidden className="size-4" />}
                {g.status === 'PUBLISHED' ? 'Đóng trò chơi' : 'Mở cho học sinh'}
              </Button>
            )}
          </>
        }
      />

      <div role="tablist" aria-label="Phần" className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-[14px] font-medium transition-colors',
              tab === t.key ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <t.icon aria-hidden className="size-4" /> {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'results' && <ResultsPanel game={g} />}
        {tab === 'assign' && <AssignPanel game={g} />}
        {tab === 'content' && (
          <GameForm
            key={g.updatedAt}
            template={g.template}
            initial={{ title: g.title, description: g.description ?? '', data: g.data, maxAttempts: g.maxAttempts, showAnswers: g.showAnswers }}
            saving={update.isPending}
            submitLabel="Lưu thay đổi"
            onSubmit={async (v) => {
              try {
                await update.mutateAsync({ ...v });
                toast.success('Đã lưu nội dung');
              } catch (e) {
                toast.error(errMsg(e, 'Không lưu được'));
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
