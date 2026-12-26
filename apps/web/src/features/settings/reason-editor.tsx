'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CONDUCT_MAX_POINTS, CONDUCT_PRESETS, defaultReasons, REASON_LENGTH, REASONS_MAX, sameReason, type PointReason } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { useSaveSettings } from './api';

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
const POINTS = Array.from({ length: CONDUCT_MAX_POINTS }, (_, i) => i + 1);
const isPreset = (r: string) => CONDUCT_PRESETS.some((p) => sameReason(p.reason, r));

/** Danh sách lý do cộng, trừ điểm bấm nhanh: thêm, bỏ, đổi điểm, đổi thứ tự. */
export function ReasonEditor({ saved }: { saved: PointReason[] }) {
  const save = useSaveSettings();
  const [list, setList] = useState(saved);
  const [text, setText] = useState('');
  const [points, setPoints] = useState('1');
  const dirty = JSON.stringify(list) !== JSON.stringify(saved);
  const removed = CONDUCT_PRESETS.filter((p) => !list.some((r) => sameReason(r.reason, p.reason)));
  const full = list.length >= REASONS_MAX;

  const move = (i: number, by: number) => {
    const n = [...list];
    [n[i], n[i + by]] = [n[i + by], n[i]];
    setList(n);
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    const reason = text.replace(/\s+/g, ' ').trim();
    if (!reason) return;
    if (list.some((r) => sameReason(r.reason, reason))) {
      toast.error('Lý do này đã có trong danh sách');
      return;
    }
    setList([...list, { reason, points: Number(points) }]);
    setText('');
  };

  return (
    <div>
      <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-200">
        {list.map((r, i) => (
          <li key={r.reason} className="flex items-center gap-2 px-3 py-1.5">
            <select
              aria-label={`Điểm của ${r.reason}`}
              value={r.points}
              onChange={(e) => setList(list.map((x, j) => (j === i ? { ...x, points: Number(e.target.value) } : x)))}
              className={cn('tabular h-8 w-[66px] shrink-0 rounded-xs border border-ivory-300 bg-white px-1.5 text-[13.5px] font-semibold', r.points > 0 ? 'text-positive' : 'text-critical')}
            >
              {(r.points > 0 ? POINTS : POINTS.map((p) => -p)).map((p) => (
                <option key={p} value={p}>
                  {signed(p)}
                </option>
              ))}
            </select>
            <span className="min-w-0 flex-1 break-words">{r.reason}</span>
            <span className="flex shrink-0">
              <IconButton label={`Đưa ${r.reason} lên`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp aria-hidden className="size-4" />
              </IconButton>
              <IconButton label={`Đưa ${r.reason} xuống`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown aria-hidden className="size-4" />
              </IconButton>
              <IconButton label={`Bỏ ${r.reason}`} disabled={list.length === 1} onClick={() => setList(list.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden className="size-4" />
              </IconButton>
            </span>
          </li>
        ))}
      </ol>

      <form onSubmit={add} className="mt-4 grid grid-cols-[88px_minmax(0,1fr)] items-end gap-2 sm:grid-cols-[88px_minmax(0,1fr)_auto]">
        <Field label="Điểm">
          {(p) => (
            <Select {...p} value={points} onChange={(e) => setPoints(e.target.value)}>
              {[...POINTS.slice(0, 10), ...POINTS.slice(0, 10).map((n) => -n)].map((n) => (
                <option key={n} value={n}>
                  {signed(n)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Thêm lý do">{(p) => <Input {...p} value={text} maxLength={REASON_LENGTH} placeholder="Ví dụ: Trực nhật tốt" onChange={(e) => setText(e.target.value)} />}</Field>
        <Button type="submit" variant="secondary" className="col-span-2 sm:col-span-1" disabled={!text.trim() || full}>
          <Plus aria-hidden className="size-4" /> Thêm
        </Button>
      </form>
      {full && <p className="mt-2 text-[13px] text-muted">Danh sách đã đủ {REASONS_MAX} lý do.</p>}

      {removed.length > 0 && !full && (
        <div className="mt-4">
          <p className="mb-2 text-[13px] text-muted">Lý do có sẵn đang bỏ, bấm để thêm lại:</p>
          <div className="flex flex-wrap gap-1.5">
            {removed.map((p) => (
              <button key={p.reason} type="button" onClick={() => setList([...list, { reason: p.reason, points: p.points }])} className="min-h-8 rounded-full border border-dashed border-ivory-300 px-3 py-1 text-left text-[13px] text-muted hover:border-navy-300 hover:text-ink">
                {signed(p.points)} {p.reason}
              </button>
            ))}
          </div>
        </div>
      )}

      {list.some((r) => !isPreset(r.reason)) && <p className="mt-4 text-[13px] text-muted">Lý do tự thêm vẫn tính vào tổng điểm. Riêng huy hiệu theo nhóm (phát biểu, giúp bạn, thực hành) chỉ tính các lý do có sẵn.</p>}

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          disabled={!dirty}
          loading={save.isPending}
          onClick={async () => {
            try {
              setList((await save.mutateAsync({ reasons: list })).settings.reasons);
              toast.success('Đã lưu danh sách lý do');
            } catch (e) {
              toast.error(errMsg(e, 'Không lưu được'));
            }
          }}
        >
          Lưu danh sách
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={() => setList(saved)}>
            Bỏ thay đổi
          </Button>
        )}
        <Button variant="ghost" className="sm:ml-auto" onClick={() => setList(defaultReasons())}>
          <RotateCcw aria-hidden className="size-4" /> Danh sách ban đầu
        </Button>
      </div>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-8 place-items-center rounded-xs text-subtle hover:bg-ivory-100 hover:text-ink disabled:opacity-30">
      {children}
    </button>
  );
}
