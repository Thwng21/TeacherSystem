'use client';

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { GENDER_LABEL } from '@/lib/format';
import { type OfficeRegister, type RegisterStudent, useOfficeRegister } from './api';
import { byGivenName, dmy, makeRooms, todayVN } from './office-lib';

type Kind = 'confirm' | 'invite' | 'exam' | 'list';
const KINDS: { key: Kind; label: string; note: string }[] = [
  { key: 'confirm', label: 'Giấy xác nhận học sinh', note: 'Mỗi em một tờ' },
  { key: 'invite', label: 'Giấy mời phụ huynh', note: 'Hai giấy trên một tờ' },
  { key: 'exam', label: 'Danh sách phòng thi', note: 'Tự chia phòng, đánh số báo danh' },
  { key: 'list', label: 'Danh sách lớp', note: 'Có cột trống để ghi hoặc ký' },
];

export function OfficePapersPage() {
  const q = useOfficeRegister();
  return (
    <div>
      <PageHeader eyebrow="Giáo vụ" title="In giấy tờ" description="Chọn loại giấy, chọn học sinh rồi bấm In. Muốn lưu PDF thì chọn “Lưu dưới dạng PDF” trong hộp in." />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={6} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data && <Papers data={q.data} />}
      </div>
    </div>
  );
}

function Papers({ data }: { data: OfficeRegister }) {
  const [kind, setKind] = useState<Kind>('confirm');
  const [classIds, setClassIds] = useState<string[]>([]);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [f, setF] = useState({
    office: '',
    school: data.school.name,
    place: '',
    date: todayVN(),
    signer: 'HIỆU TRƯỞNG',
    reason: 'bổ túc hồ sơ',
    inviteAt: '08:00',
    inviteOn: todayVN(),
    inviteRoom: '',
    inviteWhy: 'trao đổi về tình hình học tập và rèn luyện của học sinh',
    exam: 'KIỂM TRA HỌC KỲ I',
    perRoom: '24',
    prefix: '',
    columns: 'Ghi chú',
  });
  const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));

  const classes = useMemo(() => [...new Map(data.students.map((s) => [s.classId, { id: s.classId, name: s.className, grade: s.gradeLevel }])).values()], [data]);
  const inClasses = useMemo(() => data.students.filter((s) => classIds.includes(s.classId)).sort((a, b) => a.className.localeCompare(b.className, 'vi', { numeric: true }) || byGivenName(a, b)), [data, classIds]);
  const single = kind === 'confirm' || kind === 'invite';
  const chosen = single ? inClasses.filter((s) => studentIds.includes(s.id)) : inClasses;
  const toggle = (id: string) => setClassIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  const perRoom = Math.min(100, Math.max(1, Math.floor(Number(f.perRoom)) || 24));

  let pages: ReactNode[] = [];
  if (kind === 'confirm') pages = chosen.map((s) => <Confirm key={s.classId + s.id} s={s} f={f} year={data.year} />);
  if (kind === 'invite') for (let i = 0; i < chosen.length; i += 2) pages.push(<Invites key={i} two={chosen.slice(i, i + 2)} f={f} />);
  if (kind === 'exam') pages = makeRooms(chosen, perRoom, f.prefix.trim()).map((room, i) => <ExamRoom key={i} n={i + 1} room={room} f={f} year={data.year} />);
  if (kind === 'list') pages = classes.filter((c) => classIds.includes(c.id)).map((c) => <ClassList key={c.id} name={c.name} rows={inClasses.filter((s) => s.classId === c.id)} f={f} year={data.year} />);

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-5">
        <div role="radiogroup" aria-label="Loại giấy" className="grid gap-2">
          {KINDS.map((k) => (
            <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} onClick={() => setKind(k.key)} className={cn('rounded-md border bg-white px-4 py-2.5 text-left', kind === k.key ? 'border-navy-900 ring-1 ring-navy-900' : 'border-ivory-300 hover:border-navy-300')}>
              <span className="block font-medium">{k.label}</span>
              <span className="text-[13px] text-muted">{k.note}</span>
            </button>
          ))}
        </div>

        <fieldset className="rounded-md border border-ivory-300 bg-white p-4">
          <legend className="px-1 text-[13px] font-medium">Lớp</legend>
          <div className="flex flex-wrap gap-2">
            {classes.map((c) => (
              <button key={c.id} type="button" aria-pressed={classIds.includes(c.id)} onClick={() => toggle(c.id)} className={cn('min-h-9 rounded-full border px-3 text-[13px]', classIds.includes(c.id) ? 'border-navy-900 bg-navy-900 text-white' : 'border-ivory-300 hover:border-navy-300')}>
                {c.name}
              </button>
            ))}
            {!classes.length && <p className="text-[13px] text-muted">Chưa có lớp nào có học sinh trong năm học hiện hành.</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-ivory-200 pt-2">
            {[...new Set(classes.map((c) => c.grade))].map((g) => (
              <Button key={g} variant="link" size="sm" onClick={() => setClassIds(classes.filter((c) => c.grade === g).map((c) => c.id))}>
                Cả khối {g}
              </Button>
            ))}
            {classIds.length > 0 && (
              <Button variant="link" size="sm" onClick={() => setClassIds([])}>
                Bỏ chọn
              </Button>
            )}
          </div>
        </fieldset>

        {single && inClasses.length > 0 && (
          <fieldset className="rounded-md border border-ivory-300 bg-white p-4">
            <legend className="px-1 text-[13px] font-medium">Học sinh ({chosen.length})</legend>
            <label className="mb-2 flex items-center gap-2 border-b border-ivory-200 pb-2 text-sm font-medium">
              <input type="checkbox" checked={chosen.length === inClasses.length} onChange={() => setStudentIds(chosen.length === inClasses.length ? [] : inClasses.map((s) => s.id))} className="size-4 accent-navy-900" /> Chọn tất cả
            </label>
            <div className="max-h-64 overflow-y-auto">
              {inClasses.map((s) => (
                <label key={s.classId + s.id} className="flex min-h-8 items-center gap-2 text-sm">
                  <input type="checkbox" checked={studentIds.includes(s.id)} onChange={() => setStudentIds((v) => (v.includes(s.id) ? v.filter((x) => x !== s.id) : [...v, s.id]))} className="size-4 accent-navy-900" />
                  {s.fullName} <span className="text-[13px] text-subtle">{s.className}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Text label="Cơ quan cấp trên" value={f.office} onChange={(office) => set({ office })} placeholder="VD: UBND PHƯỜNG…" wide />
          <Text label="Tên trường" value={f.school} onChange={(school) => set({ school })} wide />
          {kind === 'confirm' && <Text label="Lý do xin xác nhận" value={f.reason} onChange={(reason) => set({ reason })} wide />}
          {kind === 'invite' && (
            <>
              <Text label="Giờ mời" type="time" value={f.inviteAt} onChange={(inviteAt) => set({ inviteAt })} />
              <Text label="Ngày mời" type="date" value={f.inviteOn} onChange={(inviteOn) => set({ inviteOn })} />
              <Text label="Địa điểm" value={f.inviteRoom} onChange={(inviteRoom) => set({ inviteRoom })} placeholder="VD: Phòng giáo vụ" wide />
              <Field label="Nội dung làm việc" className="sm:col-span-2">
                {(p) => <Textarea {...p} rows={3} maxLength={300} value={f.inviteWhy} onChange={(e) => set({ inviteWhy: e.target.value })} />}
              </Field>
            </>
          )}
          {kind === 'exam' && (
            <>
              <Text label="Tên kỳ thi" value={f.exam} onChange={(exam) => set({ exam })} wide />
              <Text label="Số em mỗi phòng" type="number" value={f.perRoom} onChange={(v) => set({ perRoom: v })} />
              <Text label="Chữ đầu số báo danh" value={f.prefix} onChange={(prefix) => set({ prefix })} placeholder="VD: K8-" />
            </>
          )}
          {kind === 'list' && (
            <Field label="Cột trống" className="sm:col-span-2">
              {(p) => (
                <Select {...p} value={f.columns} onChange={(e) => set({ columns: e.target.value })}>
                  <option value="Ghi chú">Một cột ghi chú</option>
                  <option value="Ký tên">Một cột ký tên</option>
                  <option value=" | | | | ">Năm cột trống</option>
                </Select>
              )}
            </Field>
          )}
          {single && (
            <>
              <Text label="Nơi ký" value={f.place} onChange={(place) => set({ place })} placeholder="VD: Đà Nẵng" />
              <Text label="Ngày ký" type="date" value={f.date} onChange={(date) => set({ date })} />
              <Text label="Chức danh người ký" value={f.signer} onChange={(signer) => set({ signer })} wide />
            </>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted">{pages.length ? `${pages.length} tờ A4` : single ? 'Chọn lớp rồi chọn học sinh để xem trước.' : 'Chọn lớp để xem trước.'}</p>
          <Button onClick={() => window.print()} disabled={!pages.length}>
            <Printer aria-hidden className="size-4" /> In
          </Button>
        </div>
        <div className="space-y-4">
          {pages.slice(0, 3).map((p, i) => (
            <div key={i} data-paper className="overflow-x-auto rounded-md border border-ivory-300 bg-white p-6 text-black sm:p-10" style={PAPER}>
              {p}
            </div>
          ))}
          {pages.length > 3 && <p className="text-center text-[13px] text-muted">Đang xem trước 3 tờ đầu, khi in sẽ đủ {pages.length} tờ.</p>}
        </div>
      </div>
      {pages.length > 0 && <PrintPages pages={pages} />}
    </div>
  );
}

const PAPER = { fontFamily: '"Times New Roman", Tinos, serif', fontSize: '13pt', lineHeight: 1.5 };

/** Vùng in riêng, đặt ngoài trang để không kéo theo tờ trắng */
function PrintPages({ pages }: { pages: ReactNode[] }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(true), []);
  if (!on) return null;
  return createPortal(
    <div className="office-print print-area hidden bg-white text-black" style={PAPER}>
      <style>{'@media print{@page{size:A4;margin:15mm}body>*:not(.office-print){display:none!important}.office-print{position:static!important}.office-print>div{break-after:page}.office-print>div:last-child{break-after:auto}.office-print tr{break-inside:avoid}.office-print thead{display:table-header-group}}'}</style>
      {pages.map((p, i) => (
        <div key={i}>{p}</div>
      ))}
    </div>,
    document.body,
  );
}

function Text({ label, value, onChange, type = 'text', placeholder, wide }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; wide?: boolean }) {
  return (
    <Field label={label} className={wide ? 'sm:col-span-2' : undefined}>
      {(p) => <Input {...p} type={type} value={value} maxLength={type === 'text' ? 160 : undefined} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

type F = { office: string; school: string; place: string; date: string; signer: string; reason: string; inviteAt: string; inviteOn: string; inviteRoom: string; inviteWhy: string; exam: string; columns: string };
const DOTS = '……………………';
const longDay = (ymd: string) => (ymd ? `ngày ${ymd.slice(8)} tháng ${ymd.slice(5, 7)} năm ${ymd.slice(0, 4)}` : 'ngày …… tháng …… năm ………');

function Head({ f, motto = true }: { f: F; motto?: boolean }) {
  return (
    <div className="flex justify-between gap-4 text-center" style={{ fontSize: '12pt', lineHeight: 1.35 }}>
      <div className="flex-1">
        {f.office && <div className="uppercase">{f.office}</div>}
        <div className="font-bold uppercase">{f.school || DOTS}</div>
      </div>
      {motto && (
        <div className="shrink-0 whitespace-nowrap">
          <div className="font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
          <div className="font-bold underline underline-offset-4">Độc lập - Tự do - Hạnh phúc</div>
        </div>
      )}
    </div>
  );
}

function Sign({ f }: { f: F }) {
  return (
    <div className="mt-4 flex justify-end">
      <div className="text-center">
        <div className="italic">
          {f.place ? `${f.place}, ` : ''}
          {longDay(f.date)}
        </div>
        <div className="font-bold uppercase">{f.signer}</div>
        <div className="h-20" />
      </div>
    </div>
  );
}

function Confirm({ s, f, year }: { s: RegisterStudent; f: F; year: string | null }) {
  return (
    <div>
      <Head f={f} />
      <h2 className="mt-10 text-center font-bold" style={{ fontSize: '16pt' }}>
        GIẤY XÁC NHẬN HỌC SINH
      </h2>
      <p className="mt-6 indent-8">{f.school || DOTS} xác nhận:</p>
      <p>
        Em: <b className="uppercase">{s.fullName}</b>
        {s.gender && s.gender !== 'OTHER' && <span className="ml-10">Giới tính: {GENDER_LABEL[s.gender]}</span>}
      </p>
      <p>Ngày sinh: {s.dateOfBirth ? dmy(s.dateOfBirth) : DOTS}</p>
      <p>Mã học sinh: {s.studentCode}</p>
      <p>Địa chỉ: {s.address || DOTS + DOTS}</p>
      <p>
        Hiện là học sinh lớp <b>{s.className}</b>, năm học {year ?? DOTS} của trường.
      </p>
      <p className="mt-2 indent-8">Giấy này được cấp theo đề nghị của học sinh và gia đình để {f.reason.trim().replace(/\.$/, '') || DOTS}.</p>
      <Sign f={f} />
    </div>
  );
}

function Invites({ two, f }: { two: RegisterStudent[]; f: F }) {
  return (
    <div style={{ fontSize: '12pt', lineHeight: 1.4 }}>
      {two.map((s, i) => (
        <div key={s.classId + s.id} className={i ? 'mt-5 border-t border-dashed border-black pt-5' : undefined}>
          <Head f={f} />
          <h2 className="mt-4 text-center font-bold" style={{ fontSize: '15pt' }}>
            GIẤY MỜI PHỤ HUYNH
          </h2>
          <p className="mt-2">
            Kính gửi: Phụ huynh em <b>{s.fullName}</b>, học sinh lớp <b>{s.className}</b>
          </p>
          <p>
            Nhà trường trân trọng kính mời quý phụ huynh đến trường vào lúc <b>{f.inviteAt ? f.inviteAt.replace(':', ' giờ ') : '……'}</b>, {longDay(f.inviteOn)}.
          </p>
          <p>Địa điểm: {f.inviteRoom || DOTS + DOTS}</p>
          <p>Nội dung: {f.inviteWhy.trim().replace(/\.$/, '') || DOTS + DOTS}.</p>
          <p>Rất mong quý phụ huynh đến đúng giờ. Trân trọng cảm ơn.</p>
          <Sign f={f} />
        </div>
      ))}
    </div>
  );
}

const cell = 'border border-black px-1.5 py-0.5';

function ExamRoom({ n, room, f, year }: { n: number; room: (RegisterStudent & { sbd: string })[]; f: F; year: string | null }) {
  return (
    <div style={{ fontSize: '12pt', lineHeight: 1.35 }}>
      <Head f={f} motto={false} />
      <h2 className="mt-3 text-center font-bold uppercase" style={{ fontSize: '14pt' }}>
        {f.exam || 'Danh sách thi'}
        {year && ` · Năm học ${year}`}
      </h2>
      <p className="mb-2 text-center font-bold">DANH SÁCH PHÒNG THI SỐ {String(n).padStart(2, '0')}</p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {['STT', 'SBD', 'Họ và tên', 'Ngày sinh', 'Lớp', 'Số tờ', 'Ký nộp', 'Ghi chú'].map((h) => (
              <th key={h} className={cell}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {room.map((s, i) => (
            <tr key={s.id}>
              <td className={cn(cell, 'text-center')}>{i + 1}</td>
              <td className={cn(cell, 'whitespace-nowrap text-center font-bold')}>{s.sbd}</td>
              <td className={cell}>{s.fullName}</td>
              <td className={cn(cell, 'text-center')}>{s.dateOfBirth ? dmy(s.dateOfBirth) : ''}</td>
              <td className={cn(cell, 'text-center')}>{s.className}</td>
              <td className={cell} />
              <td className={cn(cell, 'w-20')} />
              <td className={cn(cell, 'w-20')} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2">Danh sách có {room.length} thí sinh. Có mặt: ……… Vắng: ……… Số bài: ……… Số tờ: ………</p>
      <div className="mt-3 flex justify-around text-center font-bold">
        <div>GIÁM THỊ 1</div>
        <div>GIÁM THỊ 2</div>
      </div>
    </div>
  );
}

function ClassList({ name, rows, f, year }: { name: string; rows: RegisterStudent[]; f: F; year: string | null }) {
  const blank = f.columns.split('|').map((c) => c.trim());
  return (
    <div style={{ fontSize: '12pt', lineHeight: 1.35 }}>
      <Head f={f} motto={false} />
      <h2 className="mb-2 mt-3 text-center font-bold" style={{ fontSize: '14pt' }}>
        DANH SÁCH HỌC SINH LỚP {name.toUpperCase()}
        {year && ` · NĂM HỌC ${year}`}
      </h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {['STT', 'Họ và tên', 'Ngày sinh', 'Giới tính'].map((h) => (
              <th key={h} className={cell}>
                {h}
              </th>
            ))}
            {blank.map((b, i) => (
              <th key={i} className={cn(cell, 'min-w-12')}>
                {b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.id}>
              <td className={cn(cell, 'text-center')}>{i + 1}</td>
              <td className={cell}>{s.fullName}</td>
              <td className={cn(cell, 'text-center')}>{s.dateOfBirth ? dmy(s.dateOfBirth) : ''}</td>
              <td className={cn(cell, 'text-center')}>{s.gender ? GENDER_LABEL[s.gender] : ''}</td>
              {blank.map((_, k) => (
                <td key={k} className={cell} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2">Danh sách có {rows.length} học sinh.</p>
    </div>
  );
}
