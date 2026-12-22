'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookOpenText, CopyPlus, ExternalLink, Eye, FileQuestion, Gamepad2, PencilLine, Search, Share2, Trash2, Users, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { GAME_TEMPLATE_INFO, gradeGame } from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { PageHeader, Pagination } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { QuestionPrompt } from '@/features/assignments/question-image';
import { AnswerReview, QuestionContext, QuestionHead, QuestionIntro } from '@/features/assignments/question-view';
import { errMsg } from '@/features/assignments/shared-ui';
import { GameRunner } from '@/features/games/game-runner';
import { PHASES } from '@/features/lesson-plans/api';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import { itemHref, useCopyShared, useShared, useSharedPreview, useUnshare, type SharedFilter, type SharedItem, type SharedKind, type SharedPreview } from './api';
import { KIND_LABEL, ShareDialog } from './share-dialog';

const KIND: Record<SharedKind, { icon: LucideIcon; tone: string }> = {
  EXAM: { icon: FileQuestion, tone: 'bg-coral-100 text-coral-600' },
  GAME: { icon: Gamepad2, tone: 'bg-grape-100 text-grape-600' },
  LESSON_PLAN: { icon: BookOpenText, tone: 'bg-leaf-100 text-leaf-600' },
};

export function SharedItemsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const [f, setF] = useState<SharedFilter>({ scope: 'others', sort: 'new', page: 1 });
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<string | null>(params.get('open'));
  const [edit, setEdit] = useState<SharedItem | null>(null);
  const [stop, setStop] = useState<SharedItem | null>(null);
  const q = useShared(f);
  const copy = useCopyShared();
  const unshare = useUnshare();
  const wanted = params.get('open');
  useEffect(() => {
    if (wanted) setPreview(wanted);
  }, [wanted]);
  useEffect(() => {
    const t = setTimeout(() => setF((p) => (p.search === (text.trim() || undefined) ? p : { ...p, search: text.trim() || undefined, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [text]);
  const set = (patch: Partial<SharedFilter>) => setF((p) => ({ ...p, page: 1, ...patch }));
  const filtered = !!(f.kind || f.gradeLevel || f.search);

  const take = async (id: string) => {
    try {
      const r = await copy.mutateAsync(id);
      toast.success('Đã chép về. Thầy cô sửa thoải mái, bản gốc không đổi.');
      router.push(itemHref(r.kind, r.id));
    } catch (e) {
      toast.error(errMsg(e, 'Không chép được'));
    }
  };
  const closePreview = () => {
    setPreview(null);
    if (wanted) router.replace('/teacher/shared', { scroll: false });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Liên lạc"
        title="Chia sẻ đồng nghiệp"
        description="Đề, trò chơi và giáo án giáo viên trong trường chia sẻ cho nhau. Xem trước rồi chép về để dùng và sửa theo ý mình."
      />
      <div role="tablist" aria-label="Nguồn" className="mt-5 flex gap-1 border-b border-ivory-300">
        {(
          [
            ['others', 'Đồng nghiệp chia sẻ'],
            ['mine', 'Của tôi'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={f.scope === k}
            onClick={() => set({ scope: k })}
            className={cn('-mb-px border-b-2 px-4 py-2.5 text-[14px] font-medium', f.scope === k ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-64">
          <Search aria-hidden className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input aria-label="Tìm nội dung chia sẻ" placeholder="Tìm theo tên, môn, giới thiệu" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Loại" className="!w-auto" value={f.kind ?? ''} onChange={(e) => set({ kind: (e.target.value || undefined) as SharedKind | undefined })}>
          <option value="">Mọi loại</option>
          {(Object.keys(KIND) as SharedKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </Select>
        <Select aria-label="Khối lớp" className="!w-auto" value={f.gradeLevel ?? ''} onChange={(e) => set({ gradeLevel: Number(e.target.value) || undefined })}>
          <option value="">Mọi khối</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
            <option key={g} value={g}>
              Lớp {g}
            </option>
          ))}
        </Select>
        <Select aria-label="Sắp xếp" className="!w-auto" value={f.sort} onChange={(e) => set({ sort: e.target.value as 'new' | 'popular' })}>
          <option value="new">Mới chia sẻ</option>
          <option value="popular">Được chép nhiều</option>
        </Select>
      </div>

      {q.isError && <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={5} />}
      {q.data &&
        (q.data.items.length ? (
          <>
            <ul className={cn('mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3', q.isPlaceholderData && 'opacity-60')}>
              {q.data.items.map((s) => {
                const K = KIND[s.kind];
                return (
                  <li key={s.id} className="flex flex-col rounded-sm border border-ivory-300 bg-white p-4">
                    <div className="flex items-start gap-3">
                      <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg', K.tone)}>
                        <K.icon aria-hidden className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="line-clamp-2 break-words font-serif text-[17px] font-semibold leading-6 text-navy-900">{s.title}</h2>
                        <p className="text-[13px] text-muted">{[KIND_LABEL[s.kind], s.subject, s.gradeLevel && `Lớp ${s.gradeLevel}`].filter(Boolean).join(' · ')}</p>
                      </div>
                    </div>
                    {s.info && <p className="mt-2 text-[13px] text-muted">{s.info}</p>}
                    {s.description && <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-[14px]">{s.description}</p>}
                    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-subtle">
                      {s.mine ? (
                        <span className="inline-flex items-center gap-1">
                          <Users aria-hidden className="size-3.5" /> {s.everyone ? 'Cả trường' : `${s.teacherIds.length} người`}
                        </span>
                      ) : (
                        <span className="font-medium text-ink">{s.owner}</span>
                      )}
                      <span>{shortDate(s.createdAt)}</span>
                      <span>{s.copyCount ? `${s.copyCount} lượt chép` : 'Chưa ai chép'}</span>
                      {!s.mine && !s.everyone && <Badge tone="navy">Gửi riêng cho thầy cô</Badge>}
                      {s.missing && <Badge tone="critical">Bản gốc đã xóa</Badge>}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      {!s.missing && (
                        <Button size="sm" variant="secondary" onClick={() => setPreview(s.id)}>
                          <Eye aria-hidden className="size-4" /> Xem trước
                        </Button>
                      )}
                      {s.mine ? (
                        <>
                          {s.itemId && !s.missing && (
                            <Link href={itemHref(s.kind, s.itemId)} className={buttonClass('ghost', 'sm')} aria-label="Mở bản gốc" title="Mở bản gốc">
                              <ExternalLink aria-hidden className="size-4" />
                            </Link>
                          )}
                          <Button size="sm" variant="ghost" onClick={() => setEdit(s)} aria-label="Sửa phần chia sẻ" title="Sửa phần chia sẻ">
                            <PencilLine aria-hidden className="size-4" />
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setStop(s)} aria-label="Ngừng chia sẻ" title="Ngừng chia sẻ">
                            <Trash2 aria-hidden className="size-4" />
                          </Button>
                        </>
                      ) : (
                        !s.missing && (
                          <Button size="sm" onClick={() => void take(s.id)} loading={copy.isPending && copy.variables === s.id} disabled={copy.isPending}>
                            <CopyPlus aria-hidden className="size-4" /> Chép về
                          </Button>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={q.data.meta.page} totalPages={q.data.meta.totalPages} total={q.data.meta.total} onChange={(page) => setF((p) => ({ ...p, page }))} />
          </>
        ) : (
          <EmptyState
            className="mt-8"
            icon={<Share2 aria-hidden />}
            title={filtered ? 'Không có nội dung nào khớp' : f.scope === 'mine' ? 'Thầy cô chưa chia sẻ gì' : 'Chưa có đồng nghiệp nào chia sẻ'}
            description={filtered ? 'Thử bỏ bớt điều kiện lọc.' : 'Mở một đề, trò chơi hoặc giáo án rồi bấm nút Chia sẻ ở đầu trang.'}
            action={
              !filtered && (
                <div className="flex flex-wrap gap-2">
                  <Link href="/teacher/assignments" className={buttonClass('secondary', 'sm')}>
                    Bài tập và kiểm tra
                  </Link>
                  <Link href="/teacher/games" className={buttonClass('secondary', 'sm')}>
                    Trò chơi
                  </Link>
                  <Link href="/teacher/lesson-plans" className={buttonClass('secondary', 'sm')}>
                    Giáo án
                  </Link>
                </div>
              )
            }
          />
        ))}

      {preview && <PreviewDialog id={preview} mine={!!q.data?.items.find((s) => s.id === preview)?.mine} copying={copy.isPending} onCopy={() => void take(preview)} onClose={closePreview} />}
      {edit && <ShareDialog edit={edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog
        open={!!stop}
        onClose={() => setStop(null)}
        tone="danger"
        title="Ngừng chia sẻ?"
        description={`Đồng nghiệp không thấy “${stop?.title ?? ''}” nữa. Bản gốc của thầy cô và các bản đã được chép về vẫn còn.`}
        confirmLabel="Ngừng chia sẻ"
        loading={unshare.isPending}
        onConfirm={() =>
          stop &&
          unshare.mutate(stop.id, {
            onSuccess: () => {
              setStop(null);
              toast.success('Đã ngừng chia sẻ');
            },
            onError: (e) => toast.error(errMsg(e, 'Không thực hiện được')),
          })
        }
      />
    </div>
  );
}

function PreviewDialog({ id, mine, copying, onCopy, onClose }: { id: string; mine: boolean; copying: boolean; onCopy: () => void; onClose: () => void }) {
  const q = useSharedPreview(id);
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={q.data?.title ?? 'Xem trước'}
      description={q.data && `${KIND_LABEL[q.data.kind]} của ${q.data.owner}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          {q.data && !mine && (
            <Button loading={copying} onClick={onCopy}>
              <CopyPlus aria-hidden className="size-4" /> Chép về
            </Button>
          )}
        </>
      }
    >
      {q.isError && <ErrorState error={q.error} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {q.data && <PreviewBody p={q.data} />}
    </Dialog>
  );
}

function PreviewBody({ p }: { p: SharedPreview }) {
  return (
    <div className="space-y-4">
      {p.description && <p className="whitespace-pre-line break-words rounded-xs bg-sun-100 px-4 py-3 text-[14px] text-navy-900">{p.description}</p>}
      {p.exam && (
        <>
          <p className="text-[13.5px] text-muted">
            {p.exam.questions.length} câu · thang {p.exam.totalPoints}
            {p.exam.timeLimitMinutes ? ` · ${p.exam.timeLimitMinutes} phút` : ''}
          </p>
          <ol className="space-y-4">
            {p.exam.questions.map((x, i) => (
              <li key={x.id} className="rounded-sm border border-ivory-300 bg-white p-4">
                <QuestionContext list={p.exam!.questions} index={i} />
                <QuestionIntro text={x.intro} />
                <QuestionHead index={i} type={x.type} points={x.points} />
                <QuestionPrompt q={x} className="mb-2 text-[15px]" />
                <Answers x={x} />
              </li>
            ))}
          </ol>
        </>
      )}
      {p.game && (
        <>
          <p className="text-[13.5px] text-muted">{GAME_TEMPLATE_INFO[p.game.template].name}. Chơi thử ở đây, kết quả không được lưu.</p>
          <GameRunner
            title={p.title}
            description={p.game.instructions}
            template={p.game.template}
            data={p.game.data}
            showFeedback
            grade={async (answers) => ({ ...gradeGame(p.game!.template, p.game!.data, answers), showAnswers: true })}
          />
        </>
      )}
      {p.plan && <PlanBody plan={p.plan} />}
    </div>
  );
}

/** Đáp án đúng, không kèm "Em chọn" vì đây chỉ là xem trước. */
function Answers({ x }: { x: NonNullable<SharedPreview['exam']>['questions'][number] }) {
  if (x.type === 'ESSAY') return <p className="text-[13px] text-muted">Câu tự luận, giáo viên chấm tay.</p>;
  if (x.type === 'SHORT_ANSWER') return <p className="text-[13.5px] text-positive">Đáp án: {x.accepted.join(' / ')}</p>;
  if (x.type === 'TRUE_FALSE')
    return (
      <ul className="space-y-1 text-[14px]">
        {x.statements.map((s, i) => (
          <li key={i} className="flex gap-3">
            <span className="min-w-0 flex-1 break-words">
              <b>{String.fromCharCode(97 + i)})</b> {s.text}
            </span>
            <span className={cn('font-semibold', s.answer ? 'text-positive' : 'text-critical')}>{s.answer ? 'Đúng' : 'Sai'}</span>
          </li>
        ))}
      </ul>
    );
  return <AnswerReview q={x} answer={undefined} />;
}

function PlanBody({ plan }: { plan: NonNullable<SharedPreview['plan']> }) {
  const parts = [
    ['Mục tiêu', plan.objectives],
    ['Kiến thức', plan.knowledge],
    ['Năng lực', plan.competencies],
    ['Phẩm chất', plan.qualities],
    ['Thiết bị dạy học', plan.equipment],
    ['Học liệu', plan.materials],
  ].filter((x): x is [string, string] => !!x[1]);
  return (
    <>
      <p className="text-[13.5px] text-muted">
        {plan.subject} · Lớp {plan.gradeLevel} · {plan.durationMinutes} phút
      </p>
      {parts.length > 0 && (
        <dl className="space-y-3 rounded-sm border border-ivory-300 bg-white p-4 text-[14px]">
          {parts.map(([k, v]) => (
            <div key={k}>
              <dt className="font-semibold text-navy-900">{k}</dt>
              <dd className="whitespace-pre-line break-words">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {plan.activities.map((a, i) => (
        <section key={i} className="rounded-sm border border-ivory-300 bg-white p-4 text-[14px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded-xs px-2 py-0.5 text-[12.5px] font-medium', PHASES[a.phase].color)}>{PHASES[a.phase].label}</span>
            <h3 className="min-w-0 break-words font-semibold text-navy-900">{a.title}</h3>
            {a.durationMinutes ? <span className="ml-auto text-[13px] text-muted">{a.durationMinutes} phút</span> : null}
          </div>
          <dl className="mt-2 space-y-2">
            {(
              [
                ['Mục tiêu', a.objective],
                ['Nội dung', a.content],
                ['Tổ chức thực hiện', a.organization],
                ['Sản phẩm', a.product],
                ['Đánh giá', a.assessment],
              ] as const
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[13px] font-medium text-muted">{k}</dt>
                  <dd className="whitespace-pre-line break-words">{v}</dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </>
  );
}
