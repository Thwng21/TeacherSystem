'use client';

import { useId, useState, type ReactNode } from 'react';
import { Phone, X } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/field';
import { ApiError, api, downloadFile, saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { paperDocument, printPapers } from '@/features/papers/paper-export';
import { type OfficeRegister, type RegisterStudent, useOfficeRegister } from './api';
import type { Range } from './desk-api';
import { addDays, dmy, mondayOf, todayVN } from './office-lib';

export const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
export const download = (path: string, name: string) => void downloadFile(path, name).catch((e: Error) => toast.error(e.message));

/** So tên không cần gõ dấu */
export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: readonly (readonly [T, string])[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300">
      {items.map(([k, text]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={cn('-mb-px min-h-10 whitespace-nowrap border-b-2 px-3 text-sm font-medium', value === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function PhoneLink({ phone, name }: { phone: string; name: string }) {
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={`Gọi ${name}, ${phone}`} className="tabular inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium text-navy-700 hover:underline">
      <Phone aria-hidden className="size-3.5" /> {phone}
    </a>
  );
}

const monthOf = (ymd: string): Range => {
  const [y, m] = ymd.split('-').map(Number);
  return { from: `${ymd.slice(0, 7)}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
};
/** Năm học tính từ 1/8 đến 31/7 */
export const schoolYearOf = (ymd: string): Range => {
  const y = Number(ymd.slice(0, 4)) - (Number(ymd.slice(5, 7)) < 8 ? 1 : 0);
  return { from: `${y}-08-01`, to: `${y + 1}-07-31` };
};
export const RANGES = {
  today: () => ({ from: todayVN(), to: todayVN() }),
  week: () => ({ from: mondayOf(todayVN()), to: addDays(mondayOf(todayVN()), 6) }),
  month: () => monthOf(todayVN()),
  lastMonth: () => monthOf(addDays(`${todayVN().slice(0, 7)}-01`, -1)),
  year: () => schoolYearOf(todayVN()),
};
const RANGE_LABEL: Record<keyof typeof RANGES, string> = { today: 'Hôm nay', week: 'Tuần này', month: 'Tháng này', lastMonth: 'Tháng trước', year: 'Năm học này' };

export function RangePicker({ value, onChange, presets }: { value: Range; onChange: (r: Range) => void; presets: (keyof typeof RANGES)[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets.map((k) => {
        const r = RANGES[k]();
        const on = r.from === value.from && r.to === value.to;
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => onChange(r)} className={cn('min-h-9 rounded-full border px-3 text-[13px]', on ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 bg-white hover:border-navy-300')}>
            {RANGE_LABEL[k]}
          </button>
        );
      })}
      <Input type="date" aria-label="Từ ngày" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} className="!w-40" />
      <span className="text-muted">đến</span>
      <Input type="date" aria-label="Đến ngày" value={value.to} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} className="!w-40" />
    </div>
  );
}

/** Cả ngày, hoặc chỉ vài tiết */
export function PeriodPicker({ value, onChange, max = 10 }: { value: number[]; onChange: (v: number[]) => void; max?: number }) {
  const [some, setSome] = useState(value.length > 0);
  const last = Math.max(max, ...value, 1);
  const pick = (on: boolean) => {
    setSome(on);
    if (!on) onChange([]);
  };
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium">Nghỉ</legend>
      <div className="flex flex-wrap gap-x-5">
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="radio" checked={!some} onChange={() => pick(false)} className="size-4 accent-navy-900" /> Cả ngày
        </label>
        <label className="flex min-h-9 items-center gap-2 text-sm">
          <input type="radio" checked={some} onChange={() => pick(true)} className="size-4 accent-navy-900" /> Chỉ một số tiết
        </label>
      </div>
      {some && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {Array.from({ length: last }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={value.includes(p)}
              aria-label={`Tiết ${p}`}
              onClick={() => onChange(value.includes(p) ? value.filter((x) => x !== p) : [...value, p].sort((a, b) => a - b))}
              className={cn('tabular size-10 rounded-xs border text-sm', value.includes(p) ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 bg-white hover:border-navy-300')}
            >
              {p}
            </button>
          ))}
          {!value.length && <p className="w-full text-[13px] text-warning">Bấm chọn các tiết nghỉ.</p>}
        </div>
      )}
    </fieldset>
  );
}

export const periodText = (p: number[]) => (p.length ? `Tiết ${p.join(', ')}` : 'Cả ngày');
export const spanText = (from: string, to: string) => (from === to ? dmy(from) : `${dmy(from)} – ${dmy(to)}`);

/** Gõ tên hoặc mã rồi chọn một em. Em học nhiều lớp chỉ hiện một dòng. */
export function StudentPicker({ value, onChange }: { value: RegisterStudent | null; onChange: (s: RegisterStudent | null) => void }) {
  const reg = useOfficeRegister();
  const [term, setTerm] = useState('');
  const id = useId();
  if (value)
    return (
      <div className="flex items-center justify-between gap-3 rounded-xs border border-ivory-300 bg-white px-3 py-2">
        <span className="min-w-0">
          <span className="block break-words font-medium">{value.fullName}</span>
          <span className="text-[13px] text-muted">
            Lớp {value.className}, {value.studentCode}
            {value.dateOfBirth && `, sinh ${dmy(value.dateOfBirth)}`}
          </span>
        </span>
        <button type="button" aria-label="Chọn em khác" title="Chọn em khác" onClick={() => onChange(null)} className="grid size-9 shrink-0 place-items-center rounded-xs text-muted hover:bg-ivory-100 hover:text-ink">
          <X aria-hidden className="size-4" />
        </button>
      </div>
    );
  const words = plain(term).split(/\s+/).filter(Boolean);
  const merged = new Map<string, RegisterStudent>();
  if (words.length)
    for (const s of reg.data?.students ?? []) {
      const text = plain(`${s.fullName} ${s.className} ${s.studentCode}`);
      if (!words.every((w) => text.includes(w))) continue;
      const old = merged.get(s.id);
      merged.set(s.id, old ? { ...old, className: `${old.className}, ${s.className}` } : s);
    }
  const hits = [...merged.values()];
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">
        Học sinh
      </label>
      <Input id={id} autoFocus autoComplete="off" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Gõ tên, lớp hoặc mã, không cần dấu. VD: an 8a1" />
      {reg.isError && <p className="mt-2 text-[13px] text-critical">Không tải được danh sách học sinh. Đóng khung này rồi mở lại.</p>}
      {reg.isPending && words.length > 0 && <p className="mt-2 text-[13px] text-muted">Đang tải danh sách học sinh…</p>}
      {reg.data && words.length > 0 && (
        <ul className="mt-2 max-h-60 divide-y divide-ivory-200 overflow-y-auto rounded-xs border border-ivory-300 bg-white">
          {hits.slice(0, 30).map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => (onChange(s), setTerm(''))} className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-1.5 text-left hover:bg-ivory-100">
                <span className="font-medium">{s.fullName}</span>
                <span className="text-[13px] text-muted">
                  {s.className}
                  {s.dateOfBirth && `, sinh ${dmy(s.dateOfBirth)}`}
                </span>
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-3 py-3 text-[13px] text-muted">Không có em nào khớp trong năm học hiện hành.</li>}
          {hits.length > 30 && <li className="px-3 py-2 text-[13px] text-muted">Còn {hits.length - 30} em nữa, gõ thêm để thu hẹp.</li>}
        </ul>
      )}
    </div>
  );
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface PrintTable {
  title: string;
  sub?: string;
  head: string[];
  rows: (string | number)[][];
  foot?: string;
  /** Người ký ở cuối giấy */
  signer?: string;
}

/** In một bảng khổ A4 có tên trường ở đầu, chỗ ký ở cuối */
export async function printTable(t: PrintTable): Promise<void> {
  try {
    const { school } = await api<OfficeRegister>('/office/register');
    const html = `<div class="p-org p-left"><p class="p-up"><b>${esc(school.name)}</b></p></div><p class="p-title">${esc(t.title)}</p>${t.sub ? `<p class="p-c"><b>${esc(t.sub)}</b></p>` : ''}<div class="p-table"><table><thead><tr>${t.head
      .map((h) => `<th>${esc(h)}</th>`)
      .join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${t.foot ? `<p class="p-first">${esc(t.foot)}</p>` : ''}${
      t.signer ? `<div class="p-sign"><p><b>${esc(t.signer)}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div>` : ''
    }`;
    await printPapers(paperDocument([html], { size: 12, perSheet: 1 }, t.title), t.title);
  } catch (e) {
    toast.error(errText(e, 'Không mở được khung in'));
  }
}

/** Tải Excel từ bảng đang có trên trang */
export async function sheetsToExcel(sheets: { name: string; title: string; head: string[]; rows: (string | number)[][] }[], file: string): Promise<void> {
  try {
    saveBlob(await api<Blob>('/office/sheets', { method: 'POST', body: { sheets }, blob: true }), `${file}.xlsx`);
  } catch (e) {
    toast.error(errText(e, 'Không tạo được file Excel'));
  }
}

export function RowActions({ children }: { children: ReactNode }) {
  return <span className="flex flex-wrap gap-x-3 gap-y-1">{children}</span>;
}

export function RowButton({ onClick, danger, children, label, disabled }: { onClick: () => void; danger?: boolean; children: ReactNode; label?: string; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className={cn('min-h-8 whitespace-nowrap text-[13px] font-medium hover:underline disabled:opacity-50', danger ? 'text-critical' : 'text-navy-700')}>
      {children}
    </button>
  );
}
