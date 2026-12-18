'use client';

import { useEffect, useState } from 'react';
import { Eye, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ASSESSMENT_KIND_LABELS, GAME_TEMPLATE_INFO, QUESTION_TYPE_INFO, type AssessmentKind, type AssessmentQuestionType, type GameTemplate } from '@teacheros/shared';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { PageHeader, Pagination, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';
import {
  useAdminAssignment,
  useAdminAssignments,
  useAdminClasses,
  useAdminDelete,
  useAdminLessonPlans,
  useTeacherOptions,
  type AdminAssignment,
  type AssignmentKind,
  type ContentQuery,
} from './content-api';

type Tab = 'assignments' | 'classes' | 'lesson-plans';
const TABS: [Tab, string][] = [
  ['assignments', 'Đề, bài & trò chơi'],
  ['classes', 'Lớp học'],
  ['lesson-plans', 'Giáo án'],
];

const KIND_LABEL: Record<AssignmentKind, string> = { exam: 'Đề / kiểm tra', game: 'Trò chơi', scratch: 'Thực hành' };
const KIND_TONE: Record<AssignmentKind, Tone> = { exam: 'navy', game: 'warning', scratch: 'positive' };
const STATUS: Record<string, [string, Tone]> = {
  DRAFT: ['Nháp', 'neutral'],
  PUBLISHED: ['Đã giao', 'positive'],
  CLOSED: ['Đã đóng', 'neutral'],
  ARCHIVED: ['Lưu trữ', 'neutral'],
  READY: ['Hoàn thành', 'positive'],
};
const TYPE_LABEL: Record<string, string> = { QUIZ: 'Trắc nghiệm', EXERCISE: 'Bài tập', PAPER: 'Đề giấy', PROJECT: 'Dự án', SCRATCH: 'Thực hành' };

type Pending = { path: Tab; id: string; label: string; extra?: string };

export function AdminContentPage() {
  const [tab, setTab] = useState<Tab>('assignments');
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [kind, setKind] = useState<AssignmentKind | ''>('');
  const [viewing, setViewing] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    const t = setTimeout(() => (setSearch(term.trim()), setPage(1)), 300);
    return () => clearTimeout(t);
  }, [term]);

  const query: ContentQuery = { page, search: search || undefined, teacherId: teacherId || undefined };
  const teachers = useTeacherOptions();
  const asg = useAdminAssignments({ ...query, kind: kind || undefined }, tab === 'assignments');
  const cls = useAdminClasses(query, tab === 'classes');
  const plans = useAdminLessonPlans(query, tab === 'lesson-plans');
  const del = useAdminDelete();

  const switchTab = (t: Tab) => (setTab(t), setPage(1));

  const confirmDelete = async () => {
    if (!pending) return;
    try {
      await del.mutateAsync({ path: pending.path, id: pending.id });
      toast.success(`Đã xoá “${pending.label}”`);
      setPending(null);
      if (viewing === pending.id) setViewing(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Không xoá được');
    }
  };

  const active = tab === 'assignments' ? asg : tab === 'classes' ? cls : plans;

  return (
    <div>
      <PageHeader
        eyebrow="Quản trị hệ thống"
        title="Nội dung"
        description="Mọi đề, trò chơi, bài thực hành, lớp học và giáo án của tất cả giáo viên: xem nhanh và xoá khi cần."
      />

      <div role="tablist" aria-label="Loại nội dung" className="mt-6 flex flex-wrap gap-1 border-b border-ivory-200">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => switchTab(t)}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              tab === t ? 'border-navy-800 text-navy-900' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm theo tên" placeholder={tab === 'classes' ? 'Tên lớp' : 'Tên đề / giáo án'} value={term} onChange={(e) => setTerm(e.target.value)} className="pl-8" />
        </div>
        <Select aria-label="Giáo viên" value={teacherId} onChange={(e) => (setTeacherId(e.target.value), setPage(1))} className="w-full! sm:w-60!">
          <option value="">Mọi giáo viên</option>
          {teachers.data?.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        {tab === 'assignments' && (
          <Select aria-label="Loại" value={kind} onChange={(e) => (setKind(e.target.value as AssignmentKind | ''), setPage(1))} className="w-full! sm:w-48!">
            <option value="">Mọi loại</option>
            <option value="exam">Đề & bài kiểm tra</option>
            <option value="game">Trò chơi</option>
            <option value="scratch">Bài thực hành</option>
          </Select>
        )}
      </div>

      <div className="mt-6">
        {active.isPending && <ListSkeleton rows={8} />}
        {active.isError && <ErrorState error={active.error} onRetry={() => active.refetch()} />}

        {tab === 'assignments' && asg.isSuccess && (
          asg.data.items.length === 0 ? (
            <EmptyState title="Không có đề / bài nào" description={search || teacherId || kind ? 'Thử bỏ bớt bộ lọc.' : undefined} />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Tên</Th>
                    <Th>Giáo viên</Th>
                    <Th align="right">Số câu</Th>
                    <Th>Giao cho</Th>
                    <Th>Cập nhật</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {asg.data.items.map((a) => (
                    <tr key={a.id}>
                      <Td>
                        <button onClick={() => setViewing(a.id)} className="text-left font-medium text-ink hover:text-navy-700 hover:underline">
                          {a.title}
                        </button>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone={KIND_TONE[a.kind]}>{kindLabel(a)}</Badge>
                          <StatusBadge status={a.status} />
                          {a.assessmentKind && <Badge>{ASSESSMENT_KIND_LABELS[a.assessmentKind as AssessmentKind] ?? a.assessmentKind}</Badge>}
                        </div>
                      </Td>
                      <Td className="text-[13px]">{a.teacher.name}</Td>
                      <Td align="right" className="tabular text-[13px]">
                        {a.kind === 'game' ? '—' : a.questions}
                      </Td>
                      <Td className="max-w-[12rem] text-[13px] text-muted">
                        {a.classes.length ? a.classes.join(', ') : <span className="text-subtle">Chưa giao</span>}
                        {a.submissions > 0 && <div className="text-[12px] text-subtle">{a.submissions} bài làm</div>}
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] text-muted" >
                        <span title={dateTime(a.updatedAt)}>{relativeTime(a.updatedAt)}</span>
                      </Td>
                      <Td align="right">
                        <RowActions
                          onView={() => setViewing(a.id)}
                          onDelete={() => setPending({ path: 'assignments', id: a.id, label: a.title, extra: a.submissions ? `${a.submissions} bài làm của học sinh sẽ không còn hiển thị.` : undefined })}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={asg.data.meta.page} totalPages={asg.data.meta.totalPages} total={asg.data.meta.total} onChange={setPage} />
            </>
          )
        )}

        {tab === 'classes' && cls.isSuccess && (
          cls.data.items.length === 0 ? (
            <EmptyState title="Không có lớp nào" />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Lớp</Th>
                    <Th>Giáo viên</Th>
                    <Th>Năm học</Th>
                    <Th align="right">Học sinh</Th>
                    <Th align="right">Đề / bài</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {cls.data.items.map((c) => (
                    <tr key={c.id}>
                      <Td>
                        <div className="font-medium text-ink">{c.name}</div>
                        <div className="text-[12px] text-subtle">
                          Khối {c.gradeLevel} · mã <span className="font-mono">{c.code}</span>
                        </div>
                      </Td>
                      <Td className="text-[13px]">{c.teachers.map((t) => t.name).join(', ') || <span className="text-subtle">Chưa có</span>}</Td>
                      <Td className="text-[13px] text-muted">
                        {c.year}
                        {c.term ? ` · ${c.term}` : ''}
                        {c.isCurrentYear && <Badge tone="positive" className="ml-1.5">Hiện tại</Badge>}
                      </Td>
                      <Td align="right" className="tabular text-[13px]">
                        {c.students}
                      </Td>
                      <Td align="right" className="tabular text-[13px]">
                        {c.assignments}
                      </Td>
                      <Td align="right">
                        <RowActions
                          onDelete={() => setPending({ path: 'classes', id: c.id, label: c.name, extra: c.students ? `Lớp có ${c.students} học sinh. Tài khoản học sinh vẫn giữ nguyên, chỉ lớp bị xoá.` : undefined })}
                        />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={cls.data.meta.page} totalPages={cls.data.meta.totalPages} total={cls.data.meta.total} onChange={setPage} />
            </>
          )
        )}

        {tab === 'lesson-plans' && plans.isSuccess && (
          plans.data.items.length === 0 ? (
            <EmptyState title="Không có giáo án nào" />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Giáo án</Th>
                    <Th>Giáo viên</Th>
                    <Th align="right">Hoạt động</Th>
                    <Th>Cập nhật</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {plans.data.items.map((p) => (
                    <tr key={p.id}>
                      <Td>
                        <div className="font-medium text-ink">{p.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[12px] text-subtle">
                          {p.subject} · Khối {p.gradeLevel} · bản {p.version}
                          <StatusBadge status={p.status} />
                        </div>
                      </Td>
                      <Td className="text-[13px]">{p.teacher.name}</Td>
                      <Td align="right" className="tabular text-[13px]">
                        {p.activities}
                      </Td>
                      <Td className="whitespace-nowrap text-[13px] text-muted">
                        <span title={dateTime(p.updatedAt)}>{relativeTime(p.updatedAt)}</span>
                      </Td>
                      <Td align="right">
                        <RowActions onDelete={() => setPending({ path: 'lesson-plans', id: p.id, label: p.title })} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={plans.data.meta.page} totalPages={plans.data.meta.totalPages} total={plans.data.meta.total} onChange={setPage} />
            </>
          )
        )}
      </div>

      <AssignmentDialog
        id={viewing}
        onClose={() => setViewing(null)}
        onDelete={(a) => setPending({ path: 'assignments', id: a.id, label: a.title, extra: a.submissions ? `${a.submissions} bài làm của học sinh sẽ không còn hiển thị.` : undefined })}
      />

      <ConfirmDialog
        open={!!pending}
        onClose={() => !del.isPending && setPending(null)}
        onConfirm={confirmDelete}
        loading={del.isPending}
        tone="danger"
        confirmLabel="Xoá"
        title="Xoá nội dung này?"
        description={
          pending && (
            <>
              <p>
                Xoá <b className="text-ink">“{pending.label}”</b>. Giáo viên sẽ không còn thấy mục này nữa.
              </p>
              {pending.extra && <p className="mt-2">{pending.extra}</p>}
              <p className="mt-2 text-[12.5px] text-subtle">Hành động được ghi vào nhật ký hoạt động.</p>
            </>
          )
        }
      />
    </div>
  );
}

function kindLabel(a: Pick<AdminAssignment, 'kind' | 'gameTemplate' | 'type'>) {
  if (a.kind === 'game') return GAME_TEMPLATE_INFO[a.gameTemplate as GameTemplate]?.name ?? 'Trò chơi';
  if (a.kind === 'scratch') return KIND_LABEL.scratch;
  return TYPE_LABEL[a.type] ?? KIND_LABEL.exam;
}

function StatusBadge({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? [status, 'neutral' as Tone];
  return <Badge tone={tone}>{label}</Badge>;
}

function RowActions({ onView, onDelete }: { onView?: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      {onView && (
        <Button variant="ghost" size="sm" onClick={onView} aria-label="Xem" className="px-2">
          <Eye aria-hidden className="size-4" />
        </Button>
      )}
      <Button variant="ghost" size="sm" onClick={onDelete} aria-label="Xoá" className="px-2 hover:!text-critical">
        <Trash2 aria-hidden className="size-4" />
      </Button>
    </div>
  );
}

function AssignmentDialog({ id, onClose, onDelete }: { id: string | null; onClose: () => void; onDelete: (a: { id: string; title: string; submissions: number }) => void }) {
  const q = useAdminAssignment(id);
  const d = q.data;
  return (
    <Dialog
      open={!!id}
      onClose={onClose}
      size="lg"
      title={d?.title ?? 'Đang tải…'}
      description={d ? `${d.teacher.name} · tạo ${dateTime(d.createdAt)} · cập nhật ${relativeTime(d.updatedAt)}` : undefined}
      footer={
        d && (
          <>
            <Button variant="secondary" onClick={onClose}>
              Đóng
            </Button>
            <Button variant="danger" onClick={() => onDelete(d)}>
              <Trash2 aria-hidden className="size-4" /> Xoá đề này
            </Button>
          </>
        )
      }
    >
      {q.isPending && <ListSkeleton rows={5} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {d && (
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status={d.status} />
            {d.gameTemplate ? <Badge tone="warning">{GAME_TEMPLATE_INFO[d.gameTemplate as GameTemplate]?.name ?? 'Trò chơi'}</Badge> : <Badge tone="navy">{TYPE_LABEL[d.type] ?? d.type}</Badge>}
            {d.assessmentKind && <Badge>{ASSESSMENT_KIND_LABELS[d.assessmentKind as AssessmentKind] ?? d.assessmentKind}</Badge>}
            {!d.gameTemplate && <Badge>{d.totalPoints} điểm</Badge>}
            {d.timeLimitMinutes && <Badge>{d.timeLimitMinutes} phút</Badge>}
            <Badge>{d.submissions} bài làm</Badge>
          </div>
          {d.description && <p className="whitespace-pre-line text-[13.5px] text-muted">{d.description}</p>}
          <div className="text-[13px] text-muted">
            <b className="text-ink">Giao cho:</b> {d.classes.length ? d.classes.map((c) => c.name + (c.dueAt ? ` (hạn ${dateTime(c.dueAt)})` : '')).join(', ') : 'chưa giao lớp nào'}
          </div>
          {!d.gameTemplate && (
            <div>
              <div className="eyebrow mb-2">
                {d.questionCount} câu hỏi{d.questionCount > d.questions.length ? ` — hiển thị ${d.questions.length} câu đầu` : ''}
              </div>
              {d.questions.length === 0 ? (
                <p className="text-[13px] text-subtle">Đề chưa có câu hỏi.</p>
              ) : (
                <ol className="grid gap-1.5">
                  {d.questions.map((qq, i) => (
                    <li key={i} className="rounded-xs border border-ivory-200 px-3 py-2 text-[13px]">
                      {qq.section && (i === 0 || d.questions[i - 1]?.section !== qq.section) && <div className="mb-1 text-[12px] font-semibold text-navy-800">{qq.section}</div>}
                      <span className="font-medium text-ink">Câu {i + 1}.</span> {qq.prompt || <i className="text-subtle">(không có chữ — câu có ảnh hoặc điền chỗ trống)</i>}
                      <span className="ml-1.5 text-[11.5px] text-subtle">
                        {QUESTION_TYPE_INFO[qq.type as AssessmentQuestionType]?.short ?? qq.type}
                        {qq.points != null ? ` · ${qq.points} đ` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
