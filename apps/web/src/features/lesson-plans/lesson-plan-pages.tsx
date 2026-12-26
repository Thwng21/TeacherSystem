'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, BookOpenText, Copy, Download, History, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useCurricula, useCurriculum } from '@/features/curriculum/api';
import { downloadFile } from '@/lib/api-client';
import { ShareButton } from '@/features/shared-items/share-dialog';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';
import {
  PHASES,
  PLAN_STATUS,
  useCreateLessonPlan,
  useDeleteLessonPlan,
  useDuplicateLessonPlan,
  useLessonPlan,
  useLessonPlans,
  useRestoreVersion,
  useSaveLessonPlan,
  useSaveVersion,
  type LessonActivity,
  type LessonPhase,
  type LessonPlanDetail,
  type SaveLessonPlanInput,
} from './api';

// ═════════════════════════ Danh sách ═════════════════════════

export function LessonPlanListPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState<number | undefined>();
  const [term, setTerm] = useState('');
  const q = useLessonPlans({ search: term || undefined, gradeLevel: grade });
  const dup = useDuplicateLessonPlan();
  const del = useDeleteLessonPlan();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <div>
      <PageHeader
        eyebrow="Chuẩn bị bài dạy"
        title="Giáo án"
        description="Soạn theo khung Công văn 5512 (Mục tiêu · Thiết bị · Tiến trình 4 hoạt động), tự lưu khi gõ, lưu phiên bản, tải về Word để in hoặc nộp tổ chuyên môn."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" /> Soạn giáo án
          </Button>
        }
      />
      <div className="mt-5 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên bài…" className="pl-9" aria-label="Tìm giáo án" />
        </div>
        <Select value={grade ?? ''} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : undefined)} className="w-auto" aria-label="Lọc khối">
          <option value="">Tất cả khối</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Khối {g}
            </option>
          ))}
        </Select>
      </div>
      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={5} />}
      {q.data && q.data.length === 0 && (
        <EmptyState
          className="mt-8"
          icon={<BookOpenText aria-hidden />}
          title={term || grade ? 'Không có giáo án phù hợp' : 'Chưa có giáo án nào'}
          description="Bấm “Soạn giáo án”, chọn bài trong phân phối chương trình — khung 4 hoạt động được tạo sẵn để thầy điền."
        />
      )}
      {q.data && q.data.length > 0 && (
        <ul className="mt-5 divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
          {q.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-navy-100 font-serif text-[16px] font-bold text-navy-700">{p.gradeLevel}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/teacher/lesson-plans/${p.id}`} className="block break-words font-medium text-navy-900 hover:underline">
                  {p.title}
                </Link>
                <div className="truncate text-[12.5px] text-muted">
                  {p.subject} · {p.durationMinutes} phút · {p.activities} hoạt động · bản {p.version}
                  {p.curriculumLesson ? ` · ${p.curriculumLesson}` : ''} · sửa {relativeTime(p.updatedAt)}
                </div>
              </div>
              <span className={cn('rounded-full px-2 py-0.5 text-[11.5px] font-medium', p.status === 'READY' ? 'bg-leaf-100 text-leaf-600' : 'bg-ivory-100 text-muted')}>
                {PLAN_STATUS[p.status]}
              </span>
              <div className="flex">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Nhân bản"
                  title="Nhân bản"
                  onClick={async () => {
                    const r = await dup.mutateAsync(p.id);
                    toast.success('Đã nhân bản giáo án');
                    router.push(`/teacher/lesson-plans/${r.id}`);
                  }}
                >
                  <Copy aria-hidden className="size-4" />
                </Button>
                <Button size="sm" variant="ghost" aria-label="Xóa" title="Xóa" onClick={() => setDeleting({ id: p.id, title: p.title })}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <CreatePlanDialog open={creating} onClose={() => setCreating(false)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa giáo án?"
        description={`“${deleting?.title}” sẽ bị xóa và bỏ liên kết khỏi các tiết trên thời khóa biểu.`}
        confirmLabel="Xóa"
        tone="danger"
        loading={del.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          await del.mutateAsync(deleting.id);
          toast.success('Đã xóa giáo án');
          setDeleting(null);
        }}
      />
    </div>
  );
}

function CreatePlanDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateLessonPlan();
  const curricula = useCurricula();
  const [curId, setCurId] = useState('');
  const cur = useCurriculum(curId || 'none');
  const [lessonId, setLessonId] = useState('');
  const [title, setTitle] = useState('');
  const [grade, setGrade] = useState(6);
  const [duration, setDuration] = useState(45);
  const [template, setTemplate] = useState<'CV5512' | 'BLANK'>('CV5512');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setLessonId('');
  }, [open]);
  useEffect(() => {
    const c = curricula.data?.find((x) => x.id === curId);
    if (c) setGrade(c.gradeLevel);
    setLessonId('');
  }, [curId, curricula.data]);

  const lessons = curId && cur.data ? cur.data.units.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u.code ?? u.title }))) : [];

  const submit = async () => {
    if (!title.trim()) {
      toast.error('Nhập tên bài');
      return;
    }
    try {
      const p = await create.mutateAsync({ title: title.trim(), gradeLevel: grade, curriculumLessonId: lessonId || null, template, durationMinutes: duration });
      onClose();
      router.push(`/teacher/lesson-plans/${p.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không tạo được');
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Soạn giáo án mới"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Bắt đầu soạn
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phân phối chương trình" hint="Không bắt buộc">
          {(p) => (
            <Select {...p} value={curId} onChange={(e) => setCurId(e.target.value)}>
              <option value="">— Không gắn —</option>
              {curricula.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Bài học">
          {(p) => (
            <Select
              {...p}
              value={lessonId}
              disabled={!curId}
              onChange={(e) => {
                setLessonId(e.target.value);
                const l = lessons.find((x) => x.id === e.target.value);
                if (l && !title.trim()) setTitle(l.title);
              }}
            >
              <option value="">— Chọn bài —</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.unit} · {l.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Tên bài" required className="sm:col-span-2">
          {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Bài 1. Thông tin và dữ liệu" />}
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
        <Field label="Thời lượng (phút)">
          {(p) => <Input {...p} type="number" min={5} max={600} value={duration} onChange={(e) => setDuration(Math.max(5, Number(e.target.value) || 45))} />}
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-[13px] font-medium">Khung giáo án</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['CV5512', 'Theo Công văn 5512', '4 hoạt động: Mở đầu, Hình thành kiến thức, Luyện tập, Vận dụng — có sẵn 4 bước tổ chức.'],
                ['BLANK', 'Trang trắng', 'Tự thêm hoạt động theo ý thầy.'],
              ] as const
            ).map(([k, label, hint]) => (
              <label key={k} className={cn('cursor-pointer rounded-sm border p-3', template === k ? 'border-leaf-600 bg-leaf-100/50' : 'border-ivory-300')}>
                <input type="radio" name="tpl" className="sr-only" checked={template === k} onChange={() => setTemplate(k)} />
                <div className="font-medium">{label}</div>
                <div className="text-[12px] text-muted">{hint}</div>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Dialog>
  );
}

// ═════════════════════════ Soạn giáo án ═════════════════════════

export function LessonPlanEditorPage({ id }: { id: string }) {
  const q = useLessonPlan(id);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <ListSkeleton rows={8} />;
  return <Editor key={q.data.id} plan={q.data} />;
}

interface Form extends SaveLessonPlanInput {
  title: string;
  subject: string;
  gradeLevel: number;
  durationMinutes: number;
  objectives: string;
  knowledge: string;
  competencies: string;
  qualities: string;
  equipment: string;
  materials: string;
  status: LessonPlanDetail['status'];
  activities: LessonActivity[];
}

const toForm = (p: LessonPlanDetail): Form => ({
  title: p.title,
  subject: p.subject,
  gradeLevel: p.gradeLevel,
  durationMinutes: p.durationMinutes,
  objectives: p.objectives ?? '',
  knowledge: p.knowledge ?? '',
  competencies: p.competencies ?? '',
  qualities: p.qualities ?? '',
  equipment: p.equipment ?? '',
  materials: p.materials ?? '',
  status: p.status,
  activities: p.activities.map((a) => ({
    phase: a.phase,
    title: a.title,
    objective: a.objective,
    content: a.content,
    organization: a.organization,
    product: a.product,
    assessment: a.assessment,
    durationMinutes: a.durationMinutes,
  })),
});

function Editor({ plan }: { plan: LessonPlanDetail }) {
  const save = useSaveLessonPlan(plan.id);
  const version = useSaveVersion(plan.id);
  const restore = useRestoreVersion(plan.id);
  const [f, setF] = useState<Form>(() => toForm(plan));
  const [state, setState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [historyOpen, setHistoryOpen] = useState(false);
  const pending = useRef<Form | null>(null);

  const doSave = async (form: Form) => {
    if (!form.title.trim() || form.activities.some((a) => !a.title.trim())) {
      setState('error');
      return;
    }
    setState('saving');
    try {
      await save.mutateAsync(form);
      setState(pending.current && pending.current !== form ? 'dirty' : 'saved');
    } catch {
      setState('error');
    }
  };

  // Tự lưu 1,5 giây sau lần gõ cuối
  useEffect(() => {
    if (state !== 'dirty') return;
    const t = setTimeout(() => {
      const form = pending.current;
      if (form) void doSave(form);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, state]);

  // Cảnh báo khi đóng trang lúc chưa lưu
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (state === 'dirty' || state === 'saving') e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [state]);

  const set = (patch: Partial<Form>) =>
    setF((prev) => {
      const next = { ...prev, ...patch };
      pending.current = next;
      setState('dirty');
      return next;
    });
  const setAct = (i: number, patch: Partial<LessonActivity>) => set({ activities: f.activities.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const moveAct = (i: number, d: -1 | 1) => {
    const a = [...f.activities];
    a.splice(i + d, 0, a.splice(i, 1)[0]);
    set({ activities: a });
  };
  const total = f.activities.reduce((s, a) => s + (Number(a.durationMinutes) || 0), 0);

  return (
    <div className="print-area">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/teacher/lesson-plans" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft aria-hidden className="size-3.5" /> Tất cả giáo án
        </Link>
        <span
          className={cn(
            'ml-auto rounded-full px-2.5 py-1 text-[12px]',
            state === 'saved' ? 'bg-leaf-100 text-leaf-600' : state === 'error' ? 'bg-critical-soft text-critical' : 'bg-ivory-100 text-muted',
          )}
          aria-live="polite"
        >
          {state === 'saved' ? 'Đã lưu' : state === 'saving' ? 'Đang lưu…' : state === 'dirty' ? 'Chưa lưu' : 'Chưa lưu được — kiểm tra ô tên trống'}
        </span>
      </div>

      <div className="mt-3 flex flex-col gap-3 border-b border-ivory-200 pb-5 md:flex-row md:items-end">
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-1">
            {plan.curriculumLesson ? `${plan.curriculumLesson.unit.curriculum.name} · ${plan.curriculumLesson.unit.code ?? plan.curriculumLesson.unit.title}` : 'Giáo án'} · bản {plan.version}
          </p>
          <Input
            value={f.title}
            onChange={(e) => set({ title: e.target.value })}
            maxLength={200}
            aria-label="Tên bài"
            className="h-auto border-transparent bg-transparent px-0 py-1 font-serif text-[24px] font-semibold text-navy-900 hover:border-ivory-300 focus:px-2 print:border-0"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <Input value={f.subject} onChange={(e) => set({ subject: e.target.value })} className="h-8 w-28" aria-label="Môn" maxLength={60} />
            <Select value={f.gradeLevel} onChange={(e) => set({ gradeLevel: Number(e.target.value) })} className="h-8 w-24" aria-label="Khối">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                <option key={g} value={g}>
                  Lớp {g}
                </option>
              ))}
            </Select>
            <label className="inline-flex items-center gap-1">
              <Input type="number" min={5} max={600} value={f.durationMinutes} onChange={(e) => set({ durationMinutes: Math.max(5, Number(e.target.value) || 45) })} className="h-8 w-20" aria-label="Thời lượng" />
              phút
            </label>
            <Select value={f.status} onChange={(e) => set({ status: e.target.value as Form['status'] })} className="h-8 w-36" aria-label="Trạng thái">
              {Object.entries(PLAN_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ShareButton kind="LESSON_PLAN" id={plan.id} title={f.title} subject={f.subject} gradeLevel={f.gradeLevel} />
          <Button variant="secondary" onClick={() => setHistoryOpen(true)}>
            <History aria-hidden className="size-4" /> Phiên bản
          </Button>
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden className="size-4" /> In
          </Button>
          <Button
            onClick={async () => {
              if (state !== 'saved' && pending.current) await doSave(pending.current);
              await downloadFile(`/lesson-plans/${plan.id}/export`, `${f.title}.doc`).catch(() => toast.error('Không tải được file'));
            }}
          >
            <Download aria-hidden className="size-4" /> Tải Word
          </Button>
        </div>
      </div>

      <section className="mt-6">
        <SectionRule title="I. Mục tiêu" />
        <div className="grid gap-4 md:grid-cols-2">
          <Area label="1. Yêu cầu cần đạt" value={f.objectives} onChange={(v) => set({ objectives: v })} placeholder="Sau bài học, học sinh…" />
          <Area label="2. Kiến thức" value={f.knowledge} onChange={(v) => set({ knowledge: v })} placeholder="- Nêu được…&#10;- Biết được…" />
          <Area label="3. Năng lực" value={f.competencies} onChange={(v) => set({ competencies: v })} placeholder="Năng lực chung: tự chủ, giao tiếp, hợp tác…&#10;Năng lực Tin học: NLa, NLb…" />
          <Area label="4. Phẩm chất" value={f.qualities} onChange={(v) => set({ qualities: v })} placeholder="Chăm chỉ, trách nhiệm, trung thực…" />
        </div>
      </section>

      <section className="mt-6">
        <SectionRule title="II. Thiết bị dạy học và học liệu" />
        <div className="grid gap-4 md:grid-cols-2">
          <Area label="1. Thiết bị dạy học" value={f.equipment} onChange={(v) => set({ equipment: v })} placeholder="Máy chiếu, máy tính, phòng Tin…" />
          <Area label="2. Học liệu" value={f.materials} onChange={(v) => set({ materials: v })} placeholder="SGK, phiếu học tập, bài trình chiếu, trò chơi ôn bài…" />
        </div>
      </section>

      <section className="mt-6">
        <SectionRule title="III. Tiến trình dạy học" aside={<span className={cn(total > f.durationMinutes && 'font-medium text-warning')}>{total}/{f.durationMinutes} phút</span>} />
        <ol className="space-y-4">
          {f.activities.map((a, i) => (
            <li key={i} className="rounded-sm border border-ivory-300 bg-white">
              <div className="flex flex-wrap items-center gap-2 border-b border-ivory-200 p-2.5">
                <Select value={a.phase} onChange={(e) => setAct(i, { phase: e.target.value as LessonPhase })} className={cn('h-8 w-auto border-0 font-medium', PHASES[a.phase].color)} aria-label="Loại hoạt động">
                  {Object.entries(PHASES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
                <Input value={a.title} onChange={(e) => setAct(i, { title: e.target.value })} className="h-8 min-w-0 flex-1 font-semibold" aria-label="Tên hoạt động" maxLength={200} />
                <label className="inline-flex items-center gap-1 text-[12.5px] text-muted">
                  <Input type="number" min={0} max={600} value={a.durationMinutes} onChange={(e) => setAct(i, { durationMinutes: Math.max(0, Number(e.target.value) || 0) })} className="h-8 w-16" aria-label="Số phút" />
                  phút
                </label>
                <div className="flex print:hidden">
                  <IconBtn label="Lên" disabled={i === 0} onClick={() => moveAct(i, -1)}>
                    <ArrowUp className="size-4" />
                  </IconBtn>
                  <IconBtn label="Xuống" disabled={i === f.activities.length - 1} onClick={() => moveAct(i, 1)}>
                    <ArrowDown className="size-4" />
                  </IconBtn>
                  <IconBtn label="Xóa hoạt động" onClick={() => confirm(`Xóa “${a.title}”?`) && set({ activities: f.activities.filter((_, k) => k !== i) })}>
                    <Trash2 className="size-4" />
                  </IconBtn>
                </div>
              </div>
              <div className="grid gap-3 p-3 md:grid-cols-2">
                <Area label="a) Mục tiêu" value={a.objective ?? ''} onChange={(v) => setAct(i, { objective: v })} rows={3} />
                <Area label="b) Nội dung" value={a.content ?? ''} onChange={(v) => setAct(i, { content: v })} rows={3} />
                <Area label="c) Sản phẩm" value={a.product ?? ''} onChange={(v) => setAct(i, { product: v })} rows={3} />
                <Area label="Đánh giá" value={a.assessment ?? ''} onChange={(v) => setAct(i, { assessment: v })} rows={3} />
                <Area label="d) Tổ chức thực hiện" value={a.organization ?? ''} onChange={(v) => setAct(i, { organization: v })} rows={6} className="md:col-span-2" />
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2 print:hidden">
          {(Object.keys(PHASES) as LessonPhase[]).map((ph) => (
            <Button
              key={ph}
              size="sm"
              variant="secondary"
              onClick={() =>
                set({
                  activities: [
                    ...f.activities,
                    { phase: ph, title: `Hoạt động ${f.activities.length + 1}: ${PHASES[ph].label}`, objective: '', content: '', organization: '', product: '', assessment: '', durationMinutes: 5 },
                  ],
                })
              }
            >
              <Plus aria-hidden className="size-3.5" /> {PHASES[ph].label}
            </Button>
          ))}
        </div>
      </section>

      <Dialog
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Phiên bản giáo án"
        description="Lưu lại một phiên bản trước khi sửa nhiều, để có thể quay lại bất cứ lúc nào."
        footer={
          <Button
            loading={version.isPending}
            onClick={async () => {
              if (pending.current && state !== 'saved') await doSave(pending.current);
              await version.mutateAsync();
              toast.success(`Đã lưu phiên bản ${plan.version}`);
            }}
          >
            Lưu phiên bản hiện tại
          </Button>
        }
      >
        {plan.versions.length === 0 ? (
          <p className="text-[13px] text-muted">Chưa có phiên bản nào được lưu.</p>
        ) : (
          <ul className="divide-y divide-ivory-200">
            {plan.versions.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <b>Bản {v.version}</b> <span className="text-[12.5px] text-muted">· {dateTime(v.createdAt)}</span>
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={restore.isPending && restore.variables === v.id}
                  onClick={async () => {
                    if (!confirm(`Khôi phục bản ${v.version}? Nội dung hiện tại được lưu thành một phiên bản trước khi khôi phục.`)) return;
                    const r = await restore.mutateAsync(v.id);
                    setF(toForm(r));
                    pending.current = null;
                    setState('saved');
                    setHistoryOpen(false);
                    toast.success(`Đã khôi phục bản ${v.version}`);
                  }}
                >
                  Khôi phục
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </div>
  );
}

function Area({ label, value, onChange, placeholder, rows = 4, className }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; className?: string }) {
  return (
    <Field label={label} className={className}>
      {(p) => <Textarea {...p} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="leading-6" />}
    </Field>
  );
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-8 place-items-center rounded-sm text-muted hover:bg-ivory-100 hover:text-ink disabled:opacity-30">
      {children}
    </button>
  );
}
