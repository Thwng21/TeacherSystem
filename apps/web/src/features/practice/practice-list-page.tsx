'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink, Layers, MoreHorizontal, Plus, Puzzle, Sparkles, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { PRACTICE_LEVEL_LABELS, PRACTICE_SAMPLES, type PracticeSample } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { errMsg } from '@/features/assignments/shared-ui';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import type { PracticeListItem } from '@/types/assessment';
import { useCreatePractice, useDeletePractice, useDuplicatePractice, usePractices } from './api';
import { KitLibrary } from './kit-library';

export const LEVEL_COLOR: Record<number, string> = {
  1: 'bg-leaf-100 text-leaf-600',
  2: 'bg-sky-100 text-sky-600',
  3: 'bg-amber-100 text-amber-600',
  4: 'bg-coral-100 text-coral-600',
  5: 'bg-grape-100 text-grape-600',
};

export function LevelBadge({ level }: { level: number }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', LEVEL_COLOR[level] ?? LEVEL_COLOR[1])}>Mức {level} · {PRACTICE_LEVEL_LABELS[level]}</span>;
}

export function PracticeListPage() {
  const router = useRouter();
  const q = usePractices();
  const create = useCreatePractice();
  const dup = useDuplicatePractice();
  const del = useDeletePractice();
  const [newOpen, setNewOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [deleting, setDeleting] = useState<PracticeListItem | null>(null);
  const [usingSample, setUsingSample] = useState<string | null>(null);

  const fromSample = async (s: PracticeSample) => {
    setUsingSample(s.title);
    try {
      const p = await create.mutateAsync({ title: s.title, platform: 'Scratch', level: s.level, objectives: s.objectives, steps: s.steps, rubric: s.rubric });
      toast.success('Đã tạo từ bài mẫu — thầy có thể chỉnh rồi giao cho lớp');
      router.push(`/teacher/scratch/${p.id}?tab=content`);
    } catch (e) {
      toast.error(errMsg(e, 'Không tạo được'));
    } finally {
      setUsingSample(null);
    }
  };

  const createBlank = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.error('Nhập tên bài');
    try {
      const p = await create.mutateAsync({
        title: title.trim(),
        platform: 'Scratch',
        level: 1,
        steps: [{ title: 'Bước 1', instruction: '' }],
        rubric: [{ criterion: 'Hoàn thành đúng yêu cầu', points: 10 }],
      });
      setNewOpen(false);
      setTitle('');
      router.push(`/teacher/scratch/${p.id}?tab=content`);
    } catch (err) {
      toast.error(errMsg(err, 'Không tạo được'));
    }
  };

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-6 -top-8 hidden size-44 rounded-full bg-coral-600/20 sm:block" />
        <div className="relative max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Word · Excel · PowerPoint · Scratch · Python</p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 sm:text-[32px]">Phòng thực hành</h1>
          <p className="mt-2 text-[14.5px] leading-6 text-ivory-50/80">
            Mỗi bài trong SGK đã có sẵn phiếu thực hành: nhiệm vụ từ dễ đến khó, từng bước làm, việc thầy cần chuẩn bị và rubric 10 điểm. Đến tiết, thầy chỉ cần bấm “Giao ngay” — học
            sinh nhận thông báo, làm theo từng bước, nộp file hoặc link; thầy chấm theo rubric và trả bài.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => setNewOpen(true)} className="inline-flex items-center gap-2 rounded-sm bg-sun-500 px-4 py-2 text-[14px] font-semibold text-navy-900 shadow-sm hover:brightness-105">
              <Plus aria-hidden className="size-4" /> Tạo bài thực hành
            </button>
            <a href="https://scratch.mit.edu/projects/editor/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-sm border border-ivory-50/30 px-4 py-2 text-[14px] font-medium hover:bg-ivory-50/10">
              <ExternalLink aria-hidden className="size-4" /> Mở Scratch
            </a>
          </div>
        </div>
      </section>

      <KitLibrary />

      <section className="mt-10">
        <SectionRule title="Bài thực hành của thầy" aside={q.data ? `${q.data.length} bài` : undefined} />
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isPending && <ListSkeleton rows={4} />}
        {q.isSuccess && q.data.length === 0 && <EmptyState icon={<Puzzle aria-hidden />} title="Chưa có bài thực hành" description="Dùng một bài mẫu ở trên hoặc tự tạo bài mới." />}
        {q.isSuccess && q.data.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {q.data.map((p) => (
              <li key={p.id} className="flex min-w-0 items-stretch rounded-sm border border-ivory-300 bg-white transition-shadow hover:shadow-paper">
                <span className="w-1.5 shrink-0 rounded-l-sm bg-coral-600" aria-hidden />
                <Link href={`/teacher/scratch/${p.id}`} className="flex min-w-0 flex-1 gap-3 p-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-coral-100 text-coral-600">
                    <Puzzle aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{p.title}</span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                      {p.platform} · {p.steps.length} bước · rubric {p.rubricTotal} điểm · cập nhật {relativeTime(p.updatedAt)}
                    </span>
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">
                      <LevelBadge level={p.level} />
                      {p.classes.slice(0, 4).map((c) => (
                        <Badge key={c.id} tone="navy">
                          {c.name}
                        </Badge>
                      ))}
                      {p.classes.length > 4 && <Badge>+{p.classes.length - 4}</Badge>}
                      {p.toGrade > 0 && <Badge tone="warning">{p.toGrade} bài chờ chấm</Badge>}
                      {p.submitted > 0 && (
                        <span className="inline-flex items-center gap-1 text-[12px] text-muted">
                          <Users aria-hidden className="size-3.5" /> {p.submitted} bài nộp
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
                <div className="shrink-0 p-2">
                  <Menu label={`Thao tác với ${p.title}`} trigger={<MoreHorizontal aria-hidden className="size-4" />}>
                    {(close) => (
                      <>
                        <MenuItem
                          onSelect={async () => {
                            close();
                            try {
                              const c = await dup.mutateAsync(p.id);
                              toast.success('Đã nhân bản');
                              router.push(`/teacher/scratch/${c.id}?tab=content`);
                            } catch (e) {
                              toast.error(errMsg(e, 'Không nhân bản được'));
                            }
                          }}
                        >
                          <Layers aria-hidden /> Nhân bản
                        </MenuItem>
                        <MenuItem
                          tone="critical"
                          onSelect={() => {
                            close();
                            setDeleting(p);
                          }}
                        >
                          <Trash2 aria-hidden /> Xóa
                        </MenuItem>
                      </>
                    )}
                  </Menu>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <SectionRule title="Bài Scratch mở rộng" aside={<span className="inline-flex items-center gap-1"><Sparkles aria-hidden className="size-3.5 text-amber-600" /> {PRACTICE_SAMPLES.length} bài</span>} />
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PRACTICE_SAMPLES.map((s) => (
            <li key={s.title} className="flex flex-col rounded-sm border border-ivory-300 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <LevelBadge level={s.level} />
                <Badge tone="navy">Lớp {s.gradeLevel}</Badge>
              </div>
              <p className="mt-2 font-serif text-[17px] font-semibold text-navy-900">{s.title}</p>
              <p className="mt-1 flex-1 text-[12.5px] leading-5 text-muted">{s.objectives}</p>
              <p className="mt-2 text-[12px] text-subtle">
                {s.steps.length} bước · {s.rubric.length} tiêu chí chấm
              </p>
              <Button size="sm" variant="secondary" className="mt-3 self-start" loading={usingSample === s.title} onClick={() => fromSample(s)}>
                <Copy aria-hidden className="size-3.5" /> Dùng bài mẫu
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <Dialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Tạo bài thực hành"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setNewOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="new-practice" loading={create.isPending}>
              Tạo và soạn bước
            </Button>
          </>
        }
      >
        <form id="new-practice" onSubmit={createBlank}>
          <Field label="Tên bài" required hint="Ví dụ: Vẽ hình tam giác đều bằng bút vẽ">
            {(p) => <Input {...p} autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />}
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa bài thực hành?"
        tone="danger"
        confirmLabel="Xóa"
        loading={del.isPending}
        description={`"${deleting?.title}" sẽ bị gỡ khỏi các lớp và sổ điểm.`}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await del.mutateAsync(deleting.id);
            toast.success('Đã xóa');
            setDeleting(null);
          } catch (e) {
            toast.error(errMsg(e, 'Không xóa được'));
          }
        }}
      />
    </div>
  );
}
