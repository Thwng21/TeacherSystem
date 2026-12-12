'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { BookOpenCheck, Cpu, FolderOpen, Library, Search, Send, Sparkles } from 'lucide-react';
import { ALGO_SIMS, foldVi, LIB_LESSONS, LIB_LEVELS, LIB_TOPICS, type LibLesson, type LibLevel, type LibTopic } from '@teacheros/shared';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { SectionRule } from '@/components/ui/page';
import { cn } from '@/lib/cn';
import { useLibResources, type LibResource } from './api';
import { gradeTint, lessonLabel, TopicChip } from './lesson-content';
import { ResourceForm, ResourceRow } from './resource-ui';

const TABS = [
  { id: 'chuong-trinh', label: 'Theo chương trình', icon: Library },
  { id: 'thuat-toan', label: 'Theo thuật toán', icon: Cpu },
  { id: 'tai-lieu', label: 'Tài liệu của tôi', icon: FolderOpen },
  { id: 'da-giao', label: 'Đã giao cho lớp', icon: Send },
] as const;
type Tab = (typeof TABS)[number]['id'];

function Pill({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('rounded-full border px-3 py-1 text-[13px] font-medium transition-colors', on ? 'border-navy-900 bg-navy-900 text-ivory-50' : 'border-ivory-300 bg-white hover:border-navy-300', className)}>
      {children}
    </button>
  );
}

function LessonCard({ l, shared }: { l: LibLesson; shared?: LibResource }) {
  return (
    <Link href={`/teacher/library/${l.slug}`} className="group flex h-full min-w-0 flex-col rounded-sm border border-ivory-300 bg-white p-3.5 transition-all hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-paper">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg text-white', gradeTint(l.grade))}>
          <span className="text-[10px] leading-3">Bài</span>
          <span className="-mt-1 text-[14px] font-bold leading-4">{l.no || '•'}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words font-semibold leading-5 text-navy-900 group-hover:underline">{l.title}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <TopicChip topic={l.topic} />
            {l.track && <span className="rounded-xs bg-ivory-100 px-1.5 text-[11px] leading-5 text-muted">KHMT</span>}
          </div>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] text-muted">{l.summary}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2.5 text-[12px]">
        {l.sims.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-coral-100 px-2 py-0.5 font-semibold text-coral-600">
            <Cpu aria-hidden className="size-3.5" /> {l.sims.length} mô phỏng
          </span>
        )}
        {l.sample && <span className="rounded-full bg-grape-100 px-2 py-0.5 font-semibold text-grape-600">Code mẫu</span>}
        <span className="rounded-full bg-leaf-100 px-2 py-0.5 font-medium text-leaf-600">{l.tasks.length} nhiệm vụ</span>
        {shared && shared.classes.length > 0 && (
          <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full bg-navy-100 px-2 py-0.5 font-medium text-navy-800" title={shared.classes.map((c) => c.name).join(', ')}>
            <Send aria-hidden className="size-3" /> Đã giao {shared.classes.length} lớp
          </span>
        )}
      </div>
    </Link>
  );
}

export function LibraryPage() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const res = useLibResources();
  const tab = (TABS.find((t) => t.id === sp.get('tab'))?.id ?? 'chuong-trinh') as Tab;
  const level = (sp.get('khoi') as LibLevel | null) ?? null;
  const grade = sp.get('lop') ? Number(sp.get('lop')) : null;
  const term = sp.get('hk') ? Number(sp.get('hk')) : null;
  const topic = (sp.get('cd') as LibTopic | null) ?? null;
  const onlySim = sp.get('mophong') === '1';
  const q = sp.get('q') ?? '';

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const sharedByLesson = useMemo(() => new Map((res.data ?? []).filter((r) => r.type === 'LESSON' && r.lessonKey).map((r) => [r.lessonKey!, r])), [res.data]);
  const myFiles = (res.data ?? []).filter((r) => r.type !== 'LESSON');
  const sharedLessons = (res.data ?? []).filter((r) => r.type === 'LESSON' && r.classes.length > 0);

  const list = useMemo(() => {
    const words = foldVi(q).split(/\s+/).filter(Boolean);
    return LIB_LESSONS.filter(
      (l) =>
        (!level || l.level === level) &&
        (!grade || l.grade === grade) &&
        (!term || l.term === term) &&
        (!topic || l.topic === topic) &&
        (!onlySim || l.sims.length > 0) &&
        words.every((w) => foldVi(`${l.title} ${l.summary} ${l.tasks.join(' ')} bai ${l.no} lop ${l.grade} ${l.sims.map((s) => ALGO_SIMS.find((x) => x.id === s)?.title ?? '').join(' ')}`).includes(w)),
    );
  }, [level, grade, term, topic, onlySim, q]);

  const groups = useMemo(() => {
    const m = new Map<string, { grade: number; term: number; items: LibLesson[] }>();
    for (const l of list) {
      const k = `${l.grade}-${l.term}`;
      if (!m.has(k)) m.set(k, { grade: l.grade, term: l.term, items: [] });
      m.get(k)!.items.push(l);
    }
    return [...m.values()];
  }, [list]);

  const gradesShown = level ? LIB_LEVELS.find((x) => x.id === level)!.grades : LIB_LEVELS.flatMap((x) => x.grades);

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-10 -top-12 size-44 rounded-full bg-sun-500/20" />
        <div aria-hidden className="absolute -bottom-16 right-24 size-36 rounded-full bg-coral-600/25" />
        <p className="relative text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Học liệu Tin học lớp 3 → 12</p>
        <h1 className="relative mt-2 font-serif text-[28px] font-semibold leading-9">Kho học liệu</h1>
        <p className="relative mt-1.5 max-w-2xl text-[14.5px] text-ivory-50/80">
          {LIB_LESSONS.length} bài theo chương trình GDPT 2018 (bộ Kết nối tri thức), xếp theo khối – lớp – học kỳ – chủ đề. Mỗi bài có nhiệm vụ giao học sinh; bài thuật toán, lập trình có mô phỏng chạy từng bước với code Python mẫu.
        </p>
        <div className="relative mt-4 flex flex-wrap gap-2 text-[12.5px]">
          <span className="rounded-full bg-white/10 px-3 py-1">
            <b className="text-sun-500">{LIB_LESSONS.filter((l) => l.sims.length).length}</b> bài có mô phỏng
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            <b className="text-sun-500">{ALGO_SIMS.length}</b> thuật toán / chương trình mẫu
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">
            <b className="text-sun-500">{myFiles.length}</b> tài liệu của thầy cô
          </span>
        </div>
      </section>

      <nav className="mt-5 flex gap-1 overflow-x-auto border-b border-ivory-300" aria-label="Phần của kho học liệu">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => set({ tab: t.id === 'chuong-trinh' ? null : t.id })} aria-current={tab === t.id ? 'page' : undefined} className={cn('-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px] font-medium', tab === t.id ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}>
            <t.icon aria-hidden className="size-4" /> {t.label}
            {t.id === 'da-giao' && sharedLessons.length + myFiles.filter((r) => r.classes.length).length > 0 && <span className="rounded-full bg-leaf-100 px-1.5 text-[11.5px] text-leaf-600">{sharedLessons.length + myFiles.filter((r) => r.classes.length).length}</span>}
          </button>
        ))}
      </nav>

      {tab === 'chuong-trinh' && (
        <div className="mt-5">
          <div className="space-y-3 rounded-sm border border-ivory-300 bg-white p-4">
            <label className="relative block">
              <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <input
                type="search"
                defaultValue={q}
                onChange={(e) => set({ q: e.target.value })}
                placeholder="Tìm bài: “nổi bọt”, “tìm kiếm nhị phân”, “vòng lặp”, “HTML”…"
                className="h-10 w-full rounded-xs border border-ivory-300 bg-ivory-50 pl-9 pr-3 text-sm focus:border-navy-700 focus:outline-none"
                aria-label="Tìm bài học"
              />
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 shrink-0 text-[12.5px] font-semibold text-muted">Khối</span>
              <Pill on={!level} onClick={() => set({ khoi: null, lop: null })}>
                Tất cả
              </Pill>
              {LIB_LEVELS.map((lv) => (
                <Pill key={lv.id} on={level === lv.id} onClick={() => set({ khoi: lv.id, lop: grade && lv.grades.includes(grade) ? String(grade) : null })}>
                  {lv.name}
                </Pill>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 shrink-0 text-[12.5px] font-semibold text-muted">Lớp</span>
              <Pill on={!grade} onClick={() => set({ lop: null })}>
                Tất cả
              </Pill>
              {gradesShown.map((g) => (
                <Pill key={g} on={grade === g} onClick={() => set({ lop: String(g) })} className="min-w-10 tabular-nums">
                  {g}
                </Pill>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 shrink-0 text-[12.5px] font-semibold text-muted">Học kỳ</span>
              <Pill on={!term} onClick={() => set({ hk: null })}>
                Cả năm
              </Pill>
              <Pill on={term === 1} onClick={() => set({ hk: '1' })}>
                Học kỳ I
              </Pill>
              <Pill on={term === 2} onClick={() => set({ hk: '2' })}>
                Học kỳ II
              </Pill>
              <label className="ml-auto inline-flex items-center gap-2 rounded-full border border-coral-600/30 bg-coral-100 px-3 py-1 text-[13px] font-medium text-coral-600">
                <input type="checkbox" className="size-4 accent-coral-600" checked={onlySim} onChange={(e) => set({ mophong: e.target.checked ? '1' : null })} /> Chỉ bài có mô phỏng
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 shrink-0 text-[12.5px] font-semibold text-muted">Chủ đề</span>
              <Pill on={!topic} onClick={() => set({ cd: null })}>
                Tất cả
              </Pill>
              {(Object.keys(LIB_TOPICS) as LibTopic[]).map((t) => (
                <Pill key={t} on={topic === t} onClick={() => set({ cd: t })}>
                  <span title={LIB_TOPICS[t]}>{t}</span>
                </Pill>
              ))}
              {topic && <span className="min-w-0 text-[12.5px] text-muted">{LIB_TOPICS[topic]}</span>}
            </div>
          </div>
          <p className="mt-3 text-[12.5px] text-subtle">
            Số bài và cách chia học kỳ theo sách Kết nối tri thức; bộ Cánh Diều / Chân trời sáng tạo có thể đánh số khác — thầy cô đối chiếu với kế hoạch dạy học của trường.
          </p>

          {groups.length === 0 ? (
            <EmptyState className="mt-6" icon={<Search aria-hidden />} title="Không có bài phù hợp" description="Thử bỏ bớt bộ lọc hoặc tìm bằng từ khoá khác." />
          ) : (
            groups.map((g) => (
              <section key={`${g.grade}-${g.term}`} className="mt-7">
                <div className="mb-3 flex items-center gap-3">
                  <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl font-serif text-[20px] font-bold text-white shadow-sm', gradeTint(g.grade))}>{g.grade}</span>
                  <div className="min-w-0">
                    <h2 className="font-serif text-[19px] font-semibold text-navy-900">
                      Tin học {g.grade} · Học kỳ {g.term === 1 ? 'I' : 'II'}
                    </h2>
                    <p className="text-[12.5px] text-muted">
                      {LIB_LEVELS.find((x) => x.grades.includes(g.grade))?.name} · {g.items.length} bài · {g.items.filter((l) => l.sims.length).length} bài có mô phỏng
                    </p>
                  </div>
                  <span aria-hidden className="h-px flex-1 bg-ivory-300" />
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {g.items.map((l) => (
                    <li key={l.slug} className="min-w-0">
                      <LessonCard l={l} shared={sharedByLesson.get(l.slug)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}

      {tab === 'thuat-toan' && (
        <div className="mt-5">
          <p className="mb-4 max-w-3xl text-[14px] text-muted">Tra nhanh: mỗi thuật toán được dạy ở bài nào, lớp nào, khối nào. Bấm “Mở mô phỏng” để chạy thử từng bước với dữ liệu của thầy cô.</p>
          <ul className="grid gap-4 lg:grid-cols-2">
            {ALGO_SIMS.map((s) => {
              const where = LIB_LESSONS.filter((l) => l.sims.includes(s.id));
              return (
                <li key={s.id} className="flex min-w-0 flex-col rounded-sm border border-ivory-300 bg-white p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-coral-100 text-coral-600">
                      <Cpu aria-hidden className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-serif text-[17px] font-semibold text-navy-900">{s.title}</h2>
                      {s.complexity && <p className="text-[12px] font-medium text-amber-600">{s.complexity}</p>}
                    </div>
                  </div>
                  <p className="mt-2 text-[13.5px] text-muted">{s.idea}</p>
                  <p className="mb-1.5 mt-3 text-[12px] font-semibold uppercase tracking-wider text-subtle">Dạy ở</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {where.map((l) => (
                      <li key={l.slug}>
                        <Link href={`/teacher/library/${l.slug}`} title={l.title} className="inline-flex items-center gap-1.5 rounded-full border border-ivory-300 py-0.5 pl-0.5 pr-2.5 text-[12.5px] hover:border-navy-300">
                          <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-bold text-white', gradeTint(l.grade))}>{l.grade}</span>
                          {l.no ? `Bài ${l.no}` : l.title} · {LIB_LEVELS.find((x) => x.id === l.level)?.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-3">
                    <Link href={`/teacher/library/mo-phong/${s.id}`} className="inline-flex items-center gap-1.5 rounded-xs bg-navy-900 px-3 py-1.5 text-[13px] font-medium text-ivory-50 hover:bg-navy-800">
                      <Sparkles aria-hidden className="size-4" /> Mở mô phỏng
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === 'tai-lieu' && (
        <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
          <section className="min-w-0">
            <SectionRule title="Tài liệu của tôi" aside={`${myFiles.length} tài liệu`} />
            {res.isError && <ErrorState error={res.error} onRetry={() => res.refetch()} />}
            {res.isPending && <ListSkeleton rows={3} />}
            {res.isSuccess && myFiles.length === 0 && <EmptyState icon={<FolderOpen aria-hidden />} title="Chưa có tài liệu" description="Tải lên phiếu học tập, bài giảng PowerPoint, video, file Scratch… rồi giao cho lớp." />}
            {myFiles.length > 0 && (
              <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
                {myFiles.map((r) => (
                  <ResourceRow key={r.id} r={r} />
                ))}
              </ul>
            )}
          </section>
          <section className="min-w-0">
            <SectionRule title="Thêm tài liệu" />
            <ResourceForm />
            <p className="mt-2 text-[12px] text-subtle">Mẹo: muốn gắn tài liệu vào một bài cụ thể (để học sinh thấy ngay trong bài), hãy mở bài đó ở thẻ “Theo chương trình” rồi thêm ở mục “Tài liệu kèm theo”.</p>
          </section>
        </div>
      )}

      {tab === 'da-giao' && (
        <div className="mt-5 space-y-8">
          {res.isPending && <ListSkeleton rows={3} />}
          {res.isError && <ErrorState error={res.error} onRetry={() => res.refetch()} />}
          {res.isSuccess && (
            <>
              <section>
                <SectionRule title="Bài học đã giao" aside={`${sharedLessons.length} bài`} />
                {sharedLessons.length === 0 ? (
                  <EmptyState icon={<BookOpenCheck aria-hidden />} title="Chưa giao bài nào" description="Mở một bài trong “Theo chương trình” và bấm “Giao cho lớp” — học sinh sẽ xem được nhiệm vụ và mô phỏng." />
                ) : (
                  <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
                    {sharedLessons.map((r) => {
                      const l = LIB_LESSONS.find((x) => x.slug === r.lessonKey);
                      return (
                        <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg font-bold text-white', gradeTint(l?.grade ?? 3))}>{l?.grade}</span>
                          <div className="min-w-0 flex-1 basis-56">
                            <Link href={`/teacher/library/${r.lessonKey}`} className="block truncate font-medium text-navy-900 hover:underline">
                              {l ? `${lessonLabel(l)}: ${l.title}` : r.title}
                            </Link>
                            <p className="mt-1 flex flex-wrap gap-1">
                              {r.classes.map((c) => (
                                <span key={c.id} className="rounded-full bg-leaf-100 px-2 text-[11.5px] font-medium leading-5 text-leaf-600">
                                  {c.name}
                                </span>
                              ))}
                            </p>
                          </div>
                          <Link href={`/teacher/library/${r.lessonKey}`} className="text-[13px] font-medium text-sky-600 hover:underline">
                            Xem / giao thêm
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              <section>
                <SectionRule title="Tài liệu riêng đã giao" aside={`${myFiles.filter((r) => r.classes.length).length} tài liệu`} />
                {myFiles.filter((r) => r.classes.length).length === 0 ? (
                  <p className="text-sm text-muted">Chưa giao tài liệu riêng nào.</p>
                ) : (
                  <ul className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
                    {myFiles
                      .filter((r) => r.classes.length)
                      .map((r) => (
                        <ResourceRow key={r.id} r={r} />
                      ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
