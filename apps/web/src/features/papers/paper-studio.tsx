'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, FileDown, Printer, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { ErrorState, ListSkeleton } from '@/components/ui/states';
import { useSession } from '@/features/auth/session-store';
import { type OfficeRegister, useOfficeRegister } from '@/features/office/api';
import { api, saveBlob } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useArea } from '@/lib/use-area';
import { DEFAULT_EXAM, type ExamConfig, planExam } from './exam-plan';
import { ExamPlanner } from './exam-planner';
import { PaperEditor, PaperTools } from './paper-editor';
import { fitLayout, type Layout, makePdf, pageCount, paperDocument, printPapers } from './paper-export';
import { buildUnits, cleanHtml, type DocKey, DOCS, docsFor, EXAM_COLUMNS, type ExamColumn, FIELDS, fieldsOf, dmy, longDay, type Person, readPaper, renderEdit, renderPrint, SLIP, TEMPLATES, whenText } from './paper-model';
import { GROUPS } from './paper-forms';
import { PeoplePicker, type Picked } from './people-picker';

/** Phần hoàn tác được */
interface Draft {
  templates: Partial<Record<DocKey, string>>;
  values: Record<string, string>;
  /** Giấy đã sửa riêng, khóa "loại:em" */
  own: Record<string, string>;
}
interface Options {
  size: number;
  perSheet: Layout['perSheet'];
  columns: string;
  exam: ExamConfig;
  examColumns: ExamColumn[];
}
const COLUMNS: Record<string, string[]> = { note: ['Ghi chú'], sign: ['Ký tên'], five: ['', '', '', '', ''], none: [] };
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function read<T>(store: 'localStorage' | 'sessionStorage', key: string): Partial<T> {
  try {
    const v: unknown = JSON.parse(window[store].getItem(key) ?? '{}');
    return v && typeof v === 'object' ? (v as Partial<T>) : {};
  } catch {
    return {};
  }
}
function write(store: 'localStorage' | 'sessionStorage', key: string, v: unknown) {
  try {
    window[store].setItem(key, JSON.stringify(v));
  } catch {
    /* hết chỗ hoặc bị chặn: vẫn dùng bình thường */
  }
}

export function PaperPage() {
  const q = useOfficeRegister();
  const { office } = useArea();
  return (
    <div>
      <PageHeader eyebrow={office ? 'Giáo vụ' : 'Lớp học'} title="In giấy tờ" description="Chọn mẫu, sửa chữ ngay trên tờ giấy, rồi in hoặc xuất PDF." />
      <div className="mt-6">
        {q.isPending && <ListSkeleton rows={6} />}
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data && <Studio data={q.data} docs={docsFor(office)} />}
      </div>
    </div>
  );
}

function Studio({ data, docs }: { data: OfficeRegister; docs: DocKey[] }) {
  const user = useSession((s) => s.user);
  const params = useSearchParams();
  const { office } = useArea();
  const store = `teacheros:papers:${user?.id ?? ''}:${office ? 'office' : 'teacher'}`;

  const students = useMemo(() => data.students.map((s) => ({ ...s, key: `${s.classId}:${s.id}` })), [data]);
  const [init] = useState(() => {
    const kept = read<{ templates: Draft['templates']; values: Record<string, string>; options: Options }>('localStorage', store);
    const now = read<{ values: Record<string, string>; own: Draft['own']; picked: Picked; doc: DocKey; pins: Record<string, string> }>('sessionStorage', store);
    const ids = (params.get('ids') ?? '').split(',').filter(Boolean);
    const klass = params.get('classId');
    let picked: Picked = { source: 'class', classIds: [], keys: [], file: [], ...now.picked };
    if (ids.length || klass) {
      const seen = new Set<string>();
      const hit = students.filter((s) => (ids.length ? ids.includes(s.id) && !seen.has(s.id) && !!seen.add(s.id) : s.classId === klass));
      picked = { ...picked, source: 'class', classIds: [...new Set(hit.map((s) => s.classId))], keys: hit.map((s) => s.key) };
    } else if (picked.source === 'class') {
      // Học sinh có thể đã chuyển lớp từ lần trước
      const has = new Set(students.map((s) => s.key));
      picked = { ...picked, keys: picked.keys.filter((k) => has.has(k)) };
    }
    const templates: Draft['templates'] = {};
    for (const k of Object.keys(TEMPLATES) as DocKey[]) if (typeof kept.templates?.[k] === 'string') templates[k] = cleanHtml(kept.templates[k]);
    return {
      doc: ([params.get('doc'), now.doc].find((d) => docs.includes(d as DocKey)) as DocKey | undefined) ?? docs[0],
      picked,
      pins: now.pins ?? {},
      options: {
        size: 13,
        perSheet: 1,
        columns: 'note',
        ...kept.options,
        exam: { ...DEFAULT_EXAM, ...kept.options?.exam },
        examColumns: (kept.options?.examColumns ?? ['dob', 'class', 'sheets', 'sign', 'note']).filter((c) => c in EXAM_COLUMNS),
      } as Options,
      draft: {
        templates,
        own: Object.fromEntries(Object.entries(now.own ?? {}).map(([k, v]) => [k, cleanHtml(String(v))])),
        values: {
          school: user?.schoolName || data.school.name,
          signDate: longDay(today()),
          year: data.year ?? '',
          examName: 'Kiểm tra cuối học kỳ I',
          reason: 'bổ túc hồ sơ',
          term: 'học kỳ I',
          cost: 'không thu',
          teacher: office ? '' : (user?.fullName ?? ''),
          topic: 'tình hình học tập và rèn luyện của học sinh',
          signer: office ? 'HIỆU TRƯỞNG' : 'GIÁO VIÊN CHỦ NHIỆM',
          signerName: office ? '' : (user?.fullName ?? ''),
          ...kept.values,
          ...now.values,
        },
      } as Draft,
    };
  });

  // Đường dẫn chỉ dùng để mở lần đầu: bỏ đi để F5 giữ đúng mẫu và danh sách đang làm
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const [doc, setDoc] = useState<DocKey>(init.doc);
  const [picked, setPicked] = useState<Picked>(init.picked);
  const [options, setOptions] = useState<Options>(init.options);
  const [draft, setDraft] = useState<Draft>(init.draft);
  const [at, setAt] = useState(0);
  const [pins, setPins] = useState(init.pins);
  const [view, setView] = useState<'plan' | 'paper'>('plan');
  const [onlyThis, setOnlyThis] = useState(false);
  const [copies, setCopies] = useState(1);
  const [version, setVersion] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // ───────── Hoàn tác ─────────
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const lastEdit = useRef(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const change = useCallback((next: (d: Draft) => Draft, step = false) => {
    const d = draftRef.current;
    const n = next(d);
    if (JSON.stringify(n) === JSON.stringify(d)) return;
    draftRef.current = n;
    setDraft(n);
    // Gõ liên tục gom thành một bước
    if (step || Date.now() - lastEdit.current > 900) {
      setPast((p) => [...p.slice(-49), d]);
      setFuture([]);
    }
    lastEdit.current = step ? 0 : Date.now();
  }, []);
  const travel = (from: Draft[], setFrom: (v: Draft[]) => void, to: Draft[], setTo: (v: Draft[]) => void) => {
    const d = from[from.length - 1];
    if (!d) return;
    setTo([...to, draft]);
    setFrom(from.slice(0, -1));
    setDraft(d);
    setVersion((v) => v + 1);
    lastEdit.current = 0;
  };

  // ───────── Tự lưu ─────────
  useEffect(() => {
    const keep = Object.fromEntries(Object.entries(draft.values).filter(([k]) => FIELDS[k]?.keep));
    write('localStorage', store, { templates: draft.templates, values: keep, options });
    // Tên học sinh chỉ giữ trong thẻ đang mở, đóng thẻ là hết
    write('sessionStorage', store, { values: draft.values, own: draft.own, picked, doc, pins });
  }, [store, draft, options, picked, doc, pins]);

  // ───────── Các tờ giấy ─────────
  const people: Person[] = useMemo(() => {
    const on = new Set(picked.keys);
    return (picked.source === 'file' ? picked.file : students).filter((s) => on.has(s.key));
  }, [picked, students]);
  const plan = useMemo(() => planExam(people, options.exam, pins), [people, options.exam, pins]);
  const examName = draft.values.examName ?? '';
  const school = draft.values.school ?? '';
  const year = draft.values.year ?? '';
  const units = useMemo(() => buildUnits(doc, people, { columns: COLUMNS[options.columns] ?? [], examColumns: options.examColumns, plan, examName, school, year }), [doc, people, options.columns, options.examColumns, plan, examName, school, year]);
  const index = Math.min(at, Math.max(0, units.length - 1));
  const unit = units[index];
  const template = draft.templates[doc] ?? TEMPLATES[doc];
  // Sửa riêng gắn với đúng tên và bảng đang có: đổi danh sách thì không dùng nhầm bản cũ
  const ownKey = useCallback((u: { key: string; s: Record<string, string> }) => `${doc}:${u.key}:${u.s.name ?? `${u.s.room ?? ''}${u.s.count ?? ''}`}`, [doc]);
  const own = unit ? draft.own[ownKey(unit)] : undefined;
  const papers = useMemo(() => units.map((u) => draft.own[ownKey(u)] ?? renderPrint(template, u, draft.values)), [units, draft.own, draft.values, template, ownKey]);
  const ownCount = units.filter((u) => draft.own[ownKey(u)] !== undefined).length;

  // Danh sách dài thì một giấy một tờ; phiếu ghi tay thì in nhiều giấy một tờ, nhiều bản được
  const canPair = !template.includes('{{b:table}}');
  const single = canPair && units.length === 1;
  const [layout, setLayout] = useState<Layout & { tight: boolean }>({ size: options.size, perSheet: 1, tight: false });
  const [pages, setPages] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      const l = fitLayout(papers, { size: options.size, perSheet: canPair ? options.perSheet : 1 });
      setLayout((o) => (o.size === l.size && o.perSheet === l.perSheet && o.tight === l.tight ? o : l));
      setPages(papers[index] ? pageCount(papers[index], l.size) : 1);
    }, 200);
    return () => clearTimeout(t);
  }, [papers, options.size, options.perSheet, canPair, index]);

  // Giấy đã sửa riêng thì luôn mở ở chế độ riêng, để không tưởng nhầm là đang sửa mẫu chung
  const personal = onlyThis || own !== undefined;
  const html = !unit ? '' : personal ? (own ?? renderPrint(template, unit, draft.values)) : renderEdit(template, unit, draft.values);

  const onEdit = (root: HTMLElement) => {
    if (!unit) return;
    if (personal) {
      const r = readPaper(root, false);
      change((d) => ({ ...d, own: { ...d.own, [ownKey(unit)]: r.html } }));
    } else {
      const r = readPaper(root, true);
      change((d) => ({ ...d, templates: { ...d.templates, [doc]: r.html }, values: { ...d.values, ...r.values } }));
    }
  };
  const setValue = (k: string, v: string) => change((d) => ({ ...d, values: { ...d.values, [k]: v } }));
  const dropOwn = () => {
    if (!unit) return;
    change((d) => ({ ...d, own: Object.fromEntries(Object.entries(d.own).filter(([k]) => k !== ownKey(unit))) }), true);
    setOnlyThis(false);
    setVersion((v) => v + 1);
  };
  const reset = () => {
    change((d) => ({ ...d, templates: Object.fromEntries(Object.entries(d.templates).filter(([k]) => k !== doc)) }), true);
    setVersion((v) => v + 1);
    setAsking(false);
    toast.success('Đã về mẫu gốc. Bấm Hoàn tác nếu muốn lấy lại.');
  };
  const slip = template.includes('class="p-slip"');
  const toggleSlip = () => {
    change((d) => {
      const t = d.templates[doc] ?? TEMPLATES[doc];
      const i = t.search(/<div class="p-slip"/);
      return { ...d, templates: { ...d.templates, [doc]: i < 0 ? t + SLIP : t.slice(0, i) + t.slice(t.indexOf('</div>', i) + 6) } };
    }, true);
    setVersion((v) => v + 1);
  };

  // ───────── Xuất ─────────
  const names = new Set(people.map((p) => p.className).filter(Boolean));
  const fileTitle = (one: boolean) => `${DOCS[doc].file}${one && unit ? ` - ${unit.label}` : ''}${names.size === 1 ? ` - ${[...names][0]}` : ''}`.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 100);
  const missing = fieldsOf(template).filter((k) => !FIELDS[k].optional && !draft.values[k]?.trim());
  const run = async (how: 'pdf' | 'print', one: boolean) => {
    const list = one ? [papers[index]] : single ? Array.from({ length: copies }, () => papers[0]) : papers;
    if (!list.length) return;
    setBusy(`${how}${one}`);
    const name = fileTitle(one);
    const tid = toast.loading(how === 'pdf' ? 'Đang tạo file PDF…' : 'Đang mở hộp in…');
    try {
      const l = fitLayout(papers, { size: options.size, perSheet: canPair ? options.perSheet : 1 });
      if (how === 'print') await printPapers(paperDocument(list, l, name), name);
      else saveBlob(await makePdf(list, l, name, (done, total) => toast.loading(`Đang tạo file PDF… trang ${done}/${total}`, { id: tid })), `${name}.pdf`);
      const holes = missing.length ? `Còn để dấu chấm: ${missing.map((k) => FIELDS[k].label.toLowerCase()).join(', ')}.` : undefined;
      if (how === 'pdf') toast.success(`Đã tải ${name}.pdf`, { id: tid, description: holes });
      else toast.dismiss(tid);
    } catch (e) {
      console.error(e);
      toast.error(how === 'pdf' ? 'Không tạo được PDF. Bấm In rồi chọn “Lưu dưới dạng PDF”.' : 'Không mở được hộp in', { id: tid });
    }
    setBusy(null);
  };

  const excel = async () => {
    setBusy('excel');
    try {
      const cols = ['STT', 'Số báo danh', 'Họ và tên', 'Ngày sinh', 'Lớp', 'Mã học sinh', 'Phòng thi'];
      const line = (p: Person & { sbd: string }, room: string, i: number) => [i + 1, p.sbd, p.fullName, p.dateOfBirth ? dmy(p.dateOfBirth) : '', p.className, p.studentCode, room];
      const rooms = plan.rooms.filter((r) => r.list.length);
      const title = [examName, draft.values.year && `năm học ${draft.values.year}`].filter(Boolean).join(', ');
      const body = {
        sheets: [
          { name: 'Tất cả', title: `Danh sách thí sinh. ${title}`, head: cols, rows: rooms.flatMap((r) => r.list.map((p) => ({ p, room: r.label }))).map((x, i) => line(x.p, x.room, i)) },
          { name: 'Các phòng', title: `Các phòng thi. ${title}`, head: ['STT', 'Phòng', 'Vị trí', 'Số em', 'Số chỗ', 'Giám thị 1', 'Giám thị 2'], rows: rooms.map((r, i) => [i + 1, r.label, r.place, r.list.length, r.seats, r.sup1, r.sup2]) },
          ...rooms.map((r) => ({ name: `Phòng ${r.label}`, title: `Phòng thi ${r.label}${r.place ? `, ${r.place}` : ''}. ${title}`, head: cols, rows: r.list.map((p, i) => line(p, r.label, i)) })),
        ],
      };
      saveBlob(await api<Blob>('/office/sheets', { method: 'POST', body, blob: true }), 'Xếp phòng thi.xlsx');
      toast.success('Đã tải Xếp phòng thi.xlsx');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được file Excel');
    }
    setBusy(null);
  };

  const planning = !!DOCS[doc].exam && view === 'plan';
  const sheets = Math.ceil(units.length / layout.perSheet);
  const step = (n: number) => {
    setAt(Math.min(units.length - 1, Math.max(0, index + n)));
    setOnlyThis(false);
  };

  return (
    <div className="grid gap-8 xl:grid-cols-[360px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Field label="Loại giấy" hint={DOCS[doc].note}>
          {(p) => (
            <Select
              {...p}
              value={doc}
              onChange={(e) => {
                setDoc(e.target.value as DocKey);
                setAt(0);
                setOnlyThis(false);
              }}
            >
              {Object.entries(GROUPS).map(([g, label]) => (
                <optgroup key={g} label={label}>
                  {docs
                    .filter((k) => DOCS[k].group === g)
                    .map((k) => (
                      <option key={k} value={k}>
                        {DOCS[k].label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>

        {DOCS[doc].per === 'once' ? (
          <p className="rounded-md border border-ivory-300 bg-white p-4 text-[13px] text-muted">Mẫu này dùng chung, không cần chọn học sinh. Có thể gõ sẵn nội dung lên giấy rồi mới in.</p>
        ) : (
          <PeoplePicker
            students={students}
            value={picked}
            onChange={(v) => {
              setPicked(v);
              setOnlyThis(false);
            }}
          />
        )}

        <section aria-label="Thông tin trên giấy" className="grid gap-3" hidden={!fieldsOf(template).length}>
          <h2 className="text-sm font-semibold">Thông tin chung trên giấy</h2>
          {fieldsOf(template).map((k) => (
            <ValueField key={k} k={k} value={draft.values[k] ?? ''} onChange={(v) => setValue(k, v)} />
          ))}
        </section>

        <section aria-label="Cách in" className="grid gap-3 sm:grid-cols-2">
          <h2 className="text-sm font-semibold sm:col-span-2">Cách in</h2>
          <Field label="Cỡ chữ">
            {(p) => (
              <Select {...p} value={options.size} onChange={(e) => setOptions({ ...options, size: Number(e.target.value) })}>
                {[11, 12, 13, 14].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {canPair && (
            <Field label="Số giấy trên một tờ A4">
              {(p) => (
                <Select {...p} value={options.perSheet} onChange={(e) => setOptions({ ...options, perSheet: Number(e.target.value) as Layout['perSheet'] })}>
                  <option value={1}>1 giấy</option>
                  <option value={2}>2 giấy, cắt đôi</option>
                  <option value={3}>3 giấy, cắt ba</option>
                </Select>
              )}
            </Field>
          )}
          {single && (
            <Field label="Số bản">
              {(p) => (
                <Input {...p} type="number" inputMode="numeric" min={1} max={60} value={copies || ''} onChange={(e) => setCopies(Math.min(60, Math.max(0, Math.floor(Number(e.target.value)) || 0)))} onBlur={() => setCopies((c) => c || 1)} />
              )}
            </Field>
          )}
          {layout.tight && <p className="text-[12px] leading-4 text-warning sm:col-span-2">{layout.perSheet === 1 ? `${canPair && options.perSheet > 1 ? 'Nội dung dài quá nửa tờ A4 nên vẫn in mỗi giấy một tờ. ' : ''}${layout.size < options.size ? `Thu chữ còn cỡ ${String(layout.size).replace('.', ',')} để bớt trang.` : ''}` : `${layout.perSheet < options.perSheet ? 'Không vừa 3 giấy, in 2 giấy một tờ' : 'Đã xếp vừa'}, chữ cỡ ${String(layout.size).replace('.', ',')}.`}</p>}
          {(doc === 'exam' || doc === 'door') && (
            <fieldset className="sm:col-span-2">
              <legend className="mb-1.5 text-[13px] font-medium">Các cột trong bảng</legend>
              <div className="grid grid-cols-2 gap-x-3">
                {(Object.keys(EXAM_COLUMNS) as ExamColumn[])
                  .filter((c) => doc === 'exam' || ['code', 'dob', 'gender', 'class'].includes(c))
                  .map((c) => (
                    <label key={c} className="flex min-h-8 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={options.examColumns.includes(c)}
                        onChange={(e) => setOptions({ ...options, examColumns: (Object.keys(EXAM_COLUMNS) as ExamColumn[]).filter((x) => (x === c ? e.target.checked : options.examColumns.includes(x))) })}
                        className="size-4 accent-navy-900"
                      />
                      {EXAM_COLUMNS[c]}
                    </label>
                  ))}
              </div>
            </fieldset>
          )}
          {doc === 'list' && (
            <Field label="Cột trống" className="sm:col-span-2">
              {(p) => (
                <Select {...p} value={options.columns} onChange={(e) => setOptions({ ...options, columns: e.target.value })}>
                  <option value="note">Cột ghi chú</option>
                  <option value="sign">Cột ký tên</option>
                  <option value="five">Năm cột trống</option>
                  <option value="none">Không thêm cột</option>
                </Select>
              )}
            </Field>
          )}
          {doc === 'meeting' && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={slip} onChange={toggleSlip} className="size-4 accent-navy-900" /> Kèm phiếu xác nhận để phụ huynh gửi lại
            </label>
          )}
        </section>
      </div>

      <div className="min-w-0">
        {DOCS[doc].exam && (
          <div role="tablist" aria-label="Phòng thi" className="mb-4 flex gap-6 border-b border-ivory-300">
            {(
              [
                ['plan', '1. Xếp phòng'],
                ['paper', '2. Xem và in giấy'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cn('-mb-px min-h-10 border-b-2 text-sm font-medium', view === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-subtle hover:text-ink')}>
                {label}
              </button>
            ))}
          </div>
        )}
        {planning ? (
          plan.total ? (
            <ExamPlanner cfg={options.exam} plan={plan} pins={pins} onCfg={(exam) => setOptions({ ...options, exam })} onPins={setPins} onExcel={excel} busy={busy === 'excel'} />
          ) : (
            <p className="rounded-md border border-dashed border-ivory-300 p-10 text-center text-muted">Chọn các lớp dự thi, hoặc tải danh sách tên, rồi các phòng sẽ hiện ở đây.</p>
          )
        ) : !unit ? (
          <p className="rounded-md border border-dashed border-ivory-300 p-10 text-center text-muted">Chọn lớp hoặc tải danh sách tên để xem {DOCS[doc].label.toLowerCase()}.</p>
        ) : (
          <>
            <div className="z-10 mb-3 md:sticky md:top-16 rounded-md border border-ivory-300 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-200 px-3 py-2">
                <div className="flex min-w-0 items-center gap-1">
                  <Button variant="ghost" size="sm" className="!px-2" aria-label="Giấy trước" disabled={index === 0} onClick={() => step(-1)}>
                    <ChevronLeft aria-hidden className="size-4" />
                  </Button>
                  <span className="min-w-0 text-center text-[13px]">
                    <b className="font-semibold">{unit.label}</b> {unit.note && <span className="text-muted">{unit.note}</span>}{' '}
                    <span className="tabular whitespace-nowrap text-subtle">
                      {index + 1}/{units.length}
                    </span>
                  </span>
                  <Button variant="ghost" size="sm" className="!px-2" aria-label="Giấy sau" disabled={index >= units.length - 1} onClick={() => step(1)}>
                    <ChevronRight aria-hidden className="size-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {units.length > 1 && (
                    <Button variant="ghost" size="sm" disabled={!!busy} loading={busy === 'pdftrue'} onClick={() => run('pdf', true)}>
                      PDF giấy này
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" disabled={!!busy} loading={busy === 'printfalse'} onClick={() => run('print', false)}>
                    <Printer aria-hidden className="size-4" /> In
                  </Button>
                  <Button size="sm" disabled={!!busy} loading={busy === 'pdffalse'} onClick={() => run('pdf', false)}>
                    <FileDown aria-hidden className="size-4" /> Xuất PDF{units.length > 1 ? ` (${units.length})` : ''}
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 py-1">
                <PaperTools onUndo={() => travel(past, setPast, future, setFuture)} onRedo={() => travel(future, setFuture, past, setPast)} canUndo={past.length > 0} canRedo={future.length > 0} />
                <div className="flex flex-wrap items-center gap-2">
                  {units.length > 1 && (
                    <div role="radiogroup" aria-label="Sửa cho" className="flex rounded-xs border border-ivory-300 text-[13px]">
                      {[false, true].map((v) => (
                        <button
                          key={String(v)}
                          type="button"
                          role="radio"
                          aria-checked={personal === v}
                          disabled={own !== undefined && !v}
                          title={own !== undefined && !v ? 'Giấy này đang sửa riêng. Bấm “Bỏ sửa riêng” để theo mẫu chung.' : undefined}
                          onClick={() => setOnlyThis(v)}
                          className={cn('min-h-8 px-2.5 disabled:opacity-50', personal === v ? 'bg-navy-900 text-white' : 'hover:bg-ivory-100')}
                        >
                          {v ? 'Riêng giấy này' : 'Sửa tất cả giấy'}
                        </button>
                      ))}
                    </div>
                  )}
                  {own !== undefined ? (
                    <Button variant="ghost" size="sm" onClick={dropOwn}>
                      <RotateCcw aria-hidden className="size-4" /> Bỏ sửa riêng
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" disabled={draft.templates[doc] === undefined || draft.templates[doc] === cleanTemplate(doc)} onClick={() => setAsking(true)}>
                      <RotateCcw aria-hidden className="size-4" /> Về mẫu gốc
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <p className="mb-2 text-[13px] text-muted">
              {personal ? `Đang sửa riêng cho ${unit.label}, các giấy khác giữ nguyên. Ô thông tin bên cạnh không đổi giấy này nữa.` : 'Bấm vào chữ trên giấy để sửa. Ô xanh là thông tin chung; chữ gạch chấm tự điền theo từng em.'}
              {ownCount > 0 && !personal && ` Có ${ownCount} giấy đã sửa riêng.`}
            </p>
            <PaperEditor key={`${doc}:${unit.key}:${personal}`} html={html} version={version} size={layout.size} perSheet={layout.perSheet} pages={pages} onStart={() => (lastEdit.current = 0)} onEdit={onEdit} />
            <p className="mt-2 text-[13px] text-subtle">
              {pages > 1 ? `Giấy này dài ${pages} trang A4. ` : ''}
              {units.length > 1 ? `In tất cả: ${units.length} giấy${layout.perSheet > 1 ? ` trên ${sheets} tờ A4` : ''}. ` : ''}Mẫu đã sửa tự lưu trên máy này cho lần sau.
            </p>
          </>
        )}
      </div>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} onConfirm={reset} title="Về mẫu gốc?" description={`Chữ thầy cô đã sửa trên mẫu “${DOCS[doc].label}” sẽ mất. Thông tin chung như thời gian, địa điểm vẫn giữ.`} confirmLabel="Về mẫu gốc" />
    </div>
  );
}

const originals: Partial<Record<DocKey, string>> = {};
const cleanTemplate = (doc: DocKey) => (originals[doc] ??= cleanHtml(TEMPLATES[doc]));

function ValueField({ k, value, onChange }: { k: string; value: string; onChange: (v: string) => void }) {
  const def = FIELDS[k];
  const list = useId();
  const [time, setTime] = useState('');
  const [day, setDay] = useState('');
  return (
    <div>
      <Field label={def.label + (def.optional ? ' (nếu có)' : '')}>
        {(p) => <Input {...p} value={value} maxLength={200} placeholder={def.hint} list={def.suggest ? list : undefined} onChange={(e) => onChange(e.target.value)} />}
      </Field>
      {def.suggest && (
        <datalist id={list}>
          {def.suggest.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      {def.helper && (
        <div className="mt-1.5 flex gap-2">
          {def.helper === 'when' && (
            <Input
              type="time"
              aria-label="Chọn giờ"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                if (e.target.value || day) onChange(whenText(e.target.value, day));
              }}
              className="h-9 w-32"
            />
          )}
          <Input
            type="date"
            aria-label={def.helper === 'when' ? 'Chọn ngày họp' : 'Chọn ngày ký'}
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              if (def.helper === 'when') onChange(whenText(time, e.target.value));
              else if (e.target.value) onChange(longDay(e.target.value));
            }}
            className="h-9 w-40"
          />
        </div>
      )}
    </div>
  );
}
