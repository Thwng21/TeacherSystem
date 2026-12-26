'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Maximize2, Minus, Plus, Shuffle, Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { GROUP_MAX, GROUP_MIN, makeGroups, moveToGroup, type ClassGroup, type GroupStrategy } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { useGivePoints } from '@/features/conduct/conduct-page';
import { pointTone, signed } from '@/features/conduct/conduct-parts';
import { cn } from '@/lib/cn';
import { useReasons } from '@/features/settings/api';
import { useGroups, useSaveGroups, type GroupMember } from './classroom-api';

const WAYS: [GroupStrategy, string, string][] = [
  ['MIXED', 'Trộn đều', 'Nhóm nào cũng có em khá, em yếu, có nam có nữ'],
  ['RANDOM', 'Ngẫu nhiên', 'Bốc thăm, không xét điểm'],
  ['LEVEL', 'Cùng sức học', 'Để giao bài khó dễ khác nhau; nhóm 1 khá nhất'],
];
const HEADS = ['border-sky-600', 'border-coral-600', 'border-leaf-600', 'border-grape-600', 'border-amber-600', 'border-teal-600', 'border-rose-600', 'border-chalk-700'];
const head = (i: number) => HEADS[i % HEADS.length];
// Lý do hợp với việc nhóm đứng trước
const GROUP_REASON = 'Làm việc nhóm tốt';

/** Màn chiếu: chữ lớn, chỉ có tên và nhóm trưởng, không có điểm. */
function Projector({ groups, byId, title, onClose }: { groups: ClassGroup[]; byId: Map<string, GroupMember>; title: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    el?.focus();
    // Trình duyệt không cho toàn màn hình thì vẫn phủ kín trang
    el?.requestFullscreen?.().catch(() => undefined);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const full = () => !document.fullscreenElement && onClose();
    window.addEventListener('keydown', key);
    document.addEventListener('fullscreenchange', full);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('fullscreenchange', full);
      document.body.style.overflow = '';
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, [onClose]);
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 overflow-y-auto bg-navy-900 p-4 outline-none sm:p-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="font-serif text-[26px] font-semibold text-ivory-50 sm:text-[38px]">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Đóng màn chiếu" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-ivory-50 hover:bg-white/20">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
        {groups.map((g, i) => (
          <section key={i} className="overflow-hidden rounded-2xl bg-ivory-50">
            <h3 className={cn('border-t-[6px] px-5 pb-1 pt-3 font-serif text-[26px] font-semibold text-navy-900', head(i))}>Nhóm {i + 1}</h3>
            <ul className="space-y-1 px-5 py-3 text-[20px] font-medium leading-8 sm:text-[23px]">
              {g.members
                .map((id) => byId.get(id)!)
                .filter((s) => !s.absent)
                .map((s) => (
                  <li key={s.id} className="flex items-center gap-2">
                    {s.fullName}
                    {g.leader === s.id && <Crown aria-label="Nhóm trưởng" className="size-5 shrink-0 text-amber-600" />}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>,
    document.body,
  );
}

export function GroupMode({ classId, className, entryId, date }: { classId: string; className: string; entryId: string; /** Có giá trị khi ghi cho ngày khác hôm nay */ date?: string }) {
  const reasons = [...useReasons()].sort((a, b) => Number(b.reason === GROUP_REASON) - Number(a.reason === GROUP_REASON));
  const q = useGroups(classId, entryId);
  const save = useSaveGroups(classId, entryId);
  const { give, pending } = useGivePoints(classId);
  const [count, setCount] = useState<number | null>(null);
  const [how, setHow] = useState<GroupStrategy>('MIXED');
  const [picked, setPicked] = useState<string | null>(null);
  const [scoring, setScoring] = useState<number | null>(null);
  const [show, setShow] = useState(false);
  const close = useRef(() => setShow(false)).current;

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={5} />;
  const { students, groups } = q.data;
  const byId = new Map(students.map((s) => [s.id, s]));
  const here = students.filter((s) => !s.absent);
  const max = Math.max(GROUP_MIN, Math.min(GROUP_MAX, Math.floor(here.length / 2)));
  const n = Math.min(max, count ?? (groups.length || Math.max(GROUP_MIN, Math.round(here.length / 5))));
  const lo = Math.floor(here.length / n);
  const hi = Math.ceil(here.length / n);
  const placed = new Set(groups.flatMap((g) => g.members));
  const free = here.filter((s) => !placed.has(s.id));
  const chosen = picked ? byId.get(picked) : undefined;
  const at = groups.findIndex((g) => picked !== null && g.members.includes(picked));

  const put = (next: ClassGroup[], undo?: ClassGroup[]) =>
    save.mutate(next, {
      onSuccess: () => undo && toast.success(`Đã chia ${next.length} nhóm`, undo.length ? { duration: 8000, action: { label: 'Lấy lại cách cũ', onClick: () => put(undo) } } : undefined),
      onError: (e) => toast.error(errMsg(e, 'Không lưu được nhóm')),
    });
  const tap = (id: string) => setPicked(picked === id ? null : id);
  const chip = (s: GroupMember, leader: boolean) => (
    <button
      key={s.id}
      type="button"
      aria-pressed={picked === s.id}
      onClick={() => tap(s.id)}
      className={cn(
        'inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-xs border px-2.5 py-1 text-left text-[13.5px]',
        picked === s.id ? 'border-navy-700 bg-white ring-2 ring-navy-700' : 'border-ivory-300 bg-white hover:border-navy-300',
        s.absent && 'text-subtle',
      )}
    >
      {leader && <Crown aria-label="Nhóm trưởng" className="size-3.5 shrink-0 text-amber-600" />}
      <span className="break-words">{s.fullName}</span>
      {s.absent && <span className="text-[12px] text-coral-600">vắng</span>}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div>
          <p className="mb-1 text-[13px] font-medium">Số nhóm</p>
          <div className="flex items-center gap-1">
            <Button variant="secondary" className="px-2.5" aria-label="Bớt một nhóm" disabled={n <= GROUP_MIN} onClick={() => setCount(n - 1)}>
              <Minus aria-hidden className="size-4" />
            </Button>
            <span className="tabular w-10 text-center font-serif text-[20px] font-semibold" aria-live="polite">
              {n}
            </span>
            <Button variant="secondary" className="px-2.5" aria-label="Thêm một nhóm" disabled={n >= max} onClick={() => setCount(n + 1)}>
              <Plus aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-[13px] font-medium">Cách chia</p>
          <div role="group" aria-label="Cách chia" className="flex flex-wrap gap-1.5">
            {WAYS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={how === k} onClick={() => setHow(k)} className={cn('h-10 rounded-xs border px-3 text-[13.5px] font-medium', how === k ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300')}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <Button
          disabled={here.length < GROUP_MIN}
          onClick={() => {
            setPicked(null);
            put(makeGroups(here, n, how), groups);
          }}
        >
          <Shuffle aria-hidden className="size-4" /> {groups.length ? 'Chia lại' : 'Chia nhóm'}
        </Button>
      </div>
      <p className="text-[13px] text-muted">
        {WAYS.find(([k]) => k === how)![2]}. {here.length} em có mặt, mỗi nhóm {lo === hi ? lo : `${lo} đến ${hi}`} em.
        {students.length > here.length && ` Đã bỏ qua ${students.length - here.length} em vắng.`}
      </p>

      {groups.length > 0 && (
        <>
          <div className="flex min-h-10 flex-wrap items-center gap-2 border-t border-ivory-200 pt-3">
            {chosen ? (
              <>
                <span className="text-[13.5px]">
                  <b>{chosen.fullName}</b>: chọn nhóm muốn chuyển tới
                </span>
                {at >= 0 && (
                  <Button size="sm" variant="secondary" onClick={() => (put(groups.map((g, i) => (i === at ? { ...g, leader: g.leader === chosen.id ? null : chosen.id } : g))), setPicked(null))}>
                    <Crown aria-hidden className="size-3.5 text-amber-600" /> {groups[at].leader === chosen.id ? 'Thôi làm nhóm trưởng' : 'Làm nhóm trưởng'}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                  Bỏ chọn
                </Button>
              </>
            ) : (
              <>
                <span className="text-[13.5px] text-muted">Chạm tên một em để chuyển nhóm hoặc chọn nhóm trưởng.</span>
                <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setShow(true)}>
                  <Maximize2 aria-hidden className="size-3.5" /> Chiếu lên bảng
                </Button>
              </>
            )}
          </div>
          {free.length > 0 && (
            <div className="rounded-sm bg-sun-100 p-3">
              <p className="mb-2 text-[13.5px] font-medium">Chưa có nhóm</p>
              <div className="flex flex-wrap gap-1.5">{free.map((s) => chip(s, false))}</div>
            </div>
          )}
          <ol className="grid gap-3 sm:grid-cols-2">
            {groups.map((g, i) => (
              <li key={i} className="flex min-w-0 flex-col overflow-hidden rounded-sm border border-ivory-300 bg-ivory-50">
                <div className={cn('flex items-center justify-between gap-2 border-t-4 px-3 py-2 text-navy-900', head(i))}>
                  <span className="font-semibold">
                    Nhóm {i + 1} <span className="tabular text-[13px] font-normal opacity-85">· {g.members.filter((id) => !byId.get(id)?.absent).length} em</span>
                  </span>
                  <button type="button" onClick={() => setScoring(i)} disabled={!g.members.length} className="inline-flex h-8 items-center gap-1 rounded-xs border border-ivory-300 bg-white px-2.5 text-[13px] font-medium hover:border-navy-300 disabled:opacity-50" aria-label={`Cộng điểm nhóm ${i + 1}`}>
                    <Star aria-hidden className="size-3.5" /> Cộng điểm
                  </button>
                </div>
                <div className="flex flex-1 flex-wrap content-start gap-1.5 p-3">
                  {g.members.map((id) => chip(byId.get(id)!, g.leader === id))}
                  {!g.members.length && <span className="text-[13px] text-muted">Chưa có em nào</span>}
                </div>
                {chosen && at !== i && (
                  <button
                    type="button"
                    onClick={() => {
                      put(moveToGroup(groups, chosen.id, i));
                      setPicked(null);
                    }}
                    className="m-3 mt-0 min-h-10 rounded-xs border border-dashed border-navy-700 px-3 text-[13.5px] font-medium text-navy-700 hover:bg-navy-100"
                  >
                    Chuyển vào nhóm {i + 1}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <p className="text-[12.5px] text-subtle">Cách chia được lưu cho lớp này, tiết sau mở lại vẫn còn.</p>
        </>
      )}

      <Dialog open={scoring !== null} onClose={() => setScoring(null)} title={`Nhóm ${(scoring ?? 0) + 1}`} description="Mỗi em có mặt trong nhóm được ghi điểm như nhau.">
        <div className="flex flex-wrap gap-2">
          {reasons.map((p) => (
            <Button
              key={p.reason}
              variant="secondary"
              disabled={pending}
              className="h-auto min-h-10 max-w-full whitespace-normal text-left"
              onClick={async () => {
                const ids = groups[scoring!].members.filter((id) => !byId.get(id)?.absent);
                if (!ids.length) return void toast.error('Cả nhóm vắng');
                if (await give({ studentIds: ids, points: p.points, reason: p.reason, ...(date ? { date } : {}) }, `nhóm ${scoring! + 1}, ${ids.length} em`)) setScoring(null);
              }}
            >
              <b className={cn('tabular', pointTone(p.points))}>{signed(p.points)}</b> {p.reason}
            </Button>
          ))}
        </div>
      </Dialog>
      {show && <Projector groups={groups} byId={byId} title={`Lớp ${className}`} onClose={close} />}
    </div>
  );
}
