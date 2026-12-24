'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { BookCheck, ClipboardPen, Copy, Dices, FileQuestion, Laptop, MoreHorizontal, NotebookTabs, ScanLine, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ASSESSMENT_KIND_LABELS, ASSESSMENT_KINDS, type AssessmentKind, type AssignmentMode } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { Menu, MenuItem } from '@/components/ui/menu';
import { SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { relativeTime } from '@/lib/format';
import type { AssignmentListItem, AssignmentStatus } from '@/types/assessment';
import { useAssignments, useCreateAssignment, useDeleteAssignment, useDuplicateAssignment } from './api';
import { errMsg, KindBadge } from './shared-ui';

export const ASG_STATUS: Record<AssignmentStatus, { label: string; tone: 'neutral' | 'positive' | 'critical' }> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  PUBLISHED: { label: 'Đang mở', tone: 'positive' },
  CLOSED: { label: 'Đã đóng', tone: 'critical' },
};

export const MODE_INFO: Record<AssignmentMode, { name: string; short: string; desc: string; icon: typeof ClipboardPen; bg: string; soft: string; text: string }> = {
  PAPER: {
    name: 'Kiểm tra trên giấy',
    short: 'Trên giấy',
    desc: 'Học sinh làm bài trên giấy. Thầy chấm rồi nhập điểm (dán được cả cột điểm từ Excel), bấm “Trả bài” — học sinh đăng nhập bằng mã học sinh để xem điểm.',
    icon: ClipboardPen,
    bg: 'bg-coral-600',
    soft: 'bg-coral-100',
    text: 'text-coral-600',
  },
  ONLINE: {
    name: 'Bài làm trực tuyến',
    short: 'Trực tuyến',
    desc: 'Trắc nghiệm, Đúng/Sai 4 ý, điền khuyết, trả lời ngắn, tự luận. Hẹn giờ, tự lưu bài, máy tự chấm phần trắc nghiệm; thầy chấm tự luận.',
    icon: Laptop,
    bg: 'bg-sky-600',
    soft: 'bg-sky-100',
    text: 'text-sky-600',
  },
};

export function CreateAssignmentDialog({ mode, onClose }: { mode: AssignmentMode | null; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateAssignment();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<AssessmentKind>('TX');
  const [scale, setScale] = useState('10');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mode) return;
    if (!title.trim()) return toast.error('Nhập tên bài');
    try {
      const a = await create.mutateAsync({ title: title.trim(), mode, assessmentKind: kind, totalPoints: Number(scale) || 10 });
      toast.success(mode === 'PAPER' ? 'Đã tạo bài kiểm tra. Giao cho lớp để bắt đầu nhập điểm.' : 'Đã tạo bài. Hãy soạn câu hỏi.');
      setTitle('');
      onClose();
      router.push(`/teacher/assignments/${a.id}?tab=${mode === 'PAPER' ? 'assign' : 'questions'}`);
    } catch (err) {
      toast.error(errMsg(err, 'Không tạo được'));
    }
  };

  const info = mode ? MODE_INFO[mode] : null;
  return (
    <Dialog
      open={!!mode}
      onClose={onClose}
      title={info ? `Tạo ${info.name.toLowerCase()}` : ''}
      description={info?.desc}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" form="create-asg" loading={create.isPending}>
            Tạo bài
          </Button>
        </>
      }
    >
      <form id="create-asg" onSubmit={submit} className="space-y-4">
        <Field label="Tên bài" required hint="Ví dụ: Kiểm tra 15 phút – Bài 5: Mạng máy tính">
          {(p) => <Input {...p} autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Loại đánh giá" hint="Theo Thông tư 22: dùng để tính ĐTB trong sổ điểm.">
            {(p) => (
              <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as AssessmentKind)}>
                {ASSESSMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {ASSESSMENT_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Thang điểm">
            {(p) => (
              <Select {...p} value={scale} onChange={(e) => setScale(e.target.value)}>
                <option value="10">Thang 10</option>
                <option value="20">Thang 20</option>
                <option value="100">Thang 100</option>
              </Select>
            )}
          </Field>
        </div>
      </form>
    </Dialog>
  );
}

type Filter = 'ALL' | AssignmentMode;

export function AssignmentsListPage() {
  const router = useRouter();
  const q = useAssignments();
  const dup = useDuplicateAssignment();
  const del = useDeleteAssignment();
  const [creating, setCreating] = useState<AssignmentMode | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [deleting, setDeleting] = useState<AssignmentListItem | null>(null);
  const items = (q.data ?? []).filter((a) => filter === 'ALL' || a.mode === filter);

  return (
    <div>
      <section className="chalkboard relative overflow-hidden rounded-sm px-5 py-7 text-ivory-50 sm:px-8">
        <div aria-hidden className="absolute -right-6 -top-8 hidden size-44 rounded-full bg-coral-600/20 sm:block" />
        <div aria-hidden className="absolute bottom-0 right-24 hidden h-2 w-24 rounded-full bg-ivory-50/40 sm:block" />
        <div className="relative max-w-2xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Đánh giá thường xuyên · định kỳ</p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-9 sm:text-[32px]">Bài tập và kiểm tra</h1>
          <p className="mt-2 text-[14.5px] leading-6 text-ivory-50/80">
            Bài trên giấy: nhập điểm và trả bài để học sinh tự tra điểm bằng tài khoản. Bài trực tuyến: học sinh làm trên máy, hệ thống tự chấm và lưu bài. Mọi điểm gom về
            sổ điểm từng lớp.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCreating('PAPER')}
              className="inline-flex items-center gap-2 rounded-sm bg-sun-500 px-4 py-2 text-[14px] font-semibold text-navy-900 shadow-sm hover:brightness-105"
            >
              <ClipboardPen aria-hidden className="size-4" /> Kiểm tra trên giấy
            </button>
            <button
              type="button"
              onClick={() => setCreating('ONLINE')}
              className="inline-flex items-center gap-2 rounded-sm border border-ivory-50/30 px-4 py-2 text-[14px] font-medium hover:bg-ivory-50/10"
            >
              <Laptop aria-hidden className="size-4" /> Bài làm trực tuyến
            </button>
            <Link href="/teacher/oral-check" className="inline-flex items-center gap-2 rounded-sm bg-coral-600 px-4 py-2 text-[14px] font-semibold text-white shadow-sm hover:brightness-110">
              <Dices aria-hidden className="size-4" /> Kiểm tra bài cũ
            </Link>
            <Link href="/teacher/assignments/gradebook" className="inline-flex items-center gap-2 rounded-sm border border-ivory-50/30 px-4 py-2 text-[14px] font-medium hover:bg-ivory-50/10">
              <NotebookTabs aria-hidden className="size-4" /> Sổ điểm lớp
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="how" className="mt-8">
        <SectionRule id="how" title="Quy trình trả bài kiểm tra giấy" />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { n: 1, t: 'Tạo bài & giao lớp', d: 'Chọn lớp làm bài, loại đánh giá (TX/GK/CK).', c: 'bg-sky-100 text-sky-600' },
            { n: 2, t: 'Nhập điểm', d: 'Gõ hoặc dán cả cột điểm từ Excel; đánh dấu vắng, ghi nhận xét.', c: 'bg-amber-100 text-amber-600' },
            { n: 3, t: 'Trả bài', d: 'Bấm “Trả bài” để công bố. Có thể thu hồi để sửa.', c: 'bg-coral-100 text-coral-600' },
            { n: 4, t: 'Học sinh tra điểm', d: 'Đăng nhập bằng mã học sinh + mật khẩu → mục “Điểm của em”.', c: 'bg-leaf-100 text-leaf-600' },
          ].map((s) => (
            <li key={s.n} className="flex gap-3 rounded-sm border border-ivory-300 bg-white p-4">
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-full font-serif text-[17px] font-bold', s.c)}>{s.n}</span>
              <span className="min-w-0">
                <span className="block font-medium text-ink">{s.t}</span>
                <span className="block text-[12.5px] leading-5 text-muted">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="mine" className="mt-10">
        <SectionRule
          id="mine"
          title="Bài của thầy"
          aside={
            <span className="inline-flex gap-1">
              {(['ALL', 'PAPER', 'ONLINE'] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-medium', filter === f ? 'bg-navy-900 text-ivory-50' : 'text-muted hover:bg-ivory-100')}
                >
                  {f === 'ALL' ? 'Tất cả' : MODE_INFO[f].short}
                </button>
              ))}
            </span>
          }
        />
        {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.isPending && <ListSkeleton rows={4} />}
        {q.isSuccess && items.length === 0 && (
          <EmptyState
            icon={<FileQuestion aria-hidden />}
            title={q.data.length ? 'Không có bài nào ở bộ lọc này' : 'Chưa có bài tập hay bài kiểm tra nào'}
            description="Bấm “Kiểm tra trên giấy” để nhập điểm bài đã chấm, hoặc “Bài làm trực tuyến” để soạn đề cho học sinh làm trên máy."
          />
        )}
        {items.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {items.map((a) => {
              const m = MODE_INFO[a.mode];
              const st = ASG_STATUS[a.status];
              return (
                <li key={a.id} className="flex min-w-0 items-stretch rounded-sm border border-ivory-300 bg-white transition-shadow hover:shadow-paper">
                  <span className={cn('w-1.5 shrink-0 rounded-l-sm', m.bg)} aria-hidden />
                  <Link href={`/teacher/assignments/${a.id}`} className="flex min-w-0 flex-1 gap-3 p-4">
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', m.soft, m.text)}>
                      <m.icon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">{a.title}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                        {m.short}
                        {a.mode === 'ONLINE' ? ` · ${a.questionCount} câu${a.timeLimitMinutes ? ` · ${a.timeLimitMinutes} phút` : ''}` : ''} · thang {a.totalPoints} · cập nhật {relativeTime(a.updatedAt)}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <KindBadge kind={a.assessmentKind} />
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {a.returned && (
                          <Badge tone="positive">
                            <BookCheck aria-hidden className="size-3" /> Đã trả bài
                          </Badge>
                        )}
                        {a.classes.slice(0, 4).map((k) => (
                          <Badge key={k.id} tone="navy">
                            {k.name}
                          </Badge>
                        ))}
                        {a.classes.length > 4 && <Badge>+{a.classes.length - 4}</Badge>}
                        {a.submitted > 0 && (
                          <span className="inline-flex items-center gap-1 text-[12px] text-muted">
                            <Users aria-hidden className="size-3.5" /> {a.submitted} học sinh có điểm/bài
                          </span>
                        )}
                      </span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 flex-col items-end justify-between p-2">
                    <Menu label={`Thao tác với ${a.title}`} trigger={<MoreHorizontal aria-hidden className="size-4" />}>
                      {(close) => (
                        <>
                          <MenuItem
                            onSelect={async () => {
                              close();
                              try {
                                const copy = await dup.mutateAsync(a.id);
                                toast.success('Đã nhân bản (chưa giao lớp)');
                                router.push(`/teacher/assignments/${copy.id}`);
                              } catch (e) {
                                toast.error(errMsg(e, 'Không nhân bản được'));
                              }
                            }}
                          >
                            <Copy aria-hidden /> Nhân bản
                          </MenuItem>
                          <MenuItem
                            tone="critical"
                            onSelect={() => {
                              close();
                              setDeleting(a);
                            }}
                          >
                            <Trash2 aria-hidden /> Xóa
                          </MenuItem>
                        </>
                      )}
                    </Menu>
                    {a.mode === 'PAPER' && (
                      <Link
                        href={`/teacher/assignments/${a.id}/scan`}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xs border border-ivory-300 bg-white px-2.5 text-[13px] font-medium text-navy-700 hover:border-navy-300 hover:bg-ivory-100"
                      >
                        <ScanLine aria-hidden className="size-4" /> Chấm bài
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <CreateAssignmentDialog mode={creating} onClose={() => setCreating(null)} />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa bài?"
        tone="danger"
        confirmLabel="Xóa"
        loading={del.isPending}
        description={`"${deleting?.title}" sẽ bị gỡ khỏi các lớp và không còn trong sổ điểm. Học sinh không còn thấy điểm của bài này.`}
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
