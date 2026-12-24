'use client';

import { useId, useMemo, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { searchStudents } from '@teacheros/shared';
import { cn } from '@/lib/cn';
import type { ScanRow } from './api';
import { fmtScore } from './shared-ui';

const box = 'flex h-11 items-center gap-2 rounded-xs border bg-white px-3 focus-within:border-navy-700 focus-within:ring-2 focus-within:ring-navy-100';

/** Ô lọc danh sách theo mã hoặc tên học sinh. */
export function StudentSearchBox({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={cn(box, 'border-ivory-300', className)}>
      <Search aria-hidden className="size-4 shrink-0 text-subtle" />
      <input
        type="search"
        aria-label="Tìm học sinh theo mã hoặc tên"
        placeholder="Tìm mã học sinh hoặc tên"
        className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Chọn một học sinh: gõ vài số cuối của mã hoặc tên không dấu, Enter để chọn em đầu tiên. */
export function StudentPicker({
  rows,
  value,
  onChange,
  error,
  label = 'Học sinh',
  autoFocus,
}: {
  rows: ScanRow[];
  value: string;
  onChange: (id: string) => void;
  error?: string;
  label?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(!!autoFocus);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const chosen = rows.find((r) => r.studentId === value);
  const found = useMemo(() => searchStudents(rows, text), [rows, text]);
  const at = Math.min(active, found.length - 1);

  const pick = (r: ScanRow) => {
    onChange(r.studentId);
    setText('');
    setActive(0);
    setOpen(false);
  };

  if (chosen && !open)
    return (
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-ink">{label}</p>
        <div className={cn(box, 'border-ivory-300')}>
          <Check aria-hidden className="size-4 shrink-0 text-positive" />
          <span className="min-w-0 flex-1 truncate text-[14.5px]">
            <b className="font-semibold">{chosen.fullName}</b> <span className="tabular text-muted">{chosen.studentCode}</span>
          </span>
          <button
            type="button"
            className="-mr-1 rounded-xs px-2 py-1 text-[13px] font-medium text-navy-700 hover:bg-ivory-100"
            onClick={() => {
              setOpen(true);
              requestAnimationFrame(() => input.current?.focus());
            }}
          >
            Đổi
          </button>
        </div>
      </div>
    );

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
      </label>
      <div className={cn(box, error ? 'border-critical' : 'border-ivory-300')}>
        <Search aria-hidden className="size-4 shrink-0 text-subtle" />
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && found[at] ? `${id}-${found[at].studentId}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Gõ mã học sinh (vài số cuối) hoặc tên"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none sm:text-sm"
          value={text}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Gõ mã ra đúng một em rồi bấm chụp luôn: hiểu là đã chọn em đó
            if (text.trim() && found.length === 1) pick(found[0]);
            else setOpen(false);
          }}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setActive(Math.max(0, Math.min(found.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1))));
            } else if (e.key === 'Enter' && open && found[at]) {
              e.preventDefault();
              pick(found[at]);
            } else if (e.key === 'Escape' && open) {
              e.preventDefault();
              setOpen(false);
            }
          }}
        />
        {open && (chosen || text) && (
          <button
            type="button"
            aria-label="Đóng ô tìm"
            onMouseDown={(e) => e.preventDefault()}
            className="-mr-1 grid size-8 place-items-center rounded-xs text-muted hover:bg-ivory-100"
            onClick={() => {
              setText('');
              setOpen(false);
            }}
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="Học sinh tìm thấy" className="mt-1 max-h-56 overflow-y-auto rounded-xs border border-ivory-300 bg-white shadow-paper">
          {found.map((r, i) => (
            <li
              key={r.studentId}
              id={`${id}-${r.studentId}`}
              role="option"
              aria-selected={r.studentId === value}
              className={cn('flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-[14px]', i === at ? 'bg-navy-100' : 'hover:bg-ivory-100')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(r)}
            >
              <span className="tabular w-24 shrink-0 truncate text-[13px] text-muted">{r.studentCode}</span>
              <span className="min-w-0 flex-1 truncate">{r.fullName}</span>
              {r.score !== null && <span className="tabular shrink-0 text-[13px] text-muted">{fmtScore(r.score)} điểm</span>}
            </li>
          ))}
          {!found.length && <li className="px-3 py-3 text-[13.5px] text-muted">Không có học sinh nào khớp trong lớp này</li>}
        </ul>
      )}
      {error && !open && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[12px] leading-4 text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
