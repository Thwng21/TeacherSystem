'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, TrendingDown, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { LEVEL_LABEL, type AttCode, type Describe, type Insight, type Level, type LevelCounts, type MarkStatus } from './api';

export const SKY = '#2f74b5';
export const LEAF = '#3f8a4f';
export const SUN = '#d9a12a';
export const CRITICAL = '#a23a33';
export const REF = '#8b93a1';
export const GRID = '#ece4d3';
export const AXIS = '#6b7586';

/** Số kiểu Việt Nam: dấu phẩy thập phân. */
export const fmt = (v: number | null | undefined, suffix = '', digits = 2) =>
  v === null || v === undefined ? '—' : `${String(Math.round(v * 10 ** digits) / 10 ** digits).replace('.', ',')}${suffix}`;

export const signed = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${fmt(v)}`);

// ───────────────────────── Khung ─────────────────────────

export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'sun' | 'sky' | 'leaf' | 'coral' | 'grape' | 'navy' }) {
  const bar = { sun: 'bg-sun-500', sky: 'bg-sky-600', leaf: 'bg-leaf-600', coral: 'bg-coral-600', grape: 'bg-grape-600', navy: 'bg-navy-800' }[tone ?? 'sky'];
  return (
    <div className="relative min-w-0 overflow-hidden rounded-sm border border-ivory-300 bg-white px-4 py-3">
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', bar)} />
      <p className="truncate text-[12.5px] text-muted">{label}</p>
      <p className="tabular mt-0.5 font-serif text-[26px] font-semibold leading-8 text-navy-900">{value}</p>
      {note && <p className="truncate text-[11.5px] text-subtle">{note}</p>}
    </div>
  );
}

export function Panel({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-sm border border-ivory-300 bg-white p-4 md:p-5', className)}>
      {/* Tiêu đề + chú thích xuống dòng được trên màn hình hẹp (không tràn ngang) */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="eyebrow min-w-0 !text-navy-800">{title}</h2>
        <span aria-hidden className="hidden h-px min-w-6 flex-1 bg-ivory-300 sm:block" />
        {aside && <div className="min-w-0 text-[12.5px] text-subtle max-sm:w-full">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-subtle">{children}</p>;
}

/** Tab ngang (cuộn ngang trên điện thoại). */
export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { key: T; label: string; icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; count?: number }[] }) {
  return (
    <div role="tablist" aria-label="Phần phân tích" className="flex gap-1 overflow-x-auto border-b border-ivory-300">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            '-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[14px] font-medium transition-colors',
            value === t.key ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          <t.icon aria-hidden className="size-4" /> {t.label}
          {t.count !== undefined && <span className="tabular rounded-full bg-ivory-200 px-1.5 text-[11.5px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── Nhận định ─────────────────────────

const INSIGHT_STYLE = {
  good: { icon: CheckCircle2, cls: 'border-leaf-600/30 bg-leaf-100/60', ic: 'text-leaf-600', label: 'Tích cực' },
  info: { icon: Info, cls: 'border-sky-600/25 bg-sky-100/50', ic: 'text-sky-600', label: 'Thông tin' },
  warning: { icon: AlertTriangle, cls: 'border-warning/30 bg-warning-soft', ic: 'text-warning', label: 'Lưu ý' },
  critical: { icon: OctagonAlert, cls: 'border-critical/30 bg-critical-soft', ic: 'text-critical', label: 'Cần xử lý' },
} as const;

/** Danh sách nhận định bằng lời — ưu tiên cần xử lý lên đầu. */
export function Insights({ items, title = 'Nhận định tự động' }: { items: Insight[]; title?: string }) {
  if (!items.length) return null;
  const order = { critical: 0, warning: 1, good: 2, info: 3 } as const;
  const sorted = [...items].sort((a, b) => order[a.tone] - order[b.tone]);
  return (
    <Panel title={title} aside={<span className="text-[12px] text-subtle">{items.length} điểm</span>}>
      <ul className="grid gap-2 md:grid-cols-2">
        {sorted.map((i, k) => {
          const s = INSIGHT_STYLE[i.tone];
          return (
            <li key={k} className={cn('flex min-w-0 gap-2.5 rounded-xs border px-3 py-2 text-[13.5px] leading-snug text-ink', s.cls)}>
              <s.icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', s.ic)} />
              <span className="min-w-0 break-words">
                <span className="sr-only">{s.label}: </span>
                {i.text}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ───────────────────────── Thống kê mô tả ─────────────────────────

/** Bảng chỉ số thống kê: TB, trung vị, độ lệch chuẩn, khoảng điểm, tứ phân vị, tỉ lệ đạt. */
export function DescribeGrid({ d }: { d: Describe }) {
  const cells: [string, string, string?][] = [
    ['Điểm trung bình', fmt(d.mean)],
    ['Trung vị', fmt(d.median), 'nửa lớp đạt từ mức này'],
    ['Độ lệch chuẩn', fmt(d.sd), d.sd === null ? undefined : d.sd >= 2 ? 'điểm phân tán mạnh' : d.sd >= 1.2 ? 'phân tán vừa' : 'khá đồng đều'],
    ['Cao nhất – thấp nhất', d.n ? `${fmt(d.max)} – ${fmt(d.min)}` : '—'],
    ['50% ở giữa', d.n ? `${fmt(d.q1)} – ${fmt(d.q3)}` : '—', 'tứ phân vị Q1 – Q3'],
    ['Đạt từ 5', fmt(d.passRate, '%', 1)],
    ['Từ 8 trở lên', fmt(d.goodRate, '%', 1)],
    ['Số điểm', String(d.n)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-ivory-300 bg-ivory-300 sm:grid-cols-4">
      {cells.map(([k, v, note]) => (
        <div key={k} className="min-w-0 bg-white px-3 py-2">
          <dt className="text-[11.5px] leading-tight text-subtle">{k}</dt>
          <dd className="tabular text-[17px] font-semibold text-navy-900">{v}</dd>
          {note && <dd className="text-[11px] leading-tight text-subtle">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

// ───────────────────────── Mức TT22 ─────────────────────────

export const LEVEL_COLOR: Record<Level, string> = { TOT: LEAF, KHA: SKY, DAT: SUN, CHUA_DAT: CRITICAL };

export function LevelBars({ levels }: { levels: LevelCounts }) {
  const keys: Level[] = ['TOT', 'KHA', 'DAT', 'CHUA_DAT'];
  const total = keys.reduce((t, k) => t + levels[k], 0);
  if (!total) return <Empty>Chưa có học sinh nào có điểm trung bình.</Empty>;
  const max = Math.max(...keys.map((k) => levels[k]));
  return (
    <div className="space-y-2.5">
      {keys.map((k) => (
        <div key={k} className="grid grid-cols-[72px_1fr_72px] items-center gap-3 text-[13px]">
          <span className={cn('font-medium', k === 'CHUA_DAT' ? 'text-critical' : 'text-ink')}>{LEVEL_LABEL[k]}</span>
          <span className="h-3 overflow-hidden rounded-full bg-ivory-200">
            <span className="block h-full rounded-full" style={{ width: `${max ? (levels[k] / max) * 100 : 0}%`, background: LEVEL_COLOR[k] }} />
          </span>
          <span className="tabular text-right text-muted">
            {levels[k]} <span className="text-[11.5px] text-subtle">({Math.round((levels[k] / total) * 100)}%)</span>
          </span>
        </div>
      ))}
      {levels.NONE > 0 && <p className="text-[12px] text-subtle">{levels.NONE} học sinh chưa có điểm.</p>}
    </div>
  );
}

/** Một thanh 100% chia theo mức (dùng trong bảng so sánh lớp). */
export function LevelStrip({ levels }: { levels: LevelCounts }) {
  const keys: Level[] = ['TOT', 'KHA', 'DAT', 'CHUA_DAT'];
  const total = keys.reduce((t, k) => t + levels[k], 0);
  if (!total) return <span className="text-[12px] text-subtle">—</span>;
  return (
    <span className="flex h-2.5 w-full min-w-[90px] gap-[2px] overflow-hidden rounded-full" aria-label={keys.map((k) => `${LEVEL_LABEL[k]} ${levels[k]}`).join(', ')}>
      {keys.map((k) =>
        levels[k] ? <span key={k} title={`${LEVEL_LABEL[k]}: ${levels[k]} em`} style={{ width: `${(levels[k] / total) * 100}%`, background: LEVEL_COLOR[k] }} /> : null,
      )}
    </span>
  );
}

export function LevelLegend() {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-muted">
      {(['TOT', 'KHA', 'DAT', 'CHUA_DAT'] as Level[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-full" style={{ background: LEVEL_COLOR[k] }} /> {LEVEL_LABEL[k]}
        </span>
      ))}
    </span>
  );
}

// ───────────────────────── Biểu đồ ─────────────────────────

export function ChartTip({ active, payload, label, unit }: { active?: boolean; payload?: { value: number; name?: string; color?: string; payload: Record<string, unknown> }[]; label?: string; unit: string }) {
  if (!active || !payload?.length) return null;
  const p0 = payload[0].payload;
  return (
    <div className="max-w-[260px] rounded-xs border border-ivory-300 bg-white px-3 py-2 text-[12.5px] shadow-paper">
      <p className="break-words font-medium text-ink">{String(p0.full ?? label)}</p>
      {payload.map((p, i) => (
        <p key={i} className="tabular flex items-center gap-1.5 text-muted">
          {payload.length > 1 && <span className="size-2 rounded-full" style={{ background: p.color }} />}
          {payload.length > 1 && p.name ? `${p.name}: ` : ''}
          {fmt(p.value)}
          {unit}
        </p>
      ))}
      {p0.extra ? <p className="text-[11.5px] text-subtle">{String(p0.extra)}</p> : null}
    </div>
  );
}

/** Phổ điểm 10 cột (0–1, 1–2 … 9–10); cột dưới 5 tô đỏ trầm. */
export function Histogram10({ bins, height = 'h-52', label = 'học sinh' }: { bins: number[]; height?: string; label?: string }) {
  const total = bins.reduce((t, b) => t + b, 0);
  if (!total) return <Empty>Chưa có điểm.</Empty>;
  const rows = bins.map((b, i) => ({ name: `${i}–${i + 1}`, full: `Từ ${i} đến ${i === 9 ? '10' : `dưới ${i + 1}`} điểm`, value: b, extra: `${Math.round((b / total) * 100)}% tổng số` }));
  return (
    <div>
      <div className={cn(height, 'w-full')} role="img" aria-label={`Phổ điểm: ${rows.map((r) => `${r.name}: ${r.value}`).join('; ')}`}>
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 11 }} interval={0} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 12 }} />
            <Tooltip cursor={{ fill: 'rgba(47,116,181,0.08)' }} content={<ChartTip unit={` ${label}`} />} />
            <Bar isAnimationActive={false} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={34}>
              {rows.map((_, i) => (
                <Cell key={i} fill={i < 5 ? CRITICAL : i < 8 ? SKY : LEAF} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm" style={{ background: CRITICAL }} /> dưới 5
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm" style={{ background: SKY }} /> 5 đến dưới 8
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm" style={{ background: LEAF }} /> từ 8
        </span>
      </p>
    </div>
  );
}

/** Thanh ngang đơn giản có nhãn số (0..max). */
export function HBar({ value, max, color = SKY, label }: { value: number | null; max: number; color?: string; label?: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2.5 min-w-[60px] flex-1 overflow-hidden rounded-full bg-ivory-200">
        <span className="block h-full rounded-full" style={{ width: `${value === null ? 0 : Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      </span>
      <span className="tabular w-12 shrink-0 text-right text-[12.5px] text-ink">{label ?? fmt(value)}</span>
    </span>
  );
}

export function Trend({ v }: { v: number | null }) {
  if (v === null) return <span className="text-subtle">—</span>;
  if (Math.abs(v) < 0.3) return <span className="tabular text-muted">{signed(v)}</span>;
  const Up = v > 0;
  return (
    <span className={cn('tabular inline-flex items-center gap-0.5 font-medium', Up ? 'text-leaf-600' : 'text-critical')}>
      {Up ? <TrendingUp aria-hidden className="size-3.5" /> : <TrendingDown aria-hidden className="size-3.5" />}
      {signed(v)}
    </span>
  );
}

export function Flags({ flags }: { flags: string[] }) {
  if (!flags.length) return <span className="text-[12px] text-subtle">Ổn định</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <Badge key={f} tone={f.startsWith('ĐTB') ? 'critical' : 'warning'}>
          <AlertTriangle aria-hidden className="size-3" />
          {f}
        </Badge>
      ))}
    </span>
  );
}

// ───────────────────────── Ô điểm / ô điểm danh ─────────────────────────

export function scoreCellClass(v: number | null) {
  if (v === null) return 'bg-white text-subtle';
  if (v >= 8) return 'bg-leaf-100 text-leaf-600';
  if (v >= 6.5) return 'bg-sky-100 text-sky-600';
  if (v >= 5) return 'bg-sun-100 text-warning';
  return 'bg-critical-soft text-critical';
}

export const STATUS_TEXT: Record<MarkStatus, string> = { GRADED: '', PENDING: 'Chờ chấm', ABSENT: 'Vắng', MISSING: 'Chưa nộp', NOT_DUE: 'Chưa hạn', NONE: '' };
export const STATUS_SHORT: Record<MarkStatus, string> = { GRADED: '', PENDING: 'chấm', ABSENT: 'vắng', MISSING: 'thiếu', NOT_DUE: '·', NONE: '' };

export const ATT_STYLE: Record<AttCode, { label: string; short: string; cls: string }> = {
  P: { label: 'Có mặt', short: '', cls: 'bg-leaf-100' },
  L: { label: 'Đi muộn', short: 'M', cls: 'bg-sun-100 text-warning' },
  E: { label: 'Vắng có phép', short: 'P', cls: 'bg-sky-100 text-sky-600' },
  U: { label: 'Vắng không phép', short: 'K', cls: 'bg-critical text-white' },
  O: { label: 'Khác', short: '?', cls: 'bg-ivory-200 text-muted' },
};

export function AttLegend() {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-muted">
      {(['P', 'L', 'E', 'U'] as AttCode[]).map((c) => (
        <span key={c} className="inline-flex items-center gap-1">
          <span className={cn('inline-flex size-4 items-center justify-center rounded-[3px] text-[10px] font-semibold', ATT_STYLE[c].cls)}>{ATT_STYLE[c].short}</span>
          {ATT_STYLE[c].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1">
        <span className="size-4 rounded-[3px] border border-ivory-300 bg-white" /> Chưa điểm danh
      </span>
    </span>
  );
}

export function BackButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick}>
      ← {children}
    </Button>
  );
}
