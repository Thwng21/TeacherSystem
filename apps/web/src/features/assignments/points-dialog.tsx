'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Wand2 } from 'lucide-react';
import { PART_KEYS, PART_NAMES, partOf, planPoints, type AssessmentQuestion, type PartKey, type PartPointMode, type PartPointPlan } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { fmtScore } from './shared-ui';

const MODES: { key: PartPointMode; label: string }[] = [
  { key: 'auto', label: 'Tự tính cho đủ thang' },
  { key: 'each', label: 'Mỗi câu … điểm' },
  { key: 'total', label: 'Cả phần … điểm' },
  { key: 'keep', label: 'Giữ điểm từng câu hiện có' },
];

const PART_TONE: Record<PartKey, string> = {
  CHOICE: 'border-l-sky-600',
  TRUE_FALSE: 'border-l-grape-600',
  SHORT: 'border-l-teal-600',
  ESSAY: 'border-l-coral-600',
};

/** Hiện số điểm mỗi câu: "0,25 đ/câu" hoặc "0,25–0,5 đ/câu" khi không chia hết đều. */
function perQuestion(min: number, max: number) {
  return min === max ? `${fmtScore(min)} đ/câu` : `${fmtScore(min)}–${fmtScore(max)} đ/câu`;
}

export function PointsDialog({ open, onClose, questions, totalPoints, onApply }: { open: boolean; onClose: () => void; questions: AssessmentQuestion[]; totalPoints: number; onApply: (qs: AssessmentQuestion[], summary: string) => void }) {
  const [plans, setPlans] = useState<Partial<Record<PartKey, PartPointPlan>>>({});
  const [equal, setEqual] = useState(false);
  const counts = useMemo(() => {
    const c: Partial<Record<PartKey, number>> = {};
    for (const q of questions) c[partOf(q.type)] = (c[partOf(q.type)] ?? 0) + 1;
    return c;
  }, [questions]);
  const keys = PART_KEYS.filter((k) => counts[k]);
  const result = useMemo(() => planPoints(questions, totalPoints, plans, { equal }), [questions, totalPoints, plans, equal]);

  const setPlan = (k: PartKey, p: Partial<PartPointPlan>) => setPlans((cur) => ({ ...cur, [k]: { ...(cur[k] ?? { mode: 'auto' }), ...p } }));

  const apply = () => {
    if (result.error) return;
    const next = questions.map((q) => (result.points[q.id] !== undefined ? { ...q, points: result.points[q.id] } : q));
    const summary = result.parts.map((p) => `${PART_NAMES[p.key]}: ${fmtScore(p.total)}đ (${perQuestion(p.min, p.max)})`).join(' · ');
    onApply(next, summary);
    onClose();
  };

  const ok = !result.error && Math.abs(result.total - totalPoints) < 0.001;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Chia điểm cho đủ thang ${totalPoints}`}
      description="Thầy cô đặt điểm cho phần mình muốn (ví dụ tự luận cả phần 3 điểm, trắc nghiệm mỗi câu 0,25 điểm). Các phần để “Tự tính” sẽ được chia số điểm còn lại cho tròn 0,25 và đủ thang."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button onClick={apply} disabled={!!result.error || !questions.length}>
            <Wand2 aria-hidden className="size-4" /> Áp dụng
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {keys.map((k) => {
          const plan = plans[k] ?? { mode: 'auto' };
          const part = result.parts.find((p) => p.key === k);
          const needsValue = plan.mode === 'each' || plan.mode === 'total';
          return (
            <div key={k} className={cn('rounded-sm border border-l-4 border-ivory-300 bg-white p-3', PART_TONE[k])}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="min-w-0 flex-1 text-[14px] font-semibold text-ink">
                  <span className="break-words">{PART_NAMES[k]}</span> <span className="font-normal text-muted">· {counts[k]} câu</span>
                </p>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
                  <Select aria-label={`Cách tính điểm — ${PART_NAMES[k]}`} className="h-9 min-w-0 flex-1 text-[13px] sm:w-56 sm:flex-none" value={plan.mode} onChange={(e) => setPlan(k, { mode: e.target.value as PartPointMode })}>
                    {MODES.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                  {needsValue && (
                    <span className="inline-flex items-center gap-1">
                      <Input
                        aria-label={plan.mode === 'each' ? 'Điểm mỗi câu' : 'Điểm cả phần'}
                        type="number"
                        min={0.25}
                        step={0.25}
                        className="h-9 w-20 text-[13px]"
                        value={plan.value ?? ''}
                        onChange={(e) => setPlan(k, { value: e.target.value === '' ? undefined : Number(e.target.value) })}
                      />
                      <span className="text-[13px] text-muted">điểm</span>
                    </span>
                  )}
                </div>
              </div>
              {part && part.total > 0 && (
                <p className="mt-2 text-[13px] text-muted">
                  → Cả phần <b className="tabular text-ink">{fmtScore(part.total)} điểm</b> · {perQuestion(part.min, part.max)}
                  {plan.mode === 'auto' && <span className="text-subtle"> (tự tính)</span>}
                </p>
              )}
            </div>
          );
        })}

        <label className="flex items-start gap-2 text-[13px] text-muted">
          <input type="checkbox" className="mt-0.5 size-4 accent-navy-700" checked={equal} onChange={(e) => setEqual(e.target.checked)} />
          <span>
            Các câu “Tự tính” được điểm bằng nhau. Bỏ chọn thì hệ thống tự cho câu khó điểm cao hơn: Đúng–Sai gấp 4, trả lời ngắn gấp 2, tự luận gấp 6 so với một câu trắc nghiệm.
          </span>
        </label>

        <div
          className={cn(
            'flex items-start gap-2 rounded-sm border px-3 py-2 text-[13.5px]',
            result.error ? 'border-critical/30 bg-critical-soft text-critical' : ok ? 'border-positive/30 bg-positive-soft text-positive' : 'border-warning/30 bg-warning-soft text-warning',
          )}
        >
          {result.error || !ok ? <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />}
          <p className="min-w-0 break-words">
            {result.error ?? result.warning ?? (
              <>
                Tổng <b className="tabular">{fmtScore(result.total)}</b> / {totalPoints} điểm — đủ thang.
              </>
            )}
          </p>
        </div>
      </div>
    </Dialog>
  );
}
