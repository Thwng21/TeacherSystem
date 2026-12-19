'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Send, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { ASSESSMENT_KIND_LABELS, type AssessmentKind } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { ClassTargetPicker, EditTargetDialog, flattenPicks, targetLabel, type StudentPicks } from './class-target';

export const errMsg = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);

/** "2026-12-20T07:30" (giờ VN) → ISO */
export const localToIso = (v: string) => (v ? new Date(`${v}:00+07:00`).toISOString() : undefined);

/** Màu điểm theo thang 10 (mặc định) */
export function scoreTone(score: number | null | undefined, scale = 10) {
  if (score === null || score === undefined) return 'text-subtle';
  const t = (score / scale) * 10;
  if (t >= 8) return 'text-positive';
  if (t >= 6.5) return 'text-sky-600';
  if (t >= 5) return 'text-warning';
  return 'text-critical';
}

export const fmtScore = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: 2 }));

const KIND_STYLE: Record<AssessmentKind, string> = {
  TX: 'bg-sky-100 text-sky-600 border-sky-600/25',
  GK: 'bg-amber-100 text-amber-600 border-amber-600/25',
  CK: 'bg-coral-100 text-coral-600 border-coral-600/25',
  OTHER: 'bg-ivory-100 text-muted border-ivory-300',
};

export function KindBadge({ kind, className }: { kind: AssessmentKind | null | undefined; className?: string }) {
  const k = kind ?? 'TX';
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-xs border px-1.5 py-px text-[12px] font-semibold leading-5', KIND_STYLE[k], className)}>{ASSESSMENT_KIND_LABELS[k]}</span>;
}

/** Thẻ chọn lớp dạng pill (dùng ở bảng điểm, bài nộp…). */
export function ClassPills({ classes, value, onChange, extra }: { classes: { id: string; name: string }[]; value: string | null; onChange: (id: string) => void; extra?: (id: string) => ReactNode }) {
  return (
    <div role="tablist" aria-label="Chọn lớp" className="flex flex-wrap gap-1.5">
      {classes.map((c) => (
        <button
          key={c.id}
          role="tab"
          aria-selected={c.id === value}
          onClick={() => onChange(c.id)}
          className={cn('h-9 max-w-full truncate rounded-full border px-4 text-[13px] font-medium', c.id === value ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300')}
        >
          {c.name}
          {extra?.(c.id)}
        </button>
      ))}
    </div>
  );
}

interface AssignedClass {
  id: string;
  name: string;
  openAt?: string | null;
  dueAt: string | null;
  allowLate: boolean;
  /** rỗng / không có = cả lớp */
  studentIds?: string[];
}

/** Giao cho lớp / thu hồi — dùng chung cho bài tập, kiểm tra và bài thực hành. */
export function AssignPanel({
  assigned,
  onAssign,
  onUnassign,
  assigning,
  unassigning,
  withOpenAt = false,
  dueLabel = 'Hạn nộp',
  defaultAllowLate = false,
  emptyHint,
  unassignWarning,
  successNote,
  onSetTargets,
  settingTargets = false,
}: {
  assigned: AssignedClass[];
  onAssign: (v: { classIds: string[]; studentIds?: string[]; openAt?: string; dueAt?: string; allowLate: boolean }) => Promise<unknown>;
  /** Có thì cho giao riêng từng học sinh (bấm lớp → chọn học sinh) và đổi người nhận của lớp đã giao */
  onSetTargets?: (classId: string, studentIds: string[]) => Promise<unknown>;
  settingTargets?: boolean;
  onUnassign: (classId: string) => Promise<unknown>;
  assigning: boolean;
  unassigning: boolean;
  withOpenAt?: boolean;
  dueLabel?: string;
  defaultAllowLate?: boolean;
  emptyHint: string;
  unassignWarning: string;
  successNote: string;
}) {
  const classes = useClasses();
  const ids = new Set(assigned.map((c) => c.id));
  const available = (classes.data?.items ?? []).filter((c) => !ids.has(c.id) && c.academicYear.isCurrent);
  const [picked, setPicked] = useState<string[]>([]);
  const [openAt, setOpenAt] = useState('');
  const [due, setDue] = useState('');
  const [allowLate, setAllowLate] = useState(defaultAllowLate);
  const [removing, setRemoving] = useState<AssignedClass | null>(null);
  const [students, setStudents] = useState<StudentPicks>({});
  const [editing, setEditing] = useState<AssignedClass | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!picked.length) return toast.error('Chọn ít nhất một lớp');
    const studentIds = onSetTargets ? flattenPicks(picked, students, (id) => available.find((c) => c.id === id)?.name ?? '') : [];
    if (!studentIds) return;
    try {
      await onAssign({ classIds: picked, ...(studentIds.length ? { studentIds } : {}), openAt: localToIso(openAt), dueAt: localToIso(due), allowLate });
      toast.success(`Đã giao cho ${picked.length} lớp${studentIds.length ? ` (${studentIds.length} học sinh được chọn riêng)` : ''}. ${successNote}`);
      setPicked([]);
      setStudents({});
    } catch (err) {
      toast.error(errMsg(err, 'Không giao được'));
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="min-w-0">
        <SectionRule title="Đã giao cho" aside={`${assigned.length} lớp`} />
        {assigned.length === 0 ? (
          <EmptyState title="Chưa giao cho lớp nào" description={emptyHint} />
        ) : (
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {assigned.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-[17px] font-semibold text-navy-900">{c.name}</p>
                  <p className="text-[12.5px] text-muted">
                    {c.openAt ? `Mở: ${dateTime(c.openAt)} · ` : ''}
                    {c.dueAt ? `${dueLabel}: ${dateTime(c.dueAt)}${c.allowLate ? ' · nhận trễ' : ''}` : 'Không đặt hạn'}
                    {onSetTargets && <span className={cn('ml-1.5 font-medium', c.studentIds?.length ? 'text-sky-700' : 'text-muted')}>· {targetLabel(c.studentIds)}</span>}
                  </p>
                </div>
                {onSetTargets && (
                  <Button variant="ghost" size="sm" onClick={() => setEditing(c)} aria-label={`Đổi người nhận lớp ${c.name}`} title="Giao cho cả lớp hoặc chọn từng học sinh">
                    <UserCheck aria-hidden className="size-4" /> <span className="hidden sm:inline">Người nhận</span>
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => setRemoving(c)} aria-label={`Thu hồi khỏi lớp ${c.name}`}>
                  <X aria-hidden className="size-4" /> Thu hồi
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="min-w-0">
        <SectionRule title="Giao thêm lớp" />
        <form onSubmit={submit} className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4">
          {classes.isPending ? (
            <ListSkeleton rows={3} />
          ) : available.length === 0 ? (
            <p className="text-sm text-muted">{ids.size ? 'Đã giao cho tất cả các lớp năm học hiện tại.' : 'Chưa có lớp nào trong năm học hiện tại.'}</p>
          ) : onSetTargets ? (
            <ClassTargetPicker classes={available} picked={picked} onPicked={setPicked} students={students} onStudents={setStudents} />
          ) : (
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">Chọn lớp</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {available.map((c) => {
                  const on = picked.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={cn('flex min-w-0 cursor-pointer items-center gap-2 rounded-xs border px-3 py-2 text-sm transition-colors', on ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 hover:border-navy-300')}
                    >
                      <input type="checkbox" className="size-4 shrink-0 accent-navy-700" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} />
                      <span className="min-w-0 truncate font-medium">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <div className={cn('grid gap-3', withOpenAt && 'sm:grid-cols-2')}>
            {withOpenAt && (
              <Field label="Mở bài lúc" hint="Trống = mở ngay.">
                {(p) => <Input {...p} type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} />}
              </Field>
            )}
            <Field label={dueLabel} hint="Trống = không đặt hạn.">
              {(p) => <Input {...p} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-navy-700" checked={allowLate} onChange={(e) => setAllowLate(e.target.checked)} /> Vẫn nhận bài sau hạn (đánh dấu nộp trễ)
          </label>
          <Button type="submit" loading={assigning} disabled={!picked.length}>
            <Send aria-hidden className="size-4" /> Giao cho {picked.length || ''} lớp
          </Button>
        </form>
      </section>

      {onSetTargets && (
        <EditTargetDialog
          target={editing}
          onClose={() => setEditing(null)}
          saving={settingTargets}
          onSave={async (studentIds) => {
            if (!editing) return;
            try {
              await onSetTargets(editing.id, studentIds);
              toast.success(studentIds.length ? `Đã giao riêng cho ${studentIds.length} học sinh lớp ${editing.name}` : `Đã giao cho cả lớp ${editing.name}`);
              setEditing(null);
            } catch (e) {
              toast.error(errMsg(e, 'Không đổi được người nhận'));
            }
          }}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Thu hồi khỏi lớp ${removing?.name}?`}
        tone="danger"
        confirmLabel="Thu hồi"
        loading={unassigning}
        description={unassignWarning}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await onUnassign(removing.id);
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

/** Hộp số liệu nhỏ */
export function Stat({ label, value, sub, tone, bar }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; bar?: number }) {
  return (
    <div className="min-w-0 rounded-sm border border-ivory-300 bg-white p-4">
      <p className="truncate text-[12px] text-muted">{label}</p>
      <p className={cn('tabular font-serif text-[26px] font-semibold leading-9 text-navy-900', tone)}>
        {value}
        {sub && <span className="text-[15px] text-subtle">{sub}</span>}
      </p>
      {bar !== undefined && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200">
          <div className="h-full bg-sky-600 transition-all" style={{ width: `${Math.max(0, Math.min(100, bar))}%` }} />
        </div>
      )}
    </div>
  );
}
