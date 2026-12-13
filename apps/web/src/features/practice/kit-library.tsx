'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { BookOpenCheck, CalendarClock, CheckCircle2, ClipboardList, Clock, Eye, Lightbulb, ListChecks, PencilLine, Search, Send, Sparkles, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { getPracticeKit, PRACTICE_KITS, practiceKitsOfGrade, type LibraryKit } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { useClasses } from '@/features/classes/api';
import { cn } from '@/lib/cn';
import { useAssignKit, useKitState, useOpenKit, type KitUsage, type UpcomingPeriod } from './api';
import { LevelBadge } from './practice-list-page';

// ───────── Hạn nộp nhanh ─────────
type DueOption = 'end' | 'day' | '3d' | '7d' | 'none';
const DUE_LABEL: Record<DueOption, string> = { end: 'Hết tiết', day: 'Cuối ngày', '3d': 'Sau 3 ngày', '7d': 'Sau 1 tuần', none: 'Không đặt hạn' };

const ymdLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Tính hạn nộp (ISO) từ lựa chọn nhanh; mốc là ngày của tiết (hoặc hôm nay). Hạn đã qua → lùi về cuối ngày hôm nay. */
function dueIso(opt: DueOption, date: string | null, endTime?: string): string | undefined {
  if (opt === 'none') return undefined;
  const base = date ?? ymdLocal(new Date());
  const at = (d: string, t: string) => new Date(`${d}T${t}:00`);
  let due: Date;
  if (opt === 'end' && endTime) due = at(base, endTime);
  else if (opt === '3d' || opt === '7d') {
    const d = at(base, '23:59');
    d.setDate(d.getDate() + (opt === '3d' ? 3 : 7));
    due = d;
  } else due = at(base, '23:59');
  if (due.getTime() <= Date.now() + 60_000) due = at(ymdLocal(new Date()), '23:59');
  return due.toISOString();
}

function DueSelect({ value, onChange, withEnd, id }: { value: DueOption; onChange: (v: DueOption) => void; withEnd: boolean; id?: string }) {
  return (
    <Select id={id} aria-label="Hạn nộp" value={value} onChange={(e) => onChange(e.target.value as DueOption)} className="h-9 w-auto! min-w-0 max-w-full text-[13px]">
      {(Object.keys(DUE_LABEL) as DueOption[])
        .filter((k) => withEnd || k !== 'end')
        .map((k) => (
          <option key={k} value={k}>
            Hạn: {DUE_LABEL[k]}
          </option>
        ))}
    </Select>
  );
}

const SOURCE_LABEL = { lesson: 'theo bài trong phân phối chương trình', note: 'theo ghi chú của tiết', next: 'bài kế tiếp của lớp' } as const;

function dayLabel(date: string) {
  const today = ymdLocal(new Date());
  const t = new Date();
  t.setDate(t.getDate() + 1);
  if (date === today) return 'Hôm nay';
  if (date === ymdLocal(t)) return 'Ngày mai';
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' });
}

// ───────── Gợi ý theo tiết sắp dạy ─────────
function PeriodRow({ p, onPreview }: { p: UpcomingPeriod; onPreview: (key: string, ctx: PreviewContext) => void }) {
  const kits = practiceKitsOfGrade(p.class.gradeLevel);
  const [key, setKey] = useState(p.kitKey ?? kits[0]?.key ?? '');
  const today = p.date === ymdLocal(new Date());
  const [due, setDue] = useState<DueOption>(today ? 'end' : 'day');
  const assign = useAssignKit();
  const kit = getPracticeKit(key);
  const changed = key !== p.kitKey;

  const go = async () => {
    if (!kit) return;
    try {
      await assign.mutateAsync({ key, classIds: [p.class.id], dueAt: dueIso(due, p.date, p.endTime), allowLate: true });
      toast.success(`Đã giao "${kit.title}" cho lớp ${p.class.name}. Học sinh nhận thông báo ngay.`);
    } catch (e) {
      toast.error(errMsg(e, 'Không giao được'));
    }
  };

  return (
    <li className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 items-start gap-3 lg:w-[220px] lg:shrink-0">
        <span className="grid w-14 shrink-0 place-items-center rounded-sm bg-navy-900 py-1.5 text-ivory-50">
          <span className="text-[10px] uppercase tracking-wide text-sun-500">Tiết {p.period}</span>
          <span className="tabular text-[13px] font-semibold">{p.startTime}</span>
        </span>
        <div className="min-w-0">
          <p className="truncate font-serif text-[17px] font-semibold text-navy-900">Lớp {p.class.name}</p>
          <p className="truncate text-[12.5px] text-muted">{p.lessonTitle ?? p.note ?? `Khối ${p.class.gradeLevel}${p.room ? ` · phòng ${p.room}` : ''}`}</p>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        {kits.length === 0 ? (
          <p className="text-[13px] text-muted">Chưa có phiếu cho khối {p.class.gradeLevel}.</p>
        ) : (
          <>
            <Select aria-label={`Phiếu thực hành cho lớp ${p.class.name}`} value={key} onChange={(e) => setKey(e.target.value)} className="h-9 w-full text-[13.5px]">
              {kits.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.lessonNo ? `Bài ${k.lessonNo}. ` : ''}
                  {k.title}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-[12px] text-subtle">
              {kit && `${kit.platform} · ${kit.minutes} phút · ${kit.tasks.length} nhiệm vụ`}
              {!changed && p.source && ` · gợi ý ${SOURCE_LABEL[p.source]}`}
            </p>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
        {!changed && p.assigned ? (
          <Badge tone="positive">
            <CheckCircle2 aria-hidden className="size-3.5" /> Đã giao lớp này
          </Badge>
        ) : (
          <>
            <DueSelect value={due} onChange={setDue} withEnd />
            <Button size="sm" onClick={go} loading={assign.isPending} disabled={!kit}>
              <Send aria-hidden className="size-3.5" /> Giao ngay
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" disabled={!kit} onClick={() => onPreview(key, { classId: p.class.id, date: p.date, endTime: p.endTime })}>
          <Eye aria-hidden className="size-3.5" /> Xem phiếu
        </Button>
      </div>
    </li>
  );
}

function UpcomingPeriods({ upcoming, onPreview }: { upcoming: UpcomingPeriod[]; onPreview: (key: string, ctx: PreviewContext) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? upcoming : upcoming.slice(0, 8);
  const groups = useMemo(() => {
    const m = new Map<string, UpcomingPeriod[]>();
    for (const p of shown) m.set(p.date, [...(m.get(p.date) ?? []), p]);
    return [...m.entries()];
  }, [shown]);

  if (!upcoming.length)
    return (
      <EmptyState
        icon={<CalendarClock aria-hidden />}
        title="7 ngày tới chưa có tiết nào trong thời khóa biểu"
        description="Thêm tiết dạy ở mục Thời khóa biểu (gắn bài trong phân phối chương trình càng tốt) — tiết sẽ hiện ở đây kèm phiếu gợi ý để giao bằng một nút bấm."
      />
    );

  return (
    <div className="space-y-4">
      {groups.map(([date, items]) => (
        <div key={date}>
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-coral-600">{dayLabel(date)}</p>
          <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
            {items.map((p) => (
              <PeriodRow key={`${p.entryId}:${p.kitKey}:${p.assigned}`} p={p} onPreview={onPreview} />
            ))}
          </ul>
        </div>
      ))}
      {upcoming.length > 8 && (
        <Button variant="ghost" size="sm" onClick={() => setAll((v) => !v)}>
          {all ? 'Thu gọn' : `Xem thêm ${upcoming.length - 8} tiết`}
        </Button>
      )}
    </div>
  );
}

// ───────── Xem trước + giao ─────────
interface PreviewContext {
  classId?: string;
  date?: string;
  endTime?: string;
}

export function KitContent({ kit }: { kit: LibraryKit }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <LevelBadge level={kit.level} />
        <Badge tone="navy">Lớp {kit.grade}</Badge>
        <Badge>{kit.platform}</Badge>
        <span className="inline-flex items-center gap-1 text-[12.5px] text-muted">
          <Clock aria-hidden className="size-3.5" /> {kit.minutes} phút
        </span>
        {!kit.detailed && <Badge tone="warning">Phiếu dựng tự động — nên xem lại</Badge>}
      </div>
      <p className="text-[14px] leading-6 text-ink">
        <span className="font-semibold text-navy-900">Mục tiêu: </span>
        {kit.objectives}
      </p>
      <div className="rounded-sm border border-amber-200 bg-amber-50 p-3 text-[13.5px] leading-6">
        <p className="flex items-center gap-1.5 font-semibold text-amber-800">
          <Wrench aria-hidden className="size-4" /> Thầy/cô chuẩn bị trước giờ học
        </p>
        <p className="mt-0.5 text-ink">{kit.prepare}</p>
        <p className="mt-1 text-[12px] text-muted">Phần này chỉ thầy/cô thấy, học sinh không thấy.</p>
      </div>
      <ol className="space-y-3">
        {kit.tasks.map((t, i) => (
          <li key={i} className="rounded-sm border border-ivory-300 bg-white p-3">
            <p className="font-medium text-navy-900">
              Nhiệm vụ {i + 1}: {t.title}
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13.5px] leading-5 text-ink marker:text-subtle">
              {t.steps.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ol>
            {t.tip && (
              <p className="mt-2 flex gap-1.5 rounded-xs bg-sky-50 px-2.5 py-1.5 text-[13px] text-sky-800">
                <Lightbulb aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {t.tip}
              </p>
            )}
          </li>
        ))}
      </ol>
      <div className="rounded-sm border border-ivory-300 bg-ivory-50 p-3 text-[13.5px] leading-6">
        <p className="flex items-center gap-1.5 font-semibold text-navy-900">
          <Send aria-hidden className="size-4" /> Học sinh nộp bài
        </p>
        <p className="mt-0.5">{kit.submit}</p>
      </div>
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-navy-900">
          <ListChecks aria-hidden className="size-4" /> Rubric chấm (thang 10)
        </p>
        <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white text-[13.5px]">
          {kit.rubric.map((r, i) => (
            <li key={i} className="flex items-start justify-between gap-3 px-3 py-2">
              <span className="min-w-0">{r.criterion}</span>
              <span className="shrink-0 font-semibold tabular">{r.points} đ</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function KitDialog({ kitKey, ctx, usage, onClose }: { kitKey: string | null; ctx: PreviewContext; usage: KitUsage[]; onClose: () => void }) {
  const router = useRouter();
  const kit = getPracticeKit(kitKey);
  const classes = useClasses();
  const assign = useAssignKit();
  const open = useOpenKit();
  const used = usage.find((u) => u.kitKey === kitKey);
  const assignedIds = new Set(used?.classes.map((c) => c.id) ?? []);
  const current = (classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent).sort((a, b) => a.gradeLevel - b.gradeLevel || a.name.localeCompare(b.name, 'vi'));
  const [picked, setPicked] = useState<string[] | null>(null);
  const [due, setDue] = useState<DueOption>(ctx.endTime && ctx.date === ymdLocal(new Date()) ? 'end' : 'day');
  const defaults = ctx.classId ? [ctx.classId] : current.filter((c) => c.gradeLevel === kit?.grade && !assignedIds.has(c.id)).map((c) => c.id);
  const sel = (picked ?? defaults).filter((id) => !assignedIds.has(id));

  if (!kit) return null;
  const toggle = (id: string) => setPicked((p) => {
    const base = p ?? defaults;
    return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
  });

  const doAssign = async () => {
    if (!sel.length) return toast.error('Chọn ít nhất một lớp');
    try {
      await assign.mutateAsync({ key: kit.key, classIds: sel, dueAt: dueIso(due, ctx.date ?? null, ctx.endTime), allowLate: true });
      toast.success(`Đã giao cho ${sel.length} lớp. Học sinh nhận thông báo ngay.`);
      onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không giao được'));
    }
  };
  const doEdit = async () => {
    try {
      const p = await open.mutateAsync(kit.key);
      router.push(`/teacher/scratch/${p.id}?tab=content`);
    } catch (e) {
      toast.error(errMsg(e, 'Không mở được'));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={`${kit.lessonNo ? `Bài ${kit.lessonNo}. ` : ''}${kit.title}`}
      description={`Tin học ${kit.grade} · ${kit.lessonTitle}`}
      footer={
        <>
          <Button variant="secondary" onClick={doEdit} loading={open.isPending}>
            <PencilLine aria-hidden className="size-4" /> {used ? 'Mở bài đã tạo' : 'Sửa trước khi giao'}
          </Button>
          <Button onClick={doAssign} loading={assign.isPending} disabled={!sel.length}>
            <Send aria-hidden className="size-4" /> Giao cho {sel.length || ''} lớp
          </Button>
        </>
      }
    >
      <KitContent kit={kit} />
      <div className="mt-6 rounded-sm border-2 border-navy-900/10 bg-white p-4">
        <p className="font-semibold text-navy-900">Giao cho lớp</p>
        {classes.isPending ? (
          <p className="mt-2 text-[13px] text-muted">Đang tải lớp…</p>
        ) : current.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">Chưa có lớp nào trong năm học hiện tại.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {current.map((c) => {
              const done = assignedIds.has(c.id);
              const on = sel.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={done}
                  aria-pressed={on}
                  onClick={() => toggle(c.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[13px] transition-colors',
                    done ? 'cursor-default border-leaf-600/30 bg-leaf-100 text-leaf-600' : on ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300',
                    c.gradeLevel !== kit.grade && !done && !on && 'text-subtle',
                  )}
                >
                  {c.name}
                  {done && ' ✓'}
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <DueSelect value={due} onChange={setDue} withEnd={!!ctx.endTime} />
          <span className="text-[12px] text-subtle">Nhận bài nộp trễ · lớp có dấu ✓ đã được giao phiếu này.</span>
        </div>
      </div>
    </Dialog>
  );
}

// ───────── Thư viện theo lớp / bài ─────────
function KitBrowser({ usage, onPreview, grades }: { usage: KitUsage[]; onPreview: (key: string, ctx: PreviewContext) => void; grades: number[] }) {
  const [grade, setGrade] = useState<number | null>(null);
  const [term, setTerm] = useState<0 | 1 | 2>(0);
  const [q, setQ] = useState('');
  const g = grade ?? grades[0] ?? 6;
  const tabs = grades.length ? grades : [6, 7, 8, 9];
  const others = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((x) => !tabs.includes(x));
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  const list = PRACTICE_KITS.filter((k) => k.grade === g && (!term || k.term === term) && (!q.trim() || norm(`${k.lessonNo} ${k.title} ${k.lessonTitle} ${k.platform}`).includes(norm(q.trim()))));
  const usageOf = (key: string) => usage.find((u) => u.kitKey === key);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Khối lớp" className="flex flex-wrap gap-1.5">
          {tabs.map((x) => (
            <button
              key={x}
              role="tab"
              aria-selected={g === x}
              type="button"
              onClick={() => setGrade(x)}
              className={cn('rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors', g === x ? 'bg-navy-900 text-ivory-50' : 'bg-white text-navy-800 ring-1 ring-ivory-300 hover:ring-navy-300')}
            >
              Tin {x}
            </button>
          ))}
        </div>
        <Select aria-label="Khối lớp khác" value={others.includes(g) ? String(g) : ''} onChange={(e) => e.target.value && setGrade(Number(e.target.value))} className="h-9 w-auto! max-w-full text-[13px]">
          <option value="">Khối khác…</option>
          {others.map((x) => (
            <option key={x} value={x}>
              Tin {x}
            </option>
          ))}
        </Select>
        <Select aria-label="Học kỳ" value={term} onChange={(e) => setTerm(Number(e.target.value) as 0 | 1 | 2)} className="h-9 w-auto! max-w-full text-[13px]">
          <option value={0}>Cả năm</option>
          <option value={1}>Học kỳ I</option>
          <option value={2}>Học kỳ II</option>
        </Select>
        <div className="relative min-w-[180px] flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm phiếu" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bài, công cụ (Excel, Scratch…)" className="h-9 pl-8 text-[13.5px]" />
        </div>
      </div>
      {list.length === 0 ? (
        <EmptyState className="mt-4" icon={<ClipboardList aria-hidden />} title="Không có phiếu phù hợp" description="Thử bỏ bộ lọc hoặc chọn khối khác." />
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((k) => {
            const u = usageOf(k.key);
            return (
              <li key={k.key}>
                <button type="button" onClick={() => onPreview(k.key, {})} className="flex h-full w-full flex-col rounded-sm border border-ivory-300 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-paper">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-xs bg-navy-900 px-1.5 py-0.5 text-[11px] font-bold text-sun-500">{k.lessonNo ? `Bài ${k.lessonNo}` : 'Chuyên đề'}</span>
                    <span className="text-[12px] text-muted">
                      HK{k.term} · {k.platform} · {k.minutes}′
                    </span>
                    {k.detailed ? (
                      <span className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-leaf-600">
                        <Sparkles aria-hidden className="size-3" /> soạn chi tiết
                      </span>
                    ) : (
                      <span className="text-[11.5px] text-amber-700">dựng tự động</span>
                    )}
                  </span>
                  <span className="mt-1.5 font-serif text-[16.5px] font-semibold leading-snug text-navy-900">{k.title}</span>
                  <span className="mt-1 line-clamp-2 text-[12.5px] leading-5 text-muted">{k.lessonTitle}</span>
                  <span className="mt-auto flex flex-wrap items-center gap-1.5 pt-3 text-[12px] text-subtle">
                    {k.tasks.length} nhiệm vụ · {k.tasks.reduce((t, x) => t + x.steps.length, 0)} bước
                    {u?.classes.map((c) => (
                      <Badge key={c.id} tone="positive">
                        {c.name} ✓
                      </Badge>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function KitLibrary() {
  const st = useKitState();
  const classes = useClasses();
  const [preview, setPreview] = useState<{ key: string; ctx: PreviewContext } | null>(null);
  const grades = [...new Set((classes.data?.items ?? []).filter((c) => c.academicYear.isCurrent).map((c) => c.gradeLevel))].sort((a, b) => a - b);
  const onPreview = (key: string, ctx: PreviewContext) => setPreview({ key, ctx });

  return (
    <>
      <section className="mt-8">
        <SectionRule title="Tiết dạy 7 ngày tới — bấm là giao" aside={st.data ? `${st.data.upcoming.length} tiết` : undefined} />
        {st.isError && <ErrorState error={st.error} onRetry={() => st.refetch()} />}
        {st.isPending && <ListSkeleton rows={3} />}
        {st.isSuccess && <UpcomingPeriods upcoming={st.data.upcoming} onPreview={onPreview} />}
      </section>

      <section className="mt-10">
        <SectionRule
          title="Phiếu thực hành theo từng bài (SGK Kết nối tri thức)"
          aside={
            <span className="inline-flex items-center gap-1">
              <BookOpenCheck aria-hidden className="size-3.5 text-leaf-600" /> {PRACTICE_KITS.filter((k) => k.detailed).length} phiếu soạn chi tiết
            </span>
          }
        />
        <KitBrowser usage={st.data?.usage ?? []} onPreview={onPreview} grades={grades} />
      </section>

      {preview && <KitDialog key={preview.key} kitKey={preview.key} ctx={preview.ctx} usage={st.data?.usage ?? []} onClose={() => setPreview(null)} />}
    </>
  );
}
