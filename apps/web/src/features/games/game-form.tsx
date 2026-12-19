'use client';

import { useState, type ReactNode } from 'react';
import { Eye, Save, Wand2 } from 'lucide-react';
import { GAME_TEMPLATE_INFO, gradeGame, validateGameData, type GameData, type GameTemplate } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { GameEditor } from './game-editor';
import { GameRunner } from './game-runner';
import { COLOR, SAMPLE_DATA, TEMPLATE_ICON } from './templates';

export interface GameFormValue {
  title: string;
  description: string;
  data: GameData;
  maxAttempts: number;
  showAnswers: boolean;
}

/** Loại bỏ mục hoàn toàn trống trước khi kiểm tra/lưu. */
function compact(template: GameTemplate, data: GameData): GameData {
  const d = { ...(data as unknown as Record<string, unknown>) };
  for (const k of ['items', 'pairs', 'cards']) {
    if (Array.isArray(d[k])) {
      d[k] = (d[k] as Record<string, unknown>[])
        .map((it) => {
          const out: Record<string, unknown> = {};
          for (const [kk, v] of Object.entries(it)) out[kk] = typeof v === 'string' ? v.trim() : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x.trim() : x)) : v;
          if (template === 'ORDERING' && Array.isArray(out.steps)) out.steps = (out.steps as string[]).filter(Boolean);
          if (out.explain === '') delete out.explain;
          return out;
        })
        .filter((it) => Object.entries(it).some(([kk, v]) => kk !== 'answer' && (typeof v === 'string' ? v : Array.isArray(v) ? v.some((x) => String(x).trim()) : false)));
    }
  }
  // Phân loại nhanh: bỏ dòng thẻ trống, bỏ nhóm trống hoàn toàn
  if (Array.isArray(d.groups))
    d.groups = (d.groups as { name?: string; items?: string[] }[])
      .map((g) => ({ name: String(g.name ?? '').trim(), items: (g.items ?? []).map((x) => String(x).trim()).filter(Boolean) }))
      .filter((g) => g.name || g.items.length);
  return d as unknown as GameData;
}

export function GameForm({
  template,
  initial,
  saving,
  submitLabel,
  onSubmit,
  showSample = false,
  below,
}: {
  template: GameTemplate;
  initial: GameFormValue;
  saving: boolean;
  submitLabel: string;
  onSubmit: (v: GameFormValue) => Promise<void> | void;
  showSample?: boolean;
  /** Khối thêm dưới phần nội dung (vd giao luôn cho lớp khi tạo mới) */
  below?: ReactNode;
}) {
  const info = GAME_TEMPLATE_INFO[template];
  const Icon = TEMPLATE_ICON[template];
  const c = COLOR[info.color];
  const [v, setV] = useState<GameFormValue>(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const set = (patch: Partial<GameFormValue>) => setV((x) => ({ ...x, ...patch }));

  const check = (): GameData | null => {
    const data = compact(template, v.data);
    const errs = validateGameData(template, data);
    if (!v.title.trim()) errs.unshift('Nhập tên trò chơi');
    setErrors(errs);
    return errs.length ? null : data;
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên trò chơi" required className="sm:col-span-2">
            {(p) => <Input {...p} value={v.title} onChange={(e) => set({ title: e.target.value })} maxLength={200} placeholder="VD: Ôn tập Bài 2 — Thiết bị vào ra" />}
          </Field>
          <Field label="Lời dặn cho học sinh" className="sm:col-span-2">
            {(p) => <Textarea {...p} rows={2} value={v.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} placeholder="VD: Em hãy chơi ít nhất 2 lần, cố gắng đạt 8 điểm trở lên." />}
          </Field>
        </div>

        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[19px] font-semibold text-navy-900">Nội dung</h2>
            {showSample && (
              <Button variant="link" size="sm" className="ml-auto" onClick={() => set({ data: structuredClone(SAMPLE_DATA[template]) as GameData })}>
                <Wand2 aria-hidden className="size-3.5" /> Dùng nội dung mẫu Tin học
              </Button>
            )}
          </div>
          <GameEditor template={template} value={v.data} onChange={(data) => set({ data })} />
        </div>
        {below}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
        <div className={cn('rounded-sm border border-ivory-300 p-4', c.soft)}>
          <div className="flex items-center gap-3">
            <span className={cn('grid size-10 place-items-center rounded-xl text-white', c.bg)}>
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-serif text-[16px] font-semibold text-navy-900">{info.name}</p>
              <p className={cn('text-[12px] font-semibold', c.text)}>{info.pedagogy}</p>
            </div>
          </div>
          <p className="mt-3 text-[13px] leading-5 text-muted">{info.description}</p>
        </div>

        <div className="space-y-4 rounded-sm border border-ivory-300 bg-white p-4">
          <Field label="Số lượt chơi" hint="Trò chơi luyện tập nên để không giới hạn; điểm ghi nhận là lần cao nhất.">
            {(p) => (
              <Select {...p} value={v.maxAttempts} onChange={(e) => set({ maxAttempts: Number(e.target.value) })}>
                <option value={0}>Không giới hạn</option>
                {[1, 2, 3, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    Tối đa {n} lượt
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-navy-700" checked={v.showAnswers} onChange={(e) => set({ showAnswers: e.target.checked })} />
            <span>
              <span className="font-medium">Cho xem đáp án</span>
              <span className="block text-[12px] text-subtle">Hiện đúng/sai từng câu trong lúc chơi và sau khi nộp. Bỏ chọn nếu dùng làm bài kiểm tra.</span>
            </span>
          </label>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="rounded-sm border border-critical/30 bg-critical-soft px-4 py-3 text-[13px] text-critical">
            <p className="font-semibold">Cần sửa trước khi lưu:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-2">
          <Button variant="secondary" onClick={() => check() && setPreview(true)}>
            <Eye aria-hidden className="size-4" /> Chơi thử
          </Button>
          <Button
            loading={saving}
            onClick={async () => {
              const data = check();
              if (data) await onSubmit({ ...v, title: v.title.trim(), description: v.description.trim(), data });
            }}
          >
            <Save aria-hidden className="size-4" /> {submitLabel}
          </Button>
        </div>
      </aside>

      <Dialog open={preview} onClose={() => setPreview(false)} title="Chơi thử" description="Giáo viên chơi thử — kết quả không được lưu." size="lg">
        {preview && (
          <GameRunner
            title={v.title || info.name}
            description={v.description}
            template={template}
            data={compact(template, v.data)}
            showFeedback={v.showAnswers}
            grade={async (answers) => ({ ...gradeGame(template, compact(template, v.data), answers), showAnswers: true })}
          />
        )}
      </Dialog>
    </div>
  );
}
