'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ClipboardPaste, EyeOff, Info, Maximize, MonitorDot, Pause, Play, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { hhmm } from '@/features/schedule/week-utils';
import { cn } from '@/lib/cn';
import { useAssignment } from './api';
import { useMonitor, useSaveOptions, type FocusKind, type MonitorRow } from './extras-api';
import { ClassPills, errMsg, Stat } from './shared-ui';

const KIND: Record<FocusKind, { label: string; icon: typeof EyeOff }> = {
  HIDDEN: { label: 'Chuyển sang trang hoặc ứng dụng khác', icon: EyeOff },
  BLUR: { label: 'Bấm ra ngoài cửa sổ làm bài', icon: EyeOff },
  FULLSCREEN: { label: 'Thoát toàn màn hình', icon: Maximize },
  PASTE: { label: 'Dán nội dung vào bài', icon: ClipboardPaste },
};
const STATE = { DOING: { label: 'Đang làm', tone: 'navy' }, DONE: { label: 'Đã nộp', tone: 'positive' }, NONE: { label: 'Chưa vào', tone: 'neutral' } } as const;

type SortKey = 'attention' | 'number' | 'progress';

const span = (s: number) => (s < 60 ? `${s} giây` : `${Math.floor(s / 60)} phút${s % 60 ? ` ${s % 60} giây` : ''}`);
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
/** Mức cần để ý: rời lâu hoặc nhiều lần. */
const flagged = (r: MonitorRow) => r.awaySeconds >= 30 || r.leaves >= 3 || r.pastes > 0;

export function MonitorPage({ id }: { id: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const a = useAssignment(id);
  const [live, setLive] = useState(true);
  const classes = a.data?.classes.map((c) => ({ id: c.id, name: c.name })) ?? [];
  const classId = classes.find((c) => c.id === params.get('class'))?.id ?? classes[0]?.id ?? null;
  const q = useMonitor(id, classId, live);
  const save = useSaveOptions(id);

  if (a.isError) return <ErrorState error={a.error} onRetry={() => a.refetch()} />;
  if (a.isPending) return <ListSkeleton rows={8} />;

  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href={`/teacher/assignments/${id}`} className="hover:underline">
            {a.data.title}
          </Link>
        }
        title="Theo dõi lớp làm bài"
        description="Tiến độ của từng em, cập nhật 5 giây một lần."
        actions={
          classId && (
            <Button variant="secondary" onClick={() => setLive((v) => !v)}>
              {live ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />} {live ? 'Tạm dừng cập nhật' : 'Cập nhật tiếp'}
            </Button>
          )
        }
      />
      {!classId ? (
        <EmptyState
          className="mt-8"
          icon={<Users aria-hidden />}
          title="Bài chưa giao cho lớp nào"
          description="Giao bài cho lớp trước, rồi mở lại trang này khi học sinh bắt đầu làm."
          action={
            <Link href={`/teacher/assignments/${id}?tab=assign`} className={buttonClass('primary', 'sm')}>
              Giao cho lớp
            </Link>
          }
        />
      ) : (
        <div className="mt-5">
          {classes.length > 1 && <ClassPills classes={classes} value={classId} onChange={(c) => router.replace(`/teacher/assignments/${id}/monitor?class=${c}`, { scroll: false })} />}
          {q.isError && <ErrorState className="mt-4" error={q.error} onRetry={() => q.refetch()} />}
          {q.isPending && <ListSkeleton rows={8} />}
          {q.data && (
            <>
              {!q.data.options.monitorFocus && (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-sm border border-ivory-300 bg-sun-100 px-4 py-3">
                  <Info aria-hidden className="size-5 shrink-0 text-amber-600" />
                  <p className="min-w-0 flex-1 basis-64 text-[14px] text-navy-900">Bài này chưa bật theo dõi rời màn hình nên trang chỉ hiện tiến độ làm bài.</p>
                  <Button
                    size="sm"
                    loading={save.isPending}
                    onClick={async () => {
                      try {
                        await save.mutateAsync({ monitorFocus: true });
                        toast.success('Đã bật. Em nào đang làm cần tải lại trang để áp dụng.');
                      } catch (e) {
                        toast.error(errMsg(e, 'Không bật được'));
                      }
                    }}
                  >
                    Bật theo dõi
                  </Button>
                </div>
              )}
              <Board key={classId} rows={q.data.rows} total={q.data.assignment.questions} serverTime={q.data.serverTime} at={q.dataUpdatedAt} watching={q.data.options.monitorFocus} live={live} />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Board({ rows, total, serverTime, at, watching, live }: { rows: MonitorRow[]; total: number; serverTime: string; at: number; watching: boolean; live: boolean }) {
  const [sort, setSort] = useState<SortKey>('attention');
  const [only, setOnly] = useState<'ALL' | MonitorRow['state'] | 'FLAG'>('ALL');
  const [open, setOpen] = useState<string | null>(null);
  // Đồng hồ chạy theo giờ máy chủ, không theo giờ máy giáo viên
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const server = new Date(serverTime).getTime() + Math.max(0, now - at);

  const doing = rows.filter((r) => r.state === 'DOING').length;
  const done = rows.filter((r) => r.state === 'DONE').length;
  const flags = rows.filter(flagged).length;
  const shown = useMemo(() => {
    const list = rows.filter((r) => only === 'ALL' || (only === 'FLAG' ? flagged(r) : r.state === only));
    const n = (r: MonitorRow) => r.studentNumber ?? 999;
    return [...list].sort((x, y) =>
      sort === 'number' ? n(x) - n(y) : sort === 'progress' ? y.answered - x.answered || n(x) - n(y) : Number(flagged(y)) - Number(flagged(x)) || y.awaySeconds - x.awaySeconds || y.leaves - x.leaves || n(x) - n(y),
    );
  }, [rows, only, sort]);

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Đang làm" value={doing} sub={`/${rows.length}`} />
        <Stat label="Đã nộp" value={done} sub={`/${rows.length}`} bar={rows.length ? (done / rows.length) * 100 : 0} />
        <Stat label="Chưa vào" value={rows.length - doing - done} />
        <Stat label="Cần để ý" value={watching ? flags : '—'} tone={flags ? 'text-coral-600' : undefined} />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Select aria-label="Lọc" value={only} onChange={(e) => setOnly(e.target.value as typeof only)} className="!w-auto">
          <option value="ALL">Tất cả ({rows.length})</option>
          <option value="DOING">Đang làm ({doing})</option>
          <option value="DONE">Đã nộp ({done})</option>
          <option value="NONE">Chưa vào ({rows.length - doing - done})</option>
          {watching && <option value="FLAG">Cần để ý ({flags})</option>}
        </Select>
        <Select aria-label="Sắp xếp" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="!w-auto">
          <option value="attention">Cần để ý lên trước</option>
          <option value="number">Theo số thứ tự</option>
          <option value="progress">Làm được nhiều lên trước</option>
        </Select>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted sm:ml-auto">
          <MonitorDot aria-hidden className={cn('size-4', live ? 'text-leaf-600' : 'text-subtle')} /> {live ? 'Đang cập nhật trực tiếp' : 'Đã tạm dừng'}
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-muted">Không có em nào.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ivory-200 overflow-hidden rounded-sm border border-ivory-300 bg-white">
          {shown.map((r) => {
            const left = r.deadline ? Math.max(0, Math.floor((new Date(r.deadline).getTime() - server) / 1000)) : null;
            const last = r.events[r.events.length - 1];
            // Lần rời cuối vẫn đang kéo dài tới lúc này
            const awayNow = r.state === 'DOING' && !!last && last.kind !== 'PASTE' && server - (new Date(last.leftAt).getTime() + last.seconds * 1000) < 14_000 && last.seconds >= 10;
            const expanded = open === r.studentId;
            return (
              <li key={r.studentId} className={cn(watching && flagged(r) && 'bg-coral-100/40')}>
                <button
                  type="button"
                  disabled={!r.events.length}
                  aria-expanded={r.events.length ? expanded : undefined}
                  onClick={() => setOpen(expanded ? null : r.studentId)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-left disabled:cursor-default sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_20px]"
                >
                  <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                      <span className="tabular w-5 shrink-0 text-right text-[13px] text-subtle">{r.studentNumber ?? ''}</span>
                      <span className="truncate font-medium text-ink">{r.fullName}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 pl-7 text-[12.5px] text-muted">
                      <Badge tone={STATE[r.state].tone}>{STATE[r.state].label}</Badge>
                      {r.state === 'DOING' && left !== null && <span className={cn('tabular', left < 120 && 'font-semibold text-coral-600')}>còn {clock(left)}</span>}
                      {r.state === 'DONE' && r.submittedAt && <span>lúc {hhmm(r.submittedAt)}</span>}
                      {r.attemptNo > 1 && <span>lần {r.attemptNo}</span>}
                    </span>
                  </span>
                  <span className="text-[13px]">
                    {r.state === 'NONE' ? (
                      <span className="text-subtle">—</span>
                    ) : (
                      <>
                        <span className="tabular">
                          {r.answered}/{total} câu
                        </span>
                        <span className="mt-1 hidden h-1.5 overflow-hidden rounded-full bg-ivory-200 sm:block">
                          <span className="block h-full bg-sky-600" style={{ width: `${total ? (r.answered / total) * 100 : 0}%` }} />
                        </span>
                      </>
                    )}
                  </span>
                  <span className="col-span-2 pl-7 text-[13px] sm:col-span-1 sm:pl-0">
                    {!watching && !r.events.length ? null : awayNow ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-coral-600">
                        <EyeOff aria-hidden className="size-4" /> Đang ở ngoài {span(last.seconds)}
                      </span>
                    ) : r.leaves || r.pastes ? (
                      <span className={cn('inline-flex flex-wrap items-center gap-x-1.5', flagged(r) ? 'font-medium text-coral-600' : 'text-muted')}>
                        {flagged(r) && <AlertTriangle aria-hidden className="size-4" />}
                        {[r.leaves && `Rời ${r.leaves} lần, tổng ${span(r.awaySeconds)}`, r.pastes && `dán ${r.pastes} lần`].filter(Boolean).join(', ')}
                      </span>
                    ) : r.state === 'NONE' ? null : (
                      <span className="text-leaf-600">Không rời màn hình</span>
                    )}
                  </span>
                  <span className="hidden sm:block">{r.events.length > 0 && <ChevronDown aria-hidden className={cn('size-4 text-subtle transition-transform', expanded && 'rotate-180')} />}</span>
                </button>
                {expanded && (
                  <ol className="space-y-1.5 border-t border-ivory-200 bg-ivory-50 px-4 py-3 pl-11 text-[13.5px]">
                    {r.startedAt && <li className="text-muted">{hhmm(r.startedAt)} bắt đầu làm</li>}
                    {r.events.map((e) => {
                      const Icon = KIND[e.kind].icon;
                      return (
                        <li key={e.id} className="flex flex-wrap items-center gap-x-2">
                          <span className="tabular text-muted">{hhmm(e.leftAt)}</span>
                          <Icon aria-hidden className="size-4 text-coral-600" /> {KIND[e.kind].label}
                          {e.kind !== 'PASTE' && <span className="text-muted">({e.seconds ? span(e.seconds) : 'dưới 1 giây'})</span>}
                        </li>
                      );
                    })}
                    {r.submittedAt && <li className="text-muted">{hhmm(r.submittedAt)} nộp bài</li>}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-muted">“Cần để ý” là các em rời màn hình tổng cộng từ 30 giây, rời từ 3 lần, hoặc có dán nội dung. Rời màn hình có thể do máy hiện thông báo, mất mạng hoặc bấm nhầm. Thầy cô nên hỏi lại học sinh trước khi kết luận.</p>
    </>
  );
}
