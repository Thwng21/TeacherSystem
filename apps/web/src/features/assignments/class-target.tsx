'use client';

/**
 * Chọn người nhận khi giao bài / trò chơi: chọn lớp, rồi với mỗi lớp chọn "Cả lớp" hoặc bấm "Chọn học sinh"
 * để giao riêng cho một số em. Dùng chung cho bài tập, kiểm tra và trò chơi học tập.
 */
import { useMemo, useState } from 'react';
import { Search, UserCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ListSkeleton } from '@/components/ui/states';
import { useRoster } from '@/features/classes/api';
import { cn } from '@/lib/cn';

/** Lớp → danh sách học sinh được chọn; lớp không có trong map (hoặc null) = giao cả lớp. */
export type StudentPicks = Record<string, string[] | null>;

/** Danh sách học sinh của lớp có ô chọn, tìm theo tên. */
export function RosterChecklist({ classId, value, onChange }: { classId: string; value: string[]; onChange: (ids: string[]) => void }) {
  const roster = useRoster(classId);
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const all = roster.data ?? [];
    const s = q.trim().toLocaleLowerCase('vi');
    return s ? all.filter((r) => r.fullName.toLocaleLowerCase('vi').includes(s) || r.studentCode.toLocaleLowerCase('vi').includes(s)) : all;
  }, [roster.data, q]);
  if (roster.isPending) return <ListSkeleton rows={4} />;
  const all = roster.data ?? [];
  if (!all.length) return <p className="text-[13px] text-muted">Lớp chưa có học sinh.</p>;
  const set = new Set(value);
  const toggle = (id: string) => onChange(set.has(id) ? value.filter((x) => x !== id) : [...value, id]);
  const shown = rows.map((r) => r.studentId);
  const allShown = shown.length > 0 && shown.every((id) => set.has(id));
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm tên / mã học sinh"
            aria-label="Tìm học sinh"
            className="h-8 w-full rounded-xs border border-ivory-300 bg-white pl-8 pr-2 text-[13px] outline-none focus:border-sky-600"
          />
        </label>
        <button
          type="button"
          onClick={() => onChange(allShown ? value.filter((id) => !shown.includes(id)) : [...new Set([...value, ...shown])])}
          className="h-8 rounded-xs border border-ivory-300 bg-white px-2.5 text-[12.5px] font-medium hover:bg-ivory-100"
        >
          {allShown ? 'Bỏ chọn' : 'Chọn'} {q.trim() ? 'các em đang hiện' : 'tất cả'}
        </button>
        <span className="tabular text-[12.5px] text-muted" aria-live="polite">
          Đã chọn <b className="text-ink">{value.length}</b>/{all.length}
        </span>
      </div>
      <ul className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto rounded-xs border border-ivory-200 bg-ivory-50 p-1.5 sm:grid-cols-2">
        {rows.map((r, i) => {
          const on = set.has(r.studentId);
          return (
            <li key={r.studentId}>
              <label className={cn('flex min-w-0 cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-[13px]', on ? 'bg-sky-100 text-navy-900' : 'hover:bg-white')}>
                <input type="checkbox" className="size-4 shrink-0 accent-sky-600" checked={on} onChange={() => toggle(r.studentId)} />
                <span className="tabular w-6 shrink-0 text-right text-[12px] text-subtle">{r.studentNumber ?? i + 1}</span>
                <span className="min-w-0 truncate font-medium">{r.fullName}</span>
              </label>
            </li>
          );
        })}
        {!rows.length && <li className="px-2 py-3 text-[13px] text-muted">Không có học sinh khớp “{q}”.</li>}
      </ul>
    </div>
  );
}

/** Chọn lớp + (tuỳ chọn) từng học sinh trong lớp. */
export function ClassTargetPicker({
  classes,
  picked,
  onPicked,
  students,
  onStudents,
}: {
  classes: { id: string; name: string }[];
  picked: string[];
  onPicked: (ids: string[]) => void;
  students: StudentPicks;
  onStudents: (s: StudentPicks) => void;
}) {
  const togglePick = (id: string) => {
    if (picked.includes(id)) {
      onPicked(picked.filter((x) => x !== id));
      const next = { ...students };
      delete next[id];
      onStudents(next);
    } else onPicked([...picked, id]);
  };
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-[13px] font-medium">Chọn lớp</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {classes.map((c) => {
          const on = picked.includes(c.id);
          return (
            <label
              key={c.id}
              className={cn('flex min-w-0 cursor-pointer items-center gap-2 rounded-xs border px-3 py-2 text-sm transition-colors', on ? 'border-navy-700 bg-navy-100' : 'border-ivory-300 hover:border-navy-300')}
            >
              <input type="checkbox" className="size-4 shrink-0 accent-navy-700" checked={on} onChange={() => togglePick(c.id)} />
              <span className="min-w-0 truncate font-medium">{c.name}</span>
            </label>
          );
        })}
      </div>
      {picked.map((id) => {
        const c = classes.find((x) => x.id === id);
        if (!c) return null;
        const sel = students[id];
        const some = Array.isArray(sel);
        return (
          <div key={id} className="rounded-sm border border-ivory-300 bg-white p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 truncate font-serif text-[15px] font-semibold text-navy-900">{c.name}</span>
              <span className="ml-auto inline-flex rounded-xs border border-ivory-300 text-[12.5px]" role="group" aria-label={`Người nhận lớp ${c.name}`}>
                <button
                  type="button"
                  aria-pressed={!some}
                  onClick={() => {
                    const next = { ...students };
                    delete next[id];
                    onStudents(next);
                  }}
                  className={cn('inline-flex items-center gap-1 rounded-l-xs px-2.5 py-1', !some ? 'bg-navy-700 font-medium text-white' : 'hover:bg-ivory-100')}
                >
                  <Users aria-hidden className="size-3.5" /> Cả lớp
                </button>
                <button
                  type="button"
                  aria-pressed={some}
                  onClick={() => !some && onStudents({ ...students, [id]: [] })}
                  className={cn('inline-flex items-center gap-1 rounded-r-xs border-l border-ivory-300 px-2.5 py-1', some ? 'bg-sky-600 font-medium text-white' : 'hover:bg-ivory-100')}
                >
                  <UserCheck aria-hidden className="size-3.5" /> Chọn học sinh{some ? ` (${sel.length})` : ''}
                </button>
              </span>
            </div>
            {some && (
              <div className="mt-2">
                <RosterChecklist classId={id} value={sel} onChange={(ids) => onStudents({ ...students, [id]: ids })} />
              </div>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/** Gom lựa chọn thành danh sách studentIds gửi API; báo lỗi nếu lớp đang ở chế độ "Chọn học sinh" mà chưa chọn em nào. */
export function flattenPicks(picked: string[], students: StudentPicks, nameOf: (id: string) => string): string[] | null {
  const ids: string[] = [];
  for (const id of picked) {
    const sel = students[id];
    if (!Array.isArray(sel)) continue;
    if (!sel.length) {
      toast.error(`Lớp ${nameOf(id)}: chọn ít nhất một học sinh, hoặc chọn “Cả lớp”`);
      return null;
    }
    ids.push(...sel);
  }
  return ids;
}

/** Mô tả người nhận của một lớp đã giao. */
export function targetLabel(studentIds?: string[]) {
  return studentIds?.length ? `${studentIds.length} học sinh` : 'Cả lớp';
}

/** Hộp thoại đổi người nhận của một lớp đã giao (cả lớp ↔ từng em). */
export function EditTargetDialog({
  target,
  onClose,
  onSave,
  saving,
}: {
  target: { id: string; name: string; studentIds?: string[] } | null;
  onClose: () => void;
  onSave: (studentIds: string[]) => Promise<unknown>;
  saving: boolean;
}) {
  return (
    <Dialog open={!!target} onClose={onClose} size="lg" title={target ? `Người nhận — lớp ${target.name}` : ''} description="Giao cho cả lớp, hoặc chỉ một số em (các em khác sẽ không thấy bài).">
      {target && <EditTargetBody key={target.id} target={target} onClose={onClose} onSave={onSave} saving={saving} />}
    </Dialog>
  );
}

function EditTargetBody({ target, onClose, onSave, saving }: { target: { id: string; name: string; studentIds?: string[] }; onClose: () => void; onSave: (ids: string[]) => Promise<unknown>; saving: boolean }) {
  const [some, setSome] = useState(!!target.studentIds?.length);
  const [ids, setIds] = useState<string[]>(target.studentIds ?? []);
  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-xs border border-ivory-300 text-[13px]" role="group" aria-label="Người nhận">
        <button type="button" aria-pressed={!some} onClick={() => setSome(false)} className={cn('inline-flex items-center gap-1 rounded-l-xs px-3 py-1.5', !some ? 'bg-navy-700 font-medium text-white' : 'hover:bg-ivory-100')}>
          <Users aria-hidden className="size-4" /> Cả lớp
        </button>
        <button type="button" aria-pressed={some} onClick={() => setSome(true)} className={cn('inline-flex items-center gap-1 rounded-r-xs border-l border-ivory-300 px-3 py-1.5', some ? 'bg-sky-600 font-medium text-white' : 'hover:bg-ivory-100')}>
          <UserCheck aria-hidden className="size-4" /> Chọn học sinh
        </button>
      </div>
      {some && <RosterChecklist classId={target.id} value={ids} onChange={setIds} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onClose}>
          Huỷ
        </Button>
        <Button
          loading={saving}
          onClick={async () => {
            if (some && !ids.length) return toast.error('Chọn ít nhất một học sinh, hoặc chọn “Cả lớp”');
            await onSave(some ? ids : []);
          }}
        >
          Lưu người nhận
        </Button>
      </div>
    </div>
  );
}
