'use client';

import { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, Download, FileUp, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { ApiError, api, downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { Person } from './paper-model';

type Listed = Omit<Person, 'key' | 'id'>;
const toPeople = (rows: Listed[]): Person[] => rows.map((p, i) => ({ ...p, key: `file${i}`, id: `file${i}` }));

/** Mỗi dòng một em: "Họ tên", hoặc "Họ tên, Lớp" (dán từ Excel thì cách nhau bằng tab). */
export function parsePasted(text: string): Listed[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const cells = line.split(/\t|[,;]/).map((c) => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
      // Bỏ cột số thứ tự hoặc "1." đầu dòng
      if (cells.length > 1 && /^\d+\.?$/.test(cells[0])) cells.shift();
      return { name: (cells[0] ?? '').replace(/^\d+[.)\s]+/, ''), className: cells[1] ?? '' };
    })
    .filter((x) => /\p{L}/u.test(x.name) && !/^(họ và tên|họ tên)$/i.test(x.name))
    .slice(0, 1000)
    .map((x) => ({ fullName: x.name.slice(0, 120), className: x.className.slice(0, 60), studentCode: '', dateOfBirth: null, gender: null, address: null, guardian: null }));
}

export interface Picked {
  source: 'class' | 'file';
  classIds: string[];
  /** khóa của các em được chọn */
  keys: string[];
  file: Person[];
}

export function PeoplePicker({ students, value, onChange }: { students: (Person & { classId: string; gradeLevel: number })[]; value: Picked; onChange: (v: Picked) => void }) {
  const [term, setTerm] = useState('');
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const classes = useMemo(() => [...new Map(students.map((s) => [s.classId, { id: s.classId, name: s.className, grade: s.gradeLevel }])).values()], [students]);
  const pool: Person[] = value.source === 'file' ? value.file : students.filter((s) => value.classIds.includes(s.classId));
  const q = term.trim().toLowerCase();
  const rows = q ? pool.filter((s) => s.fullName.toLowerCase().includes(q) || s.studentCode.toLowerCase().includes(q)) : pool;
  const picked = new Set(value.keys);
  const all = rows.length > 0 && rows.every((s) => picked.has(s.key));

  const setClasses = (ids: string[]) => {
    const before = new Set(value.classIds);
    // Lớp mới chọn thì chọn sẵn cả lớp; lớp cũ giữ nguyên các em đã bỏ
    const keys = students.filter((s) => ids.includes(s.classId) && (before.has(s.classId) ? picked.has(s.key) : true)).map((s) => s.key);
    onChange({ ...value, classIds: ids, keys });
  };
  const takeList = (list: Listed[], notice: string[]) => {
    const file = toPeople(list);
    setNotes(notice);
    onChange({ ...value, source: 'file', file, keys: file.map((p) => p.key) });
    toast.success(`Đã lấy ${file.length} em`);
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', f);
      const r = await api<{ people: Listed[]; notes: string[] }>('/office/names', { method: 'POST', form });
      takeList(r.people, r.notes);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không đọc được file');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  const switchTo = (source: Picked['source']) =>
    source !== value.source && onChange({ ...value, source, keys: source === 'file' ? value.file.map((p) => p.key) : students.filter((s) => value.classIds.includes(s.classId)).map((s) => s.key) });

  return (
    <section aria-label="Học sinh" className="rounded-md border border-ivory-300 bg-white">
      <div role="tablist" aria-label="Lấy học sinh từ" className="grid grid-cols-2 border-b border-ivory-300">
        {(
          [
            ['class', 'Chọn theo lớp'],
            ['file', 'Từ Excel hoặc dán tên'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={value.source === k} onClick={() => switchTo(k)} className={cn('min-h-10 border-b-2 px-2 text-[13px] font-medium', value.source === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}>
            {label}
          </button>
        ))}
      </div>
      <div className="p-4">
        {value.source === 'class' ? (
          <>
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => (
                <button key={c.id} type="button" aria-pressed={value.classIds.includes(c.id)} onClick={() => setClasses(value.classIds.includes(c.id) ? value.classIds.filter((x) => x !== c.id) : [...value.classIds, c.id])} className={cn('min-h-9 rounded-full border px-3 text-[13px]', value.classIds.includes(c.id) ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 hover:border-navy-300')}>
                  {c.name}
                </button>
              ))}
              {!classes.length && <p className="text-[13px] text-muted">Chưa có lớp nào có học sinh trong năm học hiện hành. Có thể lấy tên từ file Excel.</p>}
            </div>
            {classes.length > 1 && (
              <div className="mt-2 flex flex-wrap gap-x-4">
                {[...new Set(classes.map((c) => c.grade))].map((g) => (
                  <Button key={g} variant="link" size="sm" className="min-h-8 text-[13px]" onClick={() => setClasses(classes.filter((c) => c.grade === g).map((c) => c.id))}>
                    Cả khối {g}
                  </Button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <input ref={input} type="file" accept=".xlsx" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}>
                <FileUp aria-hidden className="size-4" /> Chọn file Excel
              </Button>
              <Button variant="secondary" size="sm" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>
                <ClipboardPaste aria-hidden className="size-4" /> Dán danh sách
              </Button>
              <Button variant="link" size="sm" className="text-[13px]" onClick={() => downloadFile('/office/names/template', 'mau-danh-sach-ten.xlsx').catch((e: Error) => toast.error(e.message))}>
                <Download aria-hidden className="mr-1 size-4" /> File mẫu
              </Button>
            </div>
            <p className="mt-2 text-[12px] leading-4 text-subtle">File chỉ cần cột “Họ và tên”. Có thêm Lớp, Ngày sinh, Họ tên phụ huynh, Địa chỉ thì tự điền vào giấy. Danh sách này không thêm vào hồ sơ học sinh.</p>
            {pasting && (
              <div className="mt-3">
                <Textarea aria-label="Danh sách tên" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Mỗi dòng một em, có thể kèm lớp:\nNguyễn Văn An, 8A1\nLê Thị Hoa, 8A1'} />
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={!parsePasted(text).length}
                  onClick={() => {
                    takeList(parsePasted(text), []);
                    setPasting(false);
                    setText('');
                  }}
                >
                  Dùng {parsePasted(text).length || ''} tên này
                </Button>
              </div>
            )}
            {notes.map((n) => (
              <p key={n} className="mt-2 text-[12px] text-warning">
                {n}
              </p>
            ))}
          </>
        )}

        {pool.length > 0 && (
          <div className="mt-3 border-t border-ivory-200 pt-3">
            {pool.length > 8 && (
              <div className="relative mb-2">
                <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
                <Input aria-label="Tìm trong danh sách" placeholder="Tìm tên hoặc mã" value={term} onChange={(e) => setTerm(e.target.value)} className="h-9 w-full pl-8" />
              </div>
            )}
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <label className="flex min-h-8 items-center gap-2 font-medium">
                <input type="checkbox" checked={all} onChange={() => onChange({ ...value, keys: all ? value.keys.filter((k) => !rows.some((s) => s.key === k)) : [...new Set([...value.keys, ...rows.map((s) => s.key)])] })} className="size-4 accent-navy-900" />
                {q ? 'Chọn các em đang tìm' : 'Chọn tất cả'}
              </label>
              <span className="flex items-center gap-2 text-muted">
                {value.keys.length}/{pool.length} em
                {value.source === 'file' && (
                  <button type="button" aria-label="Bỏ danh sách này" title="Bỏ danh sách này" onClick={() => (onChange({ ...value, file: [], keys: [] }), setNotes([]))} className="grid size-8 place-items-center rounded-xs hover:bg-ivory-100">
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                )}
              </span>
            </div>
            <div className="max-h-60 overflow-y-auto">
              {rows.map((s) => (
                <label key={s.key} className="flex min-h-8 items-center gap-2 text-sm">
                  <input type="checkbox" checked={picked.has(s.key)} onChange={() => onChange({ ...value, keys: picked.has(s.key) ? value.keys.filter((k) => k !== s.key) : [...value.keys, s.key] })} className="size-4 shrink-0 accent-navy-900" />
                  <span className="min-w-0 truncate">{s.fullName}</span> <span className="shrink-0 text-[13px] text-subtle">{s.className}</span>
                </label>
              ))}
              {!rows.length && <p className="py-2 text-[13px] text-muted">Không có em nào khớp.</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
