'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BookCheck, ClipboardPaste, Download, Eye, PencilLine, RotateCcw, Save, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/field';
import { SectionRule, Table, Td, Th } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { downloadFile } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, relativeTime } from '@/lib/format';
import type { AssignmentDetail, AssignmentSheet, SheetRow } from '@/types/assessment';
import { useGradeSubmission, usePublish, useSaveScores, useSheet, useSubmission } from './api';
import { QuestionPrompt } from './question-image';
import { AnswerReview, QuestionHead, questionScore } from './question-view';
import { ClassPills, errMsg, fmtScore, scoreTone, Stat } from './shared-ui';

const COMMENTS = ['Bài làm tốt, tiếp tục phát huy!', 'Có tiến bộ, cố gắng hơn nữa.', 'Cần ôn lại kiến thức cơ bản.', 'Trình bày cẩn thận hơn.', 'Vắng — cần kiểm tra bù.'];

function parseScore(s: string): number | null | 'invalid' {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return 'invalid';
  return Math.round(n * 100) / 100;
}

function PublishBar({ sheet, id, classId, beforePublish }: { sheet: AssignmentSheet; id: string; classId: string; beforePublish?: () => Promise<boolean> }) {
  const publish = usePublish(id, classId);
  const [confirm, setConfirm] = useState<'publish' | 'unpublish' | null>(null);
  const s = sheet.summary;
  const allPublished = s.scored > 0 && s.published >= s.scored;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => downloadFile(`/assignments/${id}/classes/${classId}/export`, `Diem_${sheet.class.name}.xlsx`).catch((e) => toast.error(errMsg(e, 'Không tải được')))}
        >
          <Download aria-hidden className="size-3.5" /> Xuất Excel
        </Button>
        {s.published > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setConfirm('unpublish')}>
            <Undo2 aria-hidden className="size-3.5" /> Thu hồi trả bài
          </Button>
        )}
        <Button size="sm" disabled={!s.scored && !s.submitted} onClick={() => setConfirm('publish')} className={cn(allPublished && 'bg-positive hover:bg-positive')}>
          <BookCheck aria-hidden className="size-4" /> {allPublished ? 'Đã trả bài — trả lại' : 'Trả bài cho lớp'}
        </Button>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        loading={publish.isPending}
        tone={confirm === 'unpublish' ? 'danger' : 'primary'}
        title={confirm === 'unpublish' ? `Thu hồi điểm lớp ${sheet.class.name}?` : `Trả bài lớp ${sheet.class.name}?`}
        confirmLabel={confirm === 'unpublish' ? 'Thu hồi' : 'Trả bài'}
        description={
          confirm === 'unpublish' ? (
            'Học sinh sẽ tạm thời không thấy điểm và nhận xét của bài này cho đến khi thầy trả bài lại.'
          ) : (
            <>
              <p>
                Học sinh lớp {sheet.class.name} sẽ thấy điểm{sheet.assignment.mode === 'ONLINE' ? ', đáp án' : ''} và nhận xét trong mục <b>“Điểm của em”</b> khi đăng nhập bằng mã học
                sinh.
              </p>
              {s.pendingManual > 0 && <p className="mt-2 text-warning">{s.pendingManual} bài còn câu tự luận chưa chấm sẽ chưa được trả.</p>}
            </>
          )
        }
        onConfirm={async () => {
          try {
            if (confirm === 'publish' && beforePublish && !(await beforePublish())) return;
            const r = await publish.mutateAsync(confirm === 'publish');
            toast.success(confirm === 'publish' ? `Đã trả bài cho ${r.published} học sinh` : 'Đã thu hồi');
            setConfirm(null);
          } catch (e) {
            toast.error(errMsg(e, 'Không thực hiện được'));
          }
        }}
      />
    </>
  );
}

function Summary({ sheet }: { sheet: AssignmentSheet }) {
  const s = sheet.summary;
  const scale = sheet.assignment.totalPoints;
  const total = s.scored || 1;
  const bands = [
    { label: 'Dưới 5', n: s.bands.weak, c: 'bg-critical' },
    { label: '5 – dưới 6,5', n: s.bands.average, c: 'bg-sun-500' },
    { label: '6,5 – dưới 8', n: s.bands.good, c: 'bg-sky-600' },
    { label: 'Từ 8', n: s.bands.excellent, c: 'bg-positive' },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label={sheet.assignment.mode === 'PAPER' ? 'Đã có điểm' : 'Đã nộp'} value={sheet.assignment.mode === 'PAPER' ? s.scored : s.submitted} sub={`/${s.total}`} bar={s.total ? ((sheet.assignment.mode === 'PAPER' ? s.scored : s.submitted) / s.total) * 100 : 0} />
      <Stat label={`Điểm trung bình (thang ${scale})`} value={fmtScore(s.average)} tone={scoreTone(s.average, scale)} />
      <Stat label="Cao nhất / thấp nhất" value={<>{fmtScore(s.highest)}<span className="text-[16px] text-subtle"> / {fmtScore(s.lowest)}</span></>} />
      <div className="min-w-0 rounded-sm border border-ivory-300 bg-white p-4">
        <p className="text-[12px] text-muted">Phân bố điểm (quy thang 10)</p>
        <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-ivory-200">
          {bands.map((b) => (
            <span key={b.label} className={b.c} style={{ width: `${(b.n / total) * 100}%` }} title={`${b.label}: ${b.n}`} />
          ))}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-2 text-[11.5px] text-muted">
          {bands.map((b) => (
            <li key={b.label} className="flex items-center gap-1">
              <span className={cn('size-2 rounded-full', b.c)} /> {b.label}: <b className="text-ink">{b.n}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ───────────────────────── Nhập điểm bài trên giấy ─────────────────────────

interface Draft {
  score: string;
  absent: boolean;
  comment: string;
}

const draftOf = (r: SheetRow): Draft => ({ score: r.score === null ? '' : String(r.score).replace('.', ','), absent: r.absent, comment: r.comment ?? '' });
const sameDraft = (a: Draft, b: Draft) => a.score.trim().replace(',', '.') === b.score.trim().replace(',', '.') && a.absent === b.absent && a.comment.trim() === b.comment.trim();

function PaperSheet({ id, classId, sheet }: { id: string; classId: string; sheet: AssignmentSheet }) {
  const save = useSaveScores(id, classId);
  const scale = sheet.assignment.totalPoints;
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(sheet.rows.map((r) => [r.studentId, draftOf(r)])));
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const server = useMemo(() => Object.fromEntries(sheet.rows.map((r) => [r.studentId, draftOf(r)])), [sheet.rows]);
  // Dữ liệu mới từ máy chủ (sau khi lưu / tự làm mới): chỉ cập nhật những dòng thầy chưa sửa.
  const lastServer = useRef(server);
  useEffect(() => {
    const prev = lastServer.current;
    lastServer.current = server;
    setDrafts((d) => {
      const next = { ...d };
      for (const [sid, val] of Object.entries(server)) if (!d[sid] || (prev[sid] && sameDraft(d[sid], prev[sid]))) next[sid] = val;
      return next;
    });
  }, [server]);
  const changed = sheet.rows.filter((r) => drafts[r.studentId] && !sameDraft(drafts[r.studentId], server[r.studentId]));
  const invalid = sheet.rows.filter((r) => {
    const v = parseScore(drafts[r.studentId]?.score ?? '');
    return v === 'invalid' || (typeof v === 'number' && v > scale);
  });
  const entered = sheet.rows.filter((r) => drafts[r.studentId]?.score.trim()).length;

  useEffect(() => {
    if (!changed.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [changed.length]);

  const set = (sid: string, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [sid]: { ...d[sid], ...patch } }));

  const doSave = async (): Promise<boolean> => {
    if (invalid.length) {
      toast.error(`${invalid.length} điểm không hợp lệ (0 – ${scale})`);
      inputs.current[sheet.rows.indexOf(invalid[0])]?.focus();
      return false;
    }
    if (!changed.length) return true;
    try {
      const r = await save.mutateAsync(
        changed.map((row) => {
          const d = drafts[row.studentId];
          const v = parseScore(d.score);
          return { studentId: row.studentId, score: typeof v === 'number' ? v : null, absent: d.absent, comment: d.comment.trim() };
        }),
      );
      toast.success(`Đã lưu ${r.saved} học sinh${r.cleared ? `, xóa ${r.cleared} điểm` : ''}`);
      return true;
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được'));
      return false;
    }
  };

  /** Dán cả cột điểm từ Excel vào ô đang chọn → điền xuống các dòng dưới. */
  const onPaste = (i: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    const lines = text.split(/\r?\n/).filter((l, k, arr) => l.trim() !== '' || k < arr.length - 1);
    if (lines.length <= 1) return;
    e.preventDefault();
    setDrafts((d) => {
      const next = { ...d };
      lines.forEach((line, k) => {
        const row = sheet.rows[i + k];
        if (!row) return;
        const cell = line.split('\t')[0].trim();
        const absent = /^(v|vắng|vang|kp|p)$/i.test(cell);
        next[row.studentId] = { ...next[row.studentId], score: absent ? '' : cell, absent: absent || (next[row.studentId]?.absent && !cell) };
      });
      return next;
    });
    toast.success(`Đã dán ${Math.min(lines.length, sheet.rows.length - i)} điểm`);
  };

  const onKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      inputs.current[i + 1]?.focus();
      inputs.current[i + 1]?.select();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      inputs.current[i - 1]?.focus();
      inputs.current[i - 1]?.select();
    }
  };

  if (!sheet.rows.length) return <EmptyState title="Lớp chưa có học sinh" description="Thêm học sinh vào lớp để nhập điểm." />;

  return (
    <div className="space-y-6">
      <Summary sheet={sheet} />
      <div className="flex flex-wrap items-center gap-2 rounded-sm border border-sky-600/20 bg-sky-100/60 px-3 py-2 text-[13px] text-navy-800">
        <ClipboardPaste aria-hidden className="size-4 shrink-0 text-sky-600" />
        <span className="min-w-0 flex-1">
          Gõ điểm rồi nhấn <kbd className="rounded-xs border bg-white px-1">Enter</kbd> để xuống dòng. Có thể <b>dán cả cột điểm</b> từ Excel vào ô đầu tiên. Gõ “V” để đánh dấu vắng.
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          Đã nhập <b className="text-ink">{entered}</b>/{sheet.rows.length} · thang {scale}
          {changed.length > 0 && <span className="ml-2 font-medium text-warning">· {changed.length} thay đổi chưa lưu</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={changed.length ? 'primary' : 'secondary'} loading={save.isPending} disabled={!changed.length} onClick={() => void doSave()}>
            <Save aria-hidden className="size-4" /> Lưu điểm
          </Button>
          <PublishBar sheet={sheet} id={id} classId={classId} beforePublish={doSave} />
        </div>
      </div>

      <datalist id="comment-suggest">
        {COMMENTS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <ol className="divide-y divide-ivory-200 rounded-sm border border-ivory-300 bg-white">
        {sheet.rows.map((r, i) => {
          const d = drafts[r.studentId] ?? draftOf(r);
          const v = parseScore(d.score);
          const bad = v === 'invalid' || (typeof v === 'number' && v > scale);
          const dirty = !sameDraft(d, server[r.studentId]);
          return (
            <li key={r.studentId} className={cn('grid grid-cols-[32px_minmax(0,1fr)_84px] items-center gap-x-3 gap-y-2 px-3 py-2.5 lg:grid-cols-[32px_minmax(0,1.2fr)_84px_72px_minmax(0,1.4fr)]', dirty && 'bg-sun-100/50')}>
              <span className="tabular text-[13px] text-subtle">{r.studentNumber ?? i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.fullName}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-[12px] text-subtle">
                  {r.studentCode}
                  {r.published && (
                    <Badge tone="positive" className="!py-0 !text-[11px]">
                      Đã trả
                    </Badge>
                  )}
                </span>
              </span>
              <input
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                inputMode="decimal"
                aria-label={`Điểm của ${r.fullName}`}
                aria-invalid={bad || undefined}
                value={d.score}
                disabled={d.absent}
                placeholder={d.absent ? 'Vắng' : '—'}
                onPaste={(e) => onPaste(i, e)}
                onKeyDown={(e) => onKey(i, e)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^(v|vắng)$/i.test(val.trim())) set(r.studentId, { absent: true, score: '' });
                  else set(r.studentId, { score: val });
                }}
                className={cn(
                  'h-10 w-full rounded-xs border bg-white px-2 text-center font-serif text-[18px] font-semibold tabular focus:outline-none focus:ring-2 focus:ring-navy-100 disabled:bg-ivory-100 disabled:text-[13px] disabled:font-sans',
                  bad ? 'border-critical text-critical' : cn('border-ivory-300 focus:border-navy-700', scoreTone(typeof v === 'number' ? v : null, scale)),
                )}
              />
              <label className="col-start-2 flex items-center gap-1.5 text-[13px] text-muted lg:col-start-auto">
                <input type="checkbox" className="size-4 accent-coral-600" checked={d.absent} onChange={(e) => set(r.studentId, { absent: e.target.checked, score: e.target.checked ? '' : d.score })} /> Vắng
              </label>
              <input
                list="comment-suggest"
                aria-label={`Nhận xét cho ${r.fullName}`}
                value={d.comment}
                maxLength={1000}
                placeholder="Nhận xét (không bắt buộc)"
                onChange={(e) => set(r.studentId, { comment: e.target.value })}
                className="col-span-2 col-start-2 h-9 min-w-0 rounded-xs border border-ivory-300 bg-white px-2 text-[13px] focus:border-navy-700 focus:outline-none lg:col-span-1 lg:col-start-auto"
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ───────────────────────── Bài trực tuyến ─────────────────────────

const STATUS_LABEL: Record<SheetRow['status'], { label: string; tone: 'neutral' | 'positive' | 'warning' | 'navy' | 'critical' }> = {
  NONE: { label: 'Chưa làm', tone: 'neutral' },
  IN_PROGRESS: { label: 'Đang làm', tone: 'navy' },
  SUBMITTED: { label: 'Chờ chấm tự luận', tone: 'warning' },
  GRADED: { label: 'Đã chấm', tone: 'navy' },
  RETURNED: { label: 'Đã trả bài', tone: 'positive' },
};

function GradingDialog({ assignmentId, submissionId, onClose }: { assignmentId: string; submissionId: string | null; onClose: () => void }) {
  const q = useSubmission(assignmentId, submissionId);
  const grade = useGradeSubmission(assignmentId, submissionId ?? '');
  const [manual, setManual] = useState<Record<string, string>>({});
  const [comment, setComment] = useState('');
  const d = q.data;

  useEffect(() => {
    if (!d) return;
    setManual(Object.fromEntries(d.questions.map((qq) => [qq.id, questionScore(d.items[qq.id]) === null ? '' : String(questionScore(d.items[qq.id])).replace('.', ',')])));
    setComment(d.comment ?? '');
  }, [d]);

  const save = async () => {
    if (!d) return;
    const out: Record<string, number | null> = {};
    for (const qq of d.questions) {
      const it = d.items[qq.id];
      const raw = (manual[qq.id] ?? '').trim();
      const v = parseScore(raw);
      if (v === 'invalid' || (typeof v === 'number' && v > qq.points)) return toast.error(`Câu ${d.questions.indexOf(qq) + 1}: điểm từ 0 đến ${qq.points}`);
      // chỉ gửi khi khác điểm tự chấm (hoặc là câu tự luận / đã từng chấm tay)
      const hadManual = it?.manual !== null && it?.manual !== undefined;
      if (qq.type === 'ESSAY' || hadManual || v !== (it?.auto ?? null)) out[qq.id] = v;
    }
    try {
      const r = await grade.mutateAsync({ manual: out, comment });
      toast.success(r.pending ? `Đã lưu. Còn ${r.pending} câu chưa chấm.` : `Đã chấm: ${fmtScore(r.score)}/${r.totalPoints}`);
      if (!r.pending) onClose();
    } catch (e) {
      toast.error(errMsg(e, 'Không lưu được'));
    }
  };

  return (
    <Dialog
      open={!!submissionId}
      onClose={onClose}
      size="xl"
      title={d ? `Bài làm của ${d.student.fullName}` : 'Bài làm'}
      description={d ? `Lần ${d.attemptNo} · nộp ${dateTime(d.submittedAt)}${d.isLate ? ' · nộp trễ' : ''} · điểm tự chấm ${fmtScore(d.autoScore)}/${d.totalPoints}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button onClick={save} loading={grade.isPending} disabled={!d}>
            <Save aria-hidden className="size-4" /> Lưu điểm & nhận xét
          </Button>
        </>
      }
    >
      {q.isError && <ErrorState error={q.error} />}
      {q.isPending && <ListSkeleton rows={6} />}
      {d && (
        <div className="space-y-5">
          {d.questions.map((qq, i) => {
            const it = d.items[qq.id];
            return (
              <section key={qq.id} className={cn('rounded-sm border p-4', it?.auto === null && it?.manual === null ? 'border-warning/40 bg-warning-soft/40' : 'border-ivory-300 bg-ivory-50')}>
                <QuestionHead
                  index={i}
                  type={qq.type}
                  points={qq.points}
                  extra={
                    <label className="flex items-center gap-1.5 text-[13px]">
                      Điểm
                      <input
                        inputMode="decimal"
                        value={manual[qq.id] ?? ''}
                        onChange={(e) => setManual({ ...manual, [qq.id]: e.target.value })}
                        className="h-8 w-16 rounded-xs border border-ivory-300 bg-white px-2 text-center font-semibold tabular"
                        aria-label={`Điểm câu ${i + 1}`}
                      />
                      <span className="text-subtle">/ {fmtScore(qq.points)}</span>
                    </label>
                  }
                />
                <QuestionPrompt q={qq} className="mb-2 text-[14.5px]" />
                <AnswerReview q={qq} answer={d.answers[qq.id]} grade={it} />
                {qq.type === 'ESSAY' && qq.guide && <p className="mt-2 rounded-xs bg-sun-100 px-3 py-2 text-[12.5px] text-navy-800">Hướng dẫn chấm: {qq.guide}</p>}
              </section>
            );
          })}
          <div>
            <label htmlFor="cmt" className="mb-1 block text-[13px] font-medium">
              Nhận xét cho học sinh
            </label>
            <Textarea id="cmt" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Học sinh thấy nhận xét khi thầy trả bài." />
          </div>
          {d.attempts.length > 1 && (
            <p className="text-[12.5px] text-muted">
              Các lần làm: {d.attempts.map((a) => `lần ${a.attemptNo}: ${fmtScore(a.autoScore)}`).join(' · ')} — điểm ghi sổ là lần cao nhất.
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}

function OnlineSheet({ id, classId, sheet }: { id: string; classId: string; sheet: AssignmentSheet }) {
  const [open, setOpen] = useState<string | null>(null);
  const scale = sheet.assignment.totalPoints;
  return (
    <div className="space-y-8">
      <Summary sheet={sheet} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          {sheet.summary.pendingManual > 0 ? (
            <span className="font-medium text-warning">{sheet.summary.pendingManual} bài có câu tự luận cần chấm</span>
          ) : (
            'Tự làm mới mỗi 20 giây'
          )}
        </p>
        <PublishBar sheet={sheet} id={id} classId={classId} />
      </div>

      {sheet.questionStats.length > 0 && sheet.summary.submitted > 0 && (
        <section>
          <SectionRule title="Tỉ lệ điểm đạt từng câu" aside="Câu đỏ nên giảng lại" />
          <ol className="space-y-1.5">
            {sheet.questionStats.map((it) => (
              <li key={it.id} className="grid grid-cols-[44px_minmax(0,1fr)_52px] items-center gap-3 text-[13px] sm:grid-cols-[44px_minmax(0,2fr)_minmax(0,1fr)_52px]">
                <span className="tabular font-semibold text-subtle">Câu {it.index + 1}</span>
                <span className="truncate" title={it.prompt}>
                  {it.prompt || '(điền khuyết)'}
                </span>
                <span className="hidden h-2.5 overflow-hidden rounded-full bg-ivory-200 sm:block">
                  <span
                    className={cn('block h-full rounded-full', it.rate === null ? '' : it.rate >= 80 ? 'bg-positive' : it.rate >= 50 ? 'bg-sun-500' : 'bg-critical')}
                    style={{ width: `${it.rate ?? 0}%` }}
                  />
                </span>
                <span className={cn('tabular text-right font-semibold', it.rate === null ? 'text-subtle' : it.rate >= 80 ? 'text-positive' : it.rate >= 50 ? 'text-warning' : 'text-critical')}>
                  {it.rate === null ? '—' : `${it.rate}%`}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <SectionRule title={`Bài làm lớp ${sheet.class.name}`} />
        <Table>
          <thead>
            <tr>
              <Th className="w-12">STT</Th>
              <Th>Học sinh</Th>
              <Th>Trạng thái</Th>
              <Th align="right">Điểm</Th>
              <Th align="right">Nộp lúc</Th>
              <Th align="right" />
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((r) => {
              const st = STATUS_LABEL[r.status];
              return (
                <tr key={r.studentId} className={cn(r.status === 'NONE' && 'bg-ivory-100/50')}>
                  <Td className="tabular text-subtle">{r.studentNumber ?? '—'}</Td>
                  <Td>
                    <span className="font-medium">{r.fullName}</span>
                    <span className="ml-2 text-[12px] text-subtle">{r.studentCode}</span>
                    {r.isLate && (
                      <Badge tone="warning" className="ml-2">
                        Trễ
                      </Badge>
                    )}
                    {r.comment && (
                      <span className="mt-0.5 block truncate text-[12px] italic text-muted" title={r.comment}>
                        “{r.comment}”
                      </span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {r.attempts > 1 && <span className="ml-1.5 text-[12px] text-subtle">{r.attempts} lần</span>}
                    {r.inProgress && r.status !== 'IN_PROGRESS' && <span className="ml-1.5 text-[12px] text-sky-600">đang làm lại</span>}
                  </Td>
                  <Td align="right" className={cn('tabular font-serif text-[17px] font-semibold', scoreTone(r.score ?? r.autoScore, scale))}>
                    {r.score !== null ? fmtScore(r.score) : r.autoScore !== null ? <span title="Điểm phần tự chấm, chưa gồm tự luận">{fmtScore(r.autoScore)}*</span> : '—'}
                  </Td>
                  <Td align="right" className="text-[12.5px] text-muted">
                    {r.submittedAt ? relativeTime(r.submittedAt) : '—'}
                  </Td>
                  <Td align="right">
                    {r.submissionId && (
                      <Button variant={r.status === 'SUBMITTED' ? 'primary' : 'ghost'} size="sm" onClick={() => setOpen(r.submissionId)}>
                        {r.status === 'SUBMITTED' ? <PencilLine aria-hidden className="size-3.5" /> : <Eye aria-hidden className="size-3.5" />}
                        {r.status === 'SUBMITTED' ? 'Chấm' : 'Xem'}
                      </Button>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <p className="mt-2 text-[12px] text-subtle">* Điểm phần tự chấm, chưa gồm câu tự luận.</p>
      </section>

      <GradingDialog assignmentId={id} submissionId={open} onClose={() => setOpen(null)} />
    </div>
  );
}

export function GradingPanel({ a }: { a: AssignmentDetail }) {
  const [classId, setClassId] = useState<string | null>(a.classes[0]?.id ?? null);
  const current = a.classes.some((c) => c.id === classId) ? classId : (a.classes[0]?.id ?? null);
  const q = useSheet(a.id, current);

  if (!a.classes.length)
    return (
      <EmptyState
        icon={<RotateCcw aria-hidden />}
        title="Chưa giao cho lớp nào"
        description={a.mode === 'PAPER' ? 'Giao bài cho lớp ở thẻ “Giao cho lớp” để bắt đầu nhập điểm.' : 'Giao bài cho lớp để học sinh bắt đầu làm.'}
      />
    );

  return (
    <div className="space-y-6">
      <ClassPills classes={a.classes} value={current} onChange={setClassId} />
      {q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
      {q.isPending && <ListSkeleton rows={8} />}
      {q.data &&
        (a.mode === 'PAPER' ? (
          <PaperSheet key={current} id={a.id} classId={current!} sheet={q.data} />
        ) : (
          <OnlineSheet id={a.id} classId={current!} sheet={q.data} />
        ))}
    </div>
  );
}
