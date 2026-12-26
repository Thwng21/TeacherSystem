'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, BookMarked, CheckCircle2, ClipboardPaste, Copy, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useClasses } from '@/features/classes/api';
import { cn } from '@/lib/cn';
import {
  useAppendOutline,
  useAssignCurriculum,
  useCreateCurriculum,
  useCurricula,
  useCurriculum,
  useDeleteCurriculum,
  useDuplicateCurriculum,
  usePreviewOutline,
  useSaveStructure,
  useUpdateCurriculum,
  type CurriculumDetail,
  type CurriculumUnitItem,
} from './api';

const OUTLINE_SAMPLE = `Chủ đề A. Máy tính và cộng đồng
Bài 1. Thông tin và dữ liệu (2 tiết) Tuần 1
Bài 2. Xử lí thông tin (2 tiết) Tuần 2
Bài 3. Thông tin trong máy tính (2 tiết) Tuần 3
Chủ đề B. Mạng máy tính và Internet
Bài 4. Mạng máy tính (2 tiết) Tuần 5
Bài 5. Internet (2 tiết) Tuần 6`;

const STATUS = { DRAFT: 'Bản nháp', ACTIVE: 'Đang dùng', ARCHIVED: 'Lưu trữ' } as const;

// ═════════════════════════ Danh sách ═════════════════════════

export function CurriculumListPage() {
  const q = useCurricula();
  const router = useRouter();
  const dup = useDuplicateCurriculum();
  const del = useDeleteCurriculum();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  return (
    <div>
      <PageHeader
        eyebrow="Chuẩn bị bài dạy"
        title="Phân phối chương trình"
        description="Kế hoạch dạy học cả năm: chủ đề, bài, số tiết, tuần dự kiến. Gán cho lớp và gắn bài vào tiết trên thời khóa biểu để biết lớp nào đang chậm tiến độ."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" /> Tạo phân phối
          </Button>
        }
      />
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={3} />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          className="mt-8"
          icon={<BookMarked aria-hidden />}
          title="Chưa có phân phối chương trình"
          description="Dán mục lục SGK (Chủ đề… / Bài… (2 tiết) Tuần 1) là có ngay khung chương trình cả năm."
          action={<Button onClick={() => setCreating(true)}>Tạo phân phối đầu tiên</Button>}
        />
      )}
      {q.data && q.data.length > 0 && (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {q.data.map((c) => (
            <li key={c.id} className="flex flex-col rounded-sm border border-ivory-300 bg-white p-4 shadow-paper">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-100 font-serif text-[18px] font-bold text-navy-700">{c.gradeLevel}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/teacher/curriculum/${c.id}`} className="break-words font-serif text-[19px] font-semibold leading-6 text-navy-900 hover:underline">
                    {c.name}
                  </Link>
                  <div className="text-[12.5px] text-muted">
                    {c.subject} · Khối {c.gradeLevel}
                    {c.textbookSeries ? ` · ${c.textbookSeries}` : ''}
                    {c.academicYear ? ` · ${c.academicYear}` : ''}
                  </div>
                </div>
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium', c.status === 'ACTIVE' ? 'bg-leaf-100 text-leaf-600' : 'bg-ivory-100 text-muted')}>
                  {STATUS[c.status]}
                </span>
              </div>
              <p className="mt-3 text-[13px] text-muted">
                {c.units} chủ đề · {c.lessons} bài · {c.periods} tiết
              </p>
              {c.classes.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {c.classes.map((k) => (
                    <li key={k.id} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-2 text-[12.5px]">
                      <span className="truncate font-medium">Lớp {k.name}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-ivory-200">
                        <span className="block h-full bg-teal-600" style={{ width: `${c.lessons ? Math.round((k.taught / c.lessons) * 100) : 0}%` }} />
                      </span>
                      <span className="tabular text-subtle">
                        {k.taught}/{c.lessons}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[12.5px] text-subtle">Chưa gán cho lớp nào</p>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Link href={`/teacher/curriculum/${c.id}`} className="inline-flex flex-1 items-center justify-center rounded-sm bg-navy-900 px-3 py-2 text-[13.5px] font-medium text-ivory-50 hover:bg-navy-800">
                  Mở
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const r = await dup.mutateAsync(c.id);
                    toast.success('Đã tạo bản sao');
                    router.push(`/teacher/curriculum/${r.id}`);
                  }}
                >
                  <Copy aria-hidden className="size-4" /> Sao chép
                </Button>
                <Button variant="ghost" size="sm" aria-label="Xóa" onClick={() => setDeleting({ id: c.id, name: c.name })}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <CreateCurriculumDialog open={creating} onClose={() => setCreating(false)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa phân phối chương trình?"
        description={`“${deleting?.name}” sẽ bị xóa và bỏ gán khỏi các lớp. Các tiết đã dạy trên thời khóa biểu vẫn được giữ.`}
        confirmLabel="Xóa"
        tone="danger"
        loading={del.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          await del.mutateAsync(deleting.id);
          toast.success('Đã xóa');
          setDeleting(null);
        }}
      />
    </div>
  );
}

function CreateCurriculumDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateCurriculum();
  const preview = usePreviewOutline();
  const [name, setName] = useState('');
  const [grade, setGrade] = useState(6);
  const [series, setSeries] = useState('Kết nối tri thức với cuộc sống');
  const [outline, setOutline] = useState('');

  useEffect(() => {
    if (!outline.trim()) return;
    const t = setTimeout(() => preview.mutate(outline), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outline]);

  const parsed = outline.trim() ? (preview.data ?? []) : [];
  const lessons = parsed.reduce((a, u) => a + u.lessons.length, 0);

  const submit = async () => {
    if (!name.trim()) {
      toast.error('Nhập tên phân phối chương trình');
      return;
    }
    try {
      const c = await create.mutateAsync({ name: name.trim(), gradeLevel: grade, textbookSeries: series.trim() || null, outline: outline.trim() || undefined });
      toast.success('Đã tạo phân phối chương trình');
      onClose();
      router.push(`/teacher/curriculum/${c.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Tạo phân phối chương trình"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Tạo{lessons ? ` (${lessons} bài)` : ''}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
        <Field label="Tên" required>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tin học 6 — năm học 2026-2027" maxLength={200} />}
        </Field>
        <Field label="Khối">
          {(p) => (
            <Select {...p} value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Khối {g}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Bộ sách" className="sm:col-span-2">
          {(p) => <Input {...p} value={series} onChange={(e) => setSeries(e.target.value)} maxLength={120} list="series" />}
        </Field>
        <datalist id="series">
          <option value="Kết nối tri thức với cuộc sống" />
          <option value="Chân trời sáng tạo" />
          <option value="Cánh Diều" />
        </datalist>
        <Field
          label="Mục lục (không bắt buộc)"
          className="sm:col-span-2"
          hint="Mỗi dòng một chủ đề hoặc một bài. Ghi “(2 tiết)” và “Tuần 3” nếu có. Có thể bỏ trống rồi soạn sau."
        >
          {(p) => <Textarea {...p} rows={8} value={outline} onChange={(e) => setOutline(e.target.value)} placeholder={OUTLINE_SAMPLE} className="font-mono text-[12.5px]" />}
        </Field>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <Button size="sm" variant="ghost" onClick={() => setOutline(OUTLINE_SAMPLE)}>
          Dùng ví dụ
        </Button>
        {parsed.length > 0 && (
          <span className="text-[12.5px] text-leaf-600">
            Đọc được {parsed.length} chủ đề, {lessons} bài
          </span>
        )}
      </div>
    </Dialog>
  );
}

// ═════════════════════════ Chi tiết ═════════════════════════

export function CurriculumDetailPage({ id }: { id: string }) {
  const q = useCurriculum(id);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={6} />;
  return <CurriculumEditor key={q.data.id} c={q.data} />;
}

function CurriculumEditor({ c }: { c: CurriculumDetail }) {
  const save = useSaveStructure(c.id);
  const update = useUpdateCurriculum(c.id);
  const append = useAppendOutline(c.id);
  const [units, setUnits] = useState<CurriculumUnitItem[]>(c.units);
  const [dirty, setDirty] = useState(false);
  const [classView, setClassView] = useState<string | null>(c.classes[0]?.id ?? null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);

  useEffect(() => {
    if (!dirty) setUnits(c.units);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c]);

  const edit = (fn: (u: CurriculumUnitItem[]) => CurriculumUnitItem[]) => {
    setUnits((u) => fn(structuredClone(u)));
    setDirty(true);
  };
  const cls = c.classes.find((k) => k.id === classView) ?? null;
  const taught = new Set(cls?.taught ?? []);
  const planned = new Set(cls?.planned ?? []);
  const totals = useMemo(() => {
    const ls = units.flatMap((u) => u.lessons);
    return { lessons: ls.length, periods: ls.reduce((a, l) => a + (Number(l.periods) || 0), 0) };
  }, [units]);

  const doSave = async () => {
    const bad = units.findIndex((u) => !u.title.trim() || u.lessons.some((l) => !l.title.trim()));
    if (bad >= 0) {
      toast.error(`Chủ đề ${bad + 1} còn ô tên trống`);
      return;
    }
    try {
      const r = await save.mutateAsync(units);
      setUnits(r.units);
      setDirty(false);
      toast.success('Đã lưu phân phối chương trình');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không lưu được');
    }
  };

  let lessonNo = 0;
  return (
    <div>
      <Link href="/teacher/curriculum" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="size-3.5" /> Tất cả phân phối
      </Link>
      <PageHeader
        className="mt-2"
        eyebrow={`${c.subject} · Khối ${c.gradeLevel}${c.academicYear ? ` · ${c.academicYear}` : ''}${c.currentWeek ? ` · đang ở tuần ${c.currentWeek}` : ''}`}
        title={c.name}
        description={`${units.length} chủ đề · ${totals.lessons} bài · ${totals.periods} tiết${c.textbookSeries ? ` · ${c.textbookSeries}` : ''}`}
        actions={
          <>
            <Select
              aria-label="Trạng thái"
              value={c.status}
              onChange={async (e) => {
                await update.mutateAsync({ status: e.target.value as CurriculumDetail['status'] });
                toast.success('Đã cập nhật trạng thái');
              }}
              className="h-9 w-auto"
            >
              {Object.entries(STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={() => setPasteOpen(true)}>
              <ClipboardPaste aria-hidden className="size-4" /> Dán mục lục
            </Button>
            <Button onClick={doSave} loading={save.isPending} disabled={!dirty}>
              <Save aria-hidden className="size-4" /> Lưu
            </Button>
          </>
        }
      />

      {/* Lớp áp dụng + tiến độ */}
      <section className="mt-6">
        <SectionRule
          title="Lớp áp dụng"
          aside={
            <button type="button" onClick={() => setAssignOpen(true)} className="text-navy-700 hover:underline">
              Chọn lớp
            </button>
          }
        />
        {c.classes.length === 0 ? (
          <p className="text-[13px] text-muted">Chưa gán lớp. Gán lớp để theo dõi tiến độ dạy từng lớp.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {c.classes.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setClassView(classView === k.id ? null : k.id)}
                className={cn(
                  'rounded-sm border px-3 py-2 text-left text-[13px]',
                  classView === k.id ? 'border-teal-600 bg-teal-100' : 'border-ivory-300 bg-white hover:border-navy-300',
                )}
              >
                <div className="font-semibold">Lớp {k.name}</div>
                <div className="text-[12px] text-muted">
                  Đã dạy {k.taught.length}/{totals.lessons} bài
                  {k.behind > 0 && <span className="ml-1 font-medium text-coral-600">· chậm {k.behind} bài</span>}
                </div>
              </button>
            ))}
          </div>
        )}
        {cls && (
          <p className="mt-2 text-[12.5px] text-muted">
            Đang xem tiến độ lớp {cls.name}: <CheckCircle2 aria-hidden className="inline size-3.5 text-leaf-600" /> đã dạy ·{' '}
            <span className="inline-block size-2.5 rounded-full bg-sky-600 align-middle" /> đã xếp tiết. Gắn bài vào tiết ở Thời khóa biểu (bấm vào tiết → Bài dạy).
          </p>
        )}
      </section>

      {/* Chủ đề và bài */}
      <section className="mt-8 space-y-5">
        {units.length === 0 && (
          <EmptyState icon={<BookMarked aria-hidden />} title="Chưa có chủ đề nào" description="Thêm chủ đề, hoặc bấm “Dán mục lục” để tạo nhanh từ SGK." />
        )}
        {units.map((u, ui) => (
          <div key={u.id ?? `n${ui}`} className="rounded-sm border border-ivory-300 bg-white">
            <div className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_auto] items-center gap-2 border-b border-ivory-200 bg-teal-100/50 p-2.5">
              <Input
                value={u.code ?? ''}
                onChange={(e) => edit((x) => ((x[ui].code = e.target.value || null), x))}
                placeholder="Chủ đề A"
                aria-label="Mã chủ đề"
                className="h-9 font-semibold"
                maxLength={20}
              />
              <Input
                value={u.title}
                onChange={(e) => edit((x) => ((x[ui].title = e.target.value), x))}
                placeholder="Tên chủ đề"
                aria-label="Tên chủ đề"
                className="h-9 font-semibold"
                maxLength={200}
              />
              <div className="flex">
                <IconBtn label="Lên" disabled={ui === 0} onClick={() => edit((x) => (x.splice(ui - 1, 0, x.splice(ui, 1)[0]), x))}>
                  <ArrowUp className="size-4" />
                </IconBtn>
                <IconBtn label="Xuống" disabled={ui === units.length - 1} onClick={() => edit((x) => (x.splice(ui + 1, 0, x.splice(ui, 1)[0]), x))}>
                  <ArrowDown className="size-4" />
                </IconBtn>
                <IconBtn label="Xóa chủ đề" onClick={() => confirm(`Xóa chủ đề “${u.title}” và ${u.lessons.length} bài trong đó?`) && edit((x) => (x.splice(ui, 1), x))}>
                  <Trash2 className="size-4" />
                </IconBtn>
              </div>
            </div>
            <ol className="divide-y divide-ivory-200">
              {u.lessons.map((l, li) => {
                lessonNo++;
                const isTaught = !!l.id && taught.has(l.id);
                const isPlanned = !!l.id && planned.has(l.id);
                const late = !!cls && !isTaught && !!c.currentWeek && !!l.plannedWeek && l.plannedWeek < c.currentWeek;
                return (
                  <li key={l.id ?? `n${ui}-${li}`} className={cn('grid grid-cols-[28px_minmax(0,1fr)] gap-2 p-2.5 sm:grid-cols-[28px_minmax(0,1fr)_84px_84px_auto]', late && 'bg-coral-100/40')}>
                    <span className="tabular grid size-7 place-items-center text-[12px] text-subtle">
                      {isTaught ? <CheckCircle2 aria-label="Đã dạy" className="size-5 text-leaf-600" /> : isPlanned ? <span className="size-2.5 rounded-full bg-sky-600" /> : lessonNo}
                    </span>
                    <div className="min-w-0">
                      <Input
                        value={l.title}
                        onChange={(e) => edit((x) => ((x[ui].lessons[li].title = e.target.value), x))}
                        placeholder="Tên bài"
                        aria-label="Tên bài"
                        className="h-9"
                        maxLength={200}
                      />
                      {late && (
                        <p className="mt-1 flex items-center gap-1 text-[12px] text-coral-600">
                          <AlertTriangle aria-hidden className="size-3.5" /> Dự kiến tuần {l.plannedWeek} — lớp {cls?.name} chưa dạy
                        </p>
                      )}
                    </div>
                    <label className="col-start-2 flex items-center gap-1 text-[12px] text-muted sm:col-start-auto">
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={l.periods}
                        onChange={(e) => edit((x) => ((x[ui].lessons[li].periods = Math.max(1, Math.min(20, Number(e.target.value) || 1))), x))}
                        className="h-9 w-14 px-2"
                        aria-label="Số tiết"
                      />
                      tiết
                    </label>
                    <label className="col-start-2 flex items-center gap-1 text-[12px] text-muted sm:col-start-auto">
                      Tuần
                      <Input
                        type="number"
                        min={1}
                        max={60}
                        value={l.plannedWeek ?? ''}
                        onChange={(e) => edit((x) => ((x[ui].lessons[li].plannedWeek = e.target.value ? Math.max(1, Math.min(60, Number(e.target.value))) : null), x))}
                        className="h-9 w-14 px-2"
                        aria-label="Tuần dự kiến"
                      />
                    </label>
                    <div className="col-start-2 flex sm:col-start-auto">
                      <IconBtn label="Lên" disabled={li === 0} onClick={() => edit((x) => (x[ui].lessons.splice(li - 1, 0, x[ui].lessons.splice(li, 1)[0]), x))}>
                        <ArrowUp className="size-4" />
                      </IconBtn>
                      <IconBtn label="Xuống" disabled={li === u.lessons.length - 1} onClick={() => edit((x) => (x[ui].lessons.splice(li + 1, 0, x[ui].lessons.splice(li, 1)[0]), x))}>
                        <ArrowDown className="size-4" />
                      </IconBtn>
                      <IconBtn label="Xóa bài" onClick={() => edit((x) => (x[ui].lessons.splice(li, 1), x))}>
                        <Trash2 className="size-4" />
                      </IconBtn>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="p-2.5">
              <Button size="sm" variant="ghost" onClick={() => edit((x) => (x[ui].lessons.push({ title: '', periods: 1, plannedWeek: null }), x))}>
                <Plus aria-hidden className="size-4" /> Thêm bài
              </Button>
            </div>
          </div>
        ))}
        <Button variant="secondary" onClick={() => edit((x) => [...x, { code: `Chủ đề ${String.fromCharCode(65 + x.length)}`, title: '', lessons: [{ title: '', periods: 1, plannedWeek: null }] }])}>
          <Plus aria-hidden className="size-4" /> Thêm chủ đề
        </Button>
      </section>

      {dirty && (
        <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center justify-end gap-2 border-t border-ivory-300 bg-ivory-50/95 px-4 py-3 backdrop-blur">
          <span className="mr-auto text-[12.5px] text-warning">Có thay đổi chưa lưu</span>
          <Button
            variant="ghost"
            onClick={() => {
              setUnits(c.units);
              setDirty(false);
            }}
          >
            Hoàn tác
          </Button>
          <Button onClick={doSave} loading={save.isPending}>
            <Save aria-hidden className="size-4" /> Lưu
          </Button>
        </div>
      )}

      <Dialog
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Dán mục lục"
        description="Các chủ đề/bài đọc được sẽ được thêm vào cuối. Mỗi dòng một chủ đề hoặc một bài."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPasteOpen(false)}>
              Hủy
            </Button>
            <Button
              loading={append.isPending}
              disabled={!paste.trim() || dirty}
              onClick={async () => {
                try {
                  const r = await append.mutateAsync(paste);
                  setUnits(r.units);
                  setPaste('');
                  setPasteOpen(false);
                  toast.success('Đã thêm từ mục lục');
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : 'Không đọc được');
                }
              }}
            >
              Thêm vào
            </Button>
          </>
        }
      >
        {dirty && <p className="mb-2 text-[12.5px] text-warning">Hãy lưu các thay đổi hiện tại trước khi dán thêm.</p>}
        <Textarea rows={10} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={OUTLINE_SAMPLE} className="font-mono text-[12.5px]" />
      </Dialog>

      <AssignClassesDialog open={assignOpen} onClose={() => setAssignOpen(false)} c={c} />
    </div>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-sm text-muted hover:bg-ivory-100 hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function AssignClassesDialog({ open, onClose, c }: { open: boolean; onClose: () => void; c: CurriculumDetail }) {
  const classes = useClasses();
  const assign = useAssignCurriculum(c.id);
  const [sel, setSel] = useState<Set<string>>(new Set(c.classes.map((k) => k.id)));
  useEffect(() => {
    if (open) setSel(new Set(c.classes.map((k) => k.id)));
  }, [open, c.classes]);
  const list = (classes.data?.items ?? []).filter((k) => k.academicYear.isCurrent || sel.has(k.id));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Lớp áp dụng phân phối"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            loading={assign.isPending}
            onClick={async () => {
              try {
                await assign.mutateAsync([...sel]);
                toast.success('Đã cập nhật lớp');
                onClose();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Không lưu được');
              }
            }}
          >
            Lưu
          </Button>
        </>
      }
    >
      {list.length === 0 ? (
        <p className="text-[13px] text-muted">Chưa có lớp nào trong năm học hiện tại.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((k) => (
            <li key={k.id}>
              <label className={cn('flex cursor-pointer items-center gap-2 rounded-sm border px-3 py-2', sel.has(k.id) ? 'border-teal-600 bg-teal-100/60' : 'border-ivory-300')}>
                <input
                  type="checkbox"
                  checked={sel.has(k.id)}
                  onChange={(e) =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(k.id);
                      else n.delete(k.id);
                      return n;
                    })
                  }
                />
                <span className="min-w-0 flex-1 truncate font-medium">Lớp {k.name}</span>
                <span className={cn('text-[11.5px]', k.gradeLevel === c.gradeLevel ? 'text-leaf-600' : 'text-subtle')}>Khối {k.gradeLevel}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
