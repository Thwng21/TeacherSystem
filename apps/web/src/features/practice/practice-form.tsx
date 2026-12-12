'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PRACTICE_LEVEL_LABELS, PRACTICE_LEVELS, PRACTICE_PLATFORMS, rubricTotal, validatePractice, type PracticeStep, type RubricCriterion } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { SectionRule } from '@/components/ui/page';
import type { PracticeInput } from './api';

function move<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const next = arr.slice();
  [next[i], next[i + d]] = [next[i + d], next[i]];
  return next;
}

export function PracticeForm({ initial, saving, onSubmit, rubricLocked }: { initial: PracticeInput; saving: boolean; onSubmit: (v: PracticeInput) => Promise<void>; rubricLocked?: boolean }) {
  const [v, setV] = useState<PracticeInput>(initial);
  const total = rubricTotal(v.rubric);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: PracticeInput = {
      ...v,
      title: v.title.trim(),
      steps: v.steps.map((s) => ({ title: s.title.trim(), instruction: s.instruction.trim() })),
      rubric: v.rubric.map((r) => ({ ...r, criterion: r.criterion.trim(), points: Number(r.points) })),
      starterUrl: v.starterUrl?.trim() || null,
    };
    const errors = validatePractice(clean);
    if (errors.length) return void toast.error(errors[0]);
    await onSubmit(clean);
  };

  const setStep = (i: number, patch: Partial<PracticeStep>) => setV({ ...v, steps: v.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const setCrit = (i: number, patch: Partial<RubricCriterion>) => setV({ ...v, rubric: v.rubric.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <form onSubmit={submit} className="max-w-4xl space-y-8">
      <section className="space-y-4">
        <Field label="Tên bài thực hành" required>
          {(p) => <Input {...p} value={v.title} maxLength={200} onChange={(e) => setV({ ...v, title: e.target.value })} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Nền tảng">
            {(p) => (
              <Select {...p} value={v.platform ?? 'Scratch'} onChange={(e) => setV({ ...v, platform: e.target.value })}>
                {PRACTICE_PLATFORMS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Mức độ">
            {(p) => (
              <Select {...p} value={v.level ?? 1} onChange={(e) => setV({ ...v, level: Number(e.target.value) })}>
                {PRACTICE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l} – {PRACTICE_LEVEL_LABELS[l]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Link dự án mẫu" hint="Dự án Scratch khởi đầu để học sinh “Xem bên trong” / “Phối lại”.">
            {(p) => <Input {...p} value={v.starterUrl ?? ''} placeholder="https://scratch.mit.edu/projects/…" onChange={(e) => setV({ ...v, starterUrl: e.target.value })} />}
          </Field>
        </div>
        <Field label="Mục tiêu bài học">
          {(p) => <Textarea {...p} rows={2} value={v.objectives ?? ''} maxLength={3000} onChange={(e) => setV({ ...v, objectives: e.target.value })} />}
        </Field>
      </section>

      <section>
        <SectionRule title="Các bước làm" aside={`${v.steps.length} bước`} />
        <ol className="space-y-3">
          {v.steps.map((s, i) => (
            <li key={i} className="flex gap-3 rounded-sm border border-ivory-300 bg-white p-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-coral-100 font-serif font-bold text-coral-600">{i + 1}</span>
              <div className="min-w-0 flex-1 space-y-2">
                <Input aria-label={`Tên bước ${i + 1}`} className="h-9 font-medium" value={s.title} placeholder="Tên bước" onChange={(e) => setStep(i, { title: e.target.value })} />
                <Textarea aria-label={`Hướng dẫn bước ${i + 1}`} rows={2} className="min-h-0" value={s.instruction} placeholder="Hướng dẫn chi tiết: khối lệnh nào, đặt ở đâu…" onChange={(e) => setStep(i, { instruction: e.target.value })} />
              </div>
              <div className="flex shrink-0 flex-col">
                <Button variant="ghost" size="sm" className="px-2" aria-label="Lên" disabled={i === 0} onClick={() => setV({ ...v, steps: move(v.steps, i, -1) })}>
                  <ArrowUp aria-hidden className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" className="px-2" aria-label="Xuống" disabled={i === v.steps.length - 1} onClick={() => setV({ ...v, steps: move(v.steps, i, 1) })}>
                  <ArrowDown aria-hidden className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" className="px-2 text-critical" aria-label="Xóa bước" disabled={v.steps.length <= 1} onClick={() => setV({ ...v, steps: v.steps.filter((_, j) => j !== i) })}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        {v.steps.length < 30 && (
          <Button variant="link" size="sm" className="mt-2" onClick={() => setV({ ...v, steps: [...v.steps, { title: '', instruction: '' }] })}>
            <Plus aria-hidden className="size-3.5" /> Thêm bước
          </Button>
        )}
      </section>

      <section>
        <SectionRule title="Rubric chấm điểm" aside={<span>Tổng {total} điểm → quy về thang 10</span>} />
        {rubricLocked && <p className="mb-3 rounded-sm border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] text-warning">Đã có bài được chấm: chỉ sửa được nội dung tiêu chí, không đổi số tiêu chí hay điểm.</p>}
        <ol className="space-y-2">
          {v.rubric.map((r, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_80px_36px] items-start gap-2 rounded-sm border border-ivory-300 bg-white p-3">
              <div className="min-w-0 space-y-2">
                <Input aria-label={`Tiêu chí ${i + 1}`} className="h-9" value={r.criterion} placeholder="Tiêu chí, ví dụ: Dùng đúng vòng lặp" onChange={(e) => setCrit(i, { criterion: e.target.value })} />
                <Input aria-label={`Mô tả tiêu chí ${i + 1}`} className="h-8 text-[13px]" value={r.description ?? ''} placeholder="Mô tả mức đạt (không bắt buộc)" onChange={(e) => setCrit(i, { description: e.target.value || undefined })} />
              </div>
              <Input
                aria-label={`Điểm tiêu chí ${i + 1}`}
                type="number"
                min={0.25}
                step={0.25}
                className="h-9 text-right tabular"
                disabled={rubricLocked}
                value={r.points}
                onChange={(e) => setCrit(i, { points: Number(e.target.value) })}
              />
              <Button variant="ghost" size="sm" className="px-2 text-critical" aria-label="Xóa tiêu chí" disabled={rubricLocked || v.rubric.length <= 1} onClick={() => setV({ ...v, rubric: v.rubric.filter((_, j) => j !== i) })}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ol>
        {!rubricLocked && v.rubric.length < 20 && (
          <Button variant="link" size="sm" className="mt-2" onClick={() => setV({ ...v, rubric: [...v.rubric, { criterion: '', points: 1 }] })}>
            <Plus aria-hidden className="size-3.5" /> Thêm tiêu chí
          </Button>
        )}
      </section>

      <Button type="submit" loading={saving}>
        <Save aria-hidden className="size-4" /> Lưu bài thực hành
      </Button>
    </form>
  );
}
