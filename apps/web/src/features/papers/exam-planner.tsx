'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, FileSpreadsheet, Plus, RotateCcw, Shuffle, Trash2, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { classCounts, type ExamConfig, type Order, ORDERS, type Plan, type PlannedRoom, type Room, roomName } from './exam-plan';
import type { Person } from './paper-model';

/** Số trong ô: cho phép xóa trống trong lúc gõ */
function NumberInput({ value, min, max, onChange, className, ...p }: { value: number; min: number; max: number; onChange: (n: number) => void; className?: string; id?: string; 'aria-label'?: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <Input
      {...p}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text ?? value}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (e.target.value !== '' && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => setText(null)}
      className={className}
    />
  );
}

export function ExamPlanner({ cfg, plan, pins, onCfg, onPins, onExcel, busy }: { cfg: ExamConfig; plan: Plan<Person>; pins: Record<string, string>; onCfg: (c: ExamConfig) => void; onPins: (p: Record<string, string>) => void; onExcel: () => void; busy: boolean }) {
  const set = (patch: Partial<ExamConfig>) => onCfg({ ...cfg, ...patch });
  const [marked, setMarked] = useState<string[]>([]);
  const [showIds, setShowIds] = useState(false);

  const plain = (rooms: PlannedRoom<Person>[]): Room[] => rooms.map(({ id, name, seats, place, sup1, sup2 }) => ({ id, name, seats, place, sup1, sup2 }));
  const freshId = () => `r${Math.max(0, ...cfg.rooms.map((r) => Number(r.id.slice(1)) || 0), ...plan.rooms.map((r) => Number(r.id.slice(1)) || 0)) + 1}`;
  /** Đổi tên, giám thị: giữ cách chia. Đổi số chỗ, thêm bớt phòng: chuyển sang tự đặt từng phòng. */
  const editRoom = (i: number, patch: Partial<Room>) => set({ rooms: plain(plan.rooms).map((r, k) => (k === i ? { ...r, ...patch } : r)), ...('seats' in patch ? { mode: 'custom' as const } : {}) });
  const custom = (rooms: Room[]) => set({ mode: 'custom', rooms });
  /** Phòng mới lấy số chỗ của phòng lớn nhất; còn em chưa có chỗ thì thêm đủ phòng cho các em đó */
  const addRoom = () => {
    const seats = Math.max(1, ...plan.rooms.map((r) => r.seats)) || cfg.seats;
    const first = Number(freshId().slice(1));
    custom([...plain(plan.rooms), ...Array.from({ length: Math.max(1, Math.ceil(plan.left.length / seats)) }, (_, i) => ({ id: `r${first + i}`, name: '', seats, place: '', sup1: '', sup2: '' }))]);
  };
  const removeRoom = (id: string) => {
    custom(plain(plan.rooms).filter((r) => r.id !== id));
    onPins(Object.fromEntries(Object.entries(pins).filter(([, r]) => r !== id)));
  };
  const moveRoom = (i: number, by: number) => {
    const rooms = plain(plan.rooms);
    [rooms[i], rooms[i + by]] = [rooms[i + by], rooms[i]];
    custom(rooms);
  };

  const where = new Map(plan.rooms.flatMap((r) => r.list.map((p) => [p.id, r.id] as const)));
  const chosen = marked.filter((id) => where.has(id) || plan.left.some((p) => p.id === id));
  const send = (room: string) => {
    onPins({ ...pins, ...Object.fromEntries(chosen.map((id) => [id, room])) });
    setMarked([]);
  };
  const swap = () => {
    const [a, b] = chosen;
    onPins({ ...pins, [a]: where.get(b)!, [b]: where.get(a)! });
    setMarked([]);
  };
  const canSwap = chosen.length === 2 && where.has(chosen[0]) && where.has(chosen[1]) && where.get(chosen[0]) !== where.get(chosen[1]);
  const toggle = (id: string) => setMarked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const seats = plan.rooms.reduce((n, r) => n + r.seats, 0);
  const pinCount = plan.rooms.reduce((n, r) => n + r.list.filter((p) => p.moved).length, 0);

  return (
    <div className="space-y-5">
      <section aria-label="Cách xếp" className="grid gap-3 rounded-md border border-ivory-300 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Chia phòng theo">
          {(p) => (
            <Select {...p} value={cfg.mode} onChange={(e) => (e.target.value === 'custom' ? custom(plain(plan.rooms)) : set({ mode: e.target.value as ExamConfig['mode'] }))}>
              <option value="seats">Số em mỗi phòng</option>
              <option value="count">Số phòng đang có</option>
              <option value="custom">Tự đặt từng phòng</option>
            </Select>
          )}
        </Field>
        {cfg.mode === 'seats' && <Field label="Số em tối đa mỗi phòng">{(p) => <NumberInput {...p} value={cfg.seats} min={1} max={500} onChange={(seats) => set({ seats })} />}</Field>}
        {cfg.mode === 'count' && <Field label="Số phòng">{(p) => <NumberInput {...p} value={cfg.count} min={1} max={200} onChange={(count) => set({ count })} />}</Field>}
        {cfg.mode === 'custom' && <p className="self-end pb-2 text-[13px] text-muted">Sửa số chỗ trong từng ô phòng bên dưới.</p>}
        <Field label="Tên phòng đầu tiên">{(p) => <Input {...p} value={cfg.firstRoom} maxLength={20} placeholder="VD: 01, 201, P.101" onChange={(e) => set({ firstRoom: e.target.value })} />}</Field>

        <Field label="Xếp học sinh theo" hint={ORDERS[cfg.order].note}>
          {(p) => (
            <Select {...p} value={cfg.order} onChange={(e) => set({ order: e.target.value as Order })}>
              {Object.entries(ORDERS).map(([k, o]) => (
                <option key={k} value={k}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Xếp chung phòng">
          {(p) => (
            <Select {...p} value={cfg.apart} onChange={(e) => set({ apart: e.target.value as ExamConfig['apart'] })}>
              <option value="none">Trộn mọi khối, mọi lớp</option>
              <option value="grade">Mỗi phòng chỉ một khối</option>
              <option value="class">Mỗi phòng chỉ một lớp</option>
            </Select>
          )}
        </Field>
        <Field label="Lấp phòng">
          {(p) => (
            <Select {...p} value={cfg.fill} onChange={(e) => set({ fill: e.target.value as ExamConfig['fill'] })}>
              <option value="even">Chia đều các phòng</option>
              <option value="full">Đầy phòng này rồi tới phòng sau</option>
            </Select>
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
          {cfg.order === 'random' && (
            <Button variant="secondary" size="sm" onClick={() => set({ seed: (cfg.seed % 1_000_000) + 1 })}>
              <Shuffle aria-hidden className="size-4" /> Xáo lại
            </Button>
          )}
          <Button variant="link" size="sm" className="min-h-8 text-[13px]" aria-expanded={showIds} onClick={() => setShowIds(!showIds)}>
            {showIds ? 'Ẩn cách đánh số báo danh' : 'Cách đánh số báo danh và thứ tự trong phòng'}
          </Button>
        </div>
        {showIds && (
          <>
            <Field label="Số báo danh đánh theo">
              {(p) => (
                <Select {...p} value={cfg.sbdFrom} onChange={(e) => set({ sbdFrom: e.target.value as ExamConfig['sbdFrom'] })}>
                  <option value="seat">Thứ tự ngồi trong các phòng</option>
                  <option value="abc">Tên A, B, C của cả danh sách</option>
                  <option value="code">Mã có sẵn của từng em</option>
                </Select>
              )}
            </Field>
            {cfg.sbdFrom !== 'code' && (
              <>
                <Field label="Đếm lại từ đầu">
                  {(p) => (
                    <Select {...p} value={cfg.sbdScope} onChange={(e) => set({ sbdScope: e.target.value as ExamConfig['sbdScope'] })}>
                      <option value="all">Không, số chạy liên tục</option>
                      <option value="grade">Theo từng khối</option>
                      <option value="room">Theo từng phòng</option>
                    </Select>
                  )}
                </Field>
                <Field label="Chữ đầu số báo danh" hint="Gõ {khối}, {lớp} hoặc {phòng} để tự điền.">
                  {(p) => <Input {...p} value={cfg.sbdPrefix} maxLength={24} placeholder="VD: {khối}-" onChange={(e) => set({ sbdPrefix: e.target.value })} />}
                </Field>
                <Field label="Bắt đầu từ số">{(p) => <NumberInput {...p} value={cfg.sbdStart} min={0} max={999999} onChange={(sbdStart) => set({ sbdStart })} />}</Field>
                <Field label="Số chữ số">{(p) => <NumberInput {...p} value={cfg.sbdDigits} min={1} max={8} onChange={(sbdDigits) => set({ sbdDigits })} />}</Field>
              </>
            )}
            <Field label="Thứ tự trong phòng">
              {(p) => (
                <Select {...p} value={cfg.inside} onChange={(e) => set({ inside: e.target.value as ExamConfig['inside'] })}>
                  <option value="order">Theo cách xếp ở trên</option>
                  <option value="abc">Theo tên A, B, C</option>
                  <option value="sbd">Theo số báo danh</option>
                </Select>
              )}
            </Field>
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span>
          <b className="tabular">{plan.total}</b> em, <b className="tabular">{plan.rooms.length}</b> phòng, <b className="tabular">{seats}</b> chỗ
        </span>
        {pinCount > 0 && (
          <Button variant="link" size="sm" className="min-h-8 text-[13px]" onClick={() => onPins({})}>
            <RotateCcw aria-hidden className="mr-1 size-3.5" /> Bỏ {pinCount} lần chuyển tay
          </Button>
        )}
        <Button variant="secondary" size="sm" className="ml-auto" loading={busy} disabled={!plan.total} onClick={onExcel}>
          <FileSpreadsheet aria-hidden className="size-4" /> Xuất Excel
        </Button>
      </div>

      {plan.warnings.length > 0 && (
        <ul className="space-y-1 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning">
          {plan.warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <TriangleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}

      {chosen.length > 0 && (
        <div className="z-10 flex flex-wrap items-center gap-2 rounded-md border border-navy-300 bg-white px-3 py-2 text-sm shadow-sm md:sticky md:top-16">
          <span className="mr-auto">Đã chọn {chosen.length} em</span>
          <Select aria-label="Chuyển sang phòng" value="" onChange={(e) => e.target.value && send(e.target.value)} className="h-9 w-48">
            <option value="">Chuyển sang phòng…</option>
            {plan.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                Phòng {r.label} ({r.list.length}/{r.seats})
              </option>
            ))}
          </Select>
          {canSwap && (
            <Button variant="secondary" size="sm" onClick={swap}>
              Đổi chỗ hai em
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => setMarked([])}>
            <X aria-hidden className="size-4" /> Bỏ chọn
          </Button>
        </div>
      )}

      {plan.left.length > 0 && (
        <section aria-label="Chưa có chỗ" className="rounded-md border border-critical/40 bg-white p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-critical">Chưa có chỗ ({plan.left.length})</h3>
            <Button size="sm" onClick={addRoom}>
              <Plus aria-hidden className="size-4" /> Thêm phòng
            </Button>
          </div>
          <div className="max-h-48 overflow-y-auto">
            {plan.left.map((p) => (
              <Pupil key={p.id} p={p} on={marked.includes(p.id)} onToggle={() => toggle(p.id)} />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {plan.rooms.map((r, i) => (
          <section key={r.id} aria-label={`Phòng ${r.label}`} className={cn('flex min-w-0 flex-col rounded-md border bg-white', r.list.length > r.seats ? 'border-critical' : 'border-ivory-300')}>
            <div className="flex items-end gap-2 border-b border-ivory-200 p-3">
              <label className="flex min-w-0 flex-1 flex-col text-[12px] text-muted">
                Phòng
                <Input value={r.name} placeholder={roomName(cfg.firstRoom, i)} maxLength={30} onChange={(e) => editRoom(i, { name: e.target.value })} className="mt-1 h-9 w-full font-semibold" />
              </label>
              <label className="flex flex-col text-[12px] text-muted">
                Số chỗ
                <NumberInput value={r.seats} min={0} max={500} onChange={(seats) => editRoom(i, { seats })} className="mt-1 h-9 w-20" />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 pt-2 text-[13px]">
              <span className={cn('tabular font-medium', r.list.length > r.seats && 'text-critical')}>
                {r.list.length}/{r.seats} em
              </span>
              <span className="flex">
                <RoomButton label="Lên trước" disabled={i === 0} onClick={() => moveRoom(i, -1)} icon={<ArrowUp aria-hidden className="size-4" />} />
                <RoomButton label="Xuống sau" disabled={i === plan.rooms.length - 1} onClick={() => moveRoom(i, 1)} icon={<ArrowDown aria-hidden className="size-4" />} />
                <RoomButton label="Xóa phòng" onClick={() => removeRoom(r.id)} icon={<Trash2 aria-hidden className="size-4" />} />
              </span>
            </div>
            <p className="px-3 text-[12px] leading-4 text-subtle">{r.list.length ? classCounts(r.list) : 'Chưa có em nào'}</p>
            <div className="mx-3 my-2 max-h-56 flex-1 overflow-y-auto border-y border-ivory-200 py-1">
              {r.list.map((p) => (
                <Pupil key={p.id} p={p} sbd={p.sbd} moved={p.moved} on={marked.includes(p.id)} onToggle={() => toggle(p.id)} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
              <Input aria-label={`Vị trí phòng ${r.label}`} value={r.place} maxLength={80} placeholder="Vị trí (dãy, tầng)" onChange={(e) => editRoom(i, { place: e.target.value })} className="col-span-2 h-9 w-full text-[13px]" />
              <Input aria-label={`Giám thị 1 phòng ${r.label}`} value={r.sup1} maxLength={80} placeholder="Giám thị 1" onChange={(e) => editRoom(i, { sup1: e.target.value })} className="h-9 w-full text-[13px]" />
              <Input aria-label={`Giám thị 2 phòng ${r.label}`} value={r.sup2} maxLength={80} placeholder="Giám thị 2" onChange={(e) => editRoom(i, { sup2: e.target.value })} className="h-9 w-full text-[13px]" />
            </div>
          </section>
        ))}
        <button type="button" onClick={addRoom} className="grid min-h-32 place-items-center rounded-md border border-dashed border-ivory-300 text-sm font-medium text-navy-700 hover:border-navy-300 hover:bg-ivory-100">
          <span className="flex items-center gap-2">
            <Plus aria-hidden className="size-4" /> Thêm phòng
          </span>
        </button>
      </div>
    </div>
  );
}

function RoomButton({ label, icon, ...p }: { label: string; icon: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} className="grid size-8 place-items-center rounded-xs text-muted hover:bg-ivory-100 hover:text-ink disabled:opacity-30" {...p}>
      {icon}
    </button>
  );
}

function Pupil({ p, sbd, moved, on, onToggle }: { p: Person; sbd?: string; moved?: boolean; on: boolean; onToggle: () => void }) {
  return (
    <label className={cn('flex min-h-7 items-center gap-2 rounded-xs px-1 text-[13px]', on ? 'bg-navy-100' : 'hover:bg-ivory-100')}>
      <input type="checkbox" checked={on} onChange={onToggle} className="size-3.5 shrink-0 accent-navy-900" />
      {sbd !== undefined && <span className="tabular min-w-8 shrink-0 text-subtle">{sbd || '—'}</span>}
      <span className="min-w-0 flex-1 truncate">{p.fullName}</span>
      {moved && <span className="shrink-0 text-[11px] text-warning">chuyển tay</span>}
      <span className="shrink-0 text-subtle">{p.className}</span>
    </label>
  );
}
