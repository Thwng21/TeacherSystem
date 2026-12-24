'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Printer, ScanLine } from 'lucide-react';
import { OMR_CORNER_SIZE, OMR_CORNERS, OMR_EDGES, OMR_H, OMR_MARK_SIZE, OMR_ORIENT, OMR_R, OMR_W, omrNumbers, omrSheet, omrVersions, type OmrSheet } from '@teacheros/shared';
import { Button, buttonClass } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { useAssignment, useScans } from './api';

/** Một phiếu trả lời khổ A4. Chữ trong ô in xám nhạt để không lẫn với ô đã tô. */
export function OmrSheetSvg({ sheet, title, name, className, number, code, marks, children }: { sheet: OmrSheet; title: string; name?: string; className?: string; number?: string; code?: number | null; marks?: Set<string>; children?: ReactNode }) {
  const filled = new Set<string>(marks);
  [...(number ?? '')].forEach((d, c) => filled.add(`s${c}=${d}`));
  if (code) [...String(code).padStart(sheet.codeDigits, '0')].forEach((d, c) => filled.add(`c${c}=${d}`));
  const square = (p: { x: number; y: number }, s: number, k: string) => <rect key={k} x={p.x - s / 2} y={p.y - s / 2} width={s} height={s} fill="#000" />;
  const line = (label: string, value: string | undefined, y: number) => (
    <g key={label}>
      <text x={21} y={y} fontSize={4}>
        {label}
      </text>
      {value ? (
        <text x={46} y={y} fontSize={4.4} fontWeight={700}>
          {value}
        </text>
      ) : (
        <line x1={46} y1={y + 0.6} x2={122} y2={y + 0.6} stroke="#555" strokeWidth={0.2} strokeDasharray="0.6 0.8" />
      )}
    </g>
  );
  return (
    <svg viewBox={`0 0 ${OMR_W} ${OMR_H}`} role="img" aria-label={`Phiếu trả lời ${name ?? 'để trống tên'}`} className="block h-auto w-full bg-white" fontFamily="Arial, sans-serif" fill="#111">
      {OMR_CORNERS.map((c, i) => square(c, OMR_CORNER_SIZE, `c${i}`))}
      {square(OMR_ORIENT, OMR_MARK_SIZE, 'o')}
      {OMR_EDGES.map((c, i) => square(c, OMR_MARK_SIZE, `e${i}`))}
      <text x={OMR_W / 2} y={14} fontSize={5.4} fontWeight={700} textAnchor="middle">
        PHIẾU TRẢ LỜI
      </text>
      <text x={OMR_W / 2} y={21} fontSize={4} textAnchor="middle">
        {title.length > 70 ? `${title.slice(0, 68)}…` : title}
      </text>
      {line('Họ và tên', name, 36)}
      {line('Lớp', className, 46)}
      {line('Ngày kiểm tra', undefined, 56)}
      <g fontSize={3.3} fill="#333">
        <text x={21} y={68}>1. Dùng bút chì đen hoặc bút mực đậm, tô kín cả ô tròn.</text>
        <text x={21} y={73.5}>2. Muốn đổi đáp án: tẩy thật sạch ô cũ rồi tô ô mới.</text>
        <text x={21} y={79}>3. Không vẽ, không gạch lên các ô vuông đen ở mép giấy.</text>
        {sheet.codeDigits > 0 && !code && <text x={21} y={84.5}>4. Viết và tô đúng mã đề in trên đề thi.</text>}
      </g>
      {sheet.boxes.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#777" strokeWidth={0.2} />
      ))}
      {[...(number ?? '')].map((d, c) => (
        <text key={c} x={138 + c * 5.6} y={39.6} fontSize={4.2} fontWeight={700} textAnchor="middle">
          {d}
        </text>
      ))}
      {code &&
        [...String(code).padStart(sheet.codeDigits, '0')].map((d, c) => (
          <text key={c} x={170 + c * 5.6} y={39.6} fontSize={4.2} fontWeight={700} textAnchor="middle">
            {d}
          </text>
        ))}
      {sheet.texts.map((t, i) => (
        <text key={i} x={t.x} y={t.y} fontSize={t.size} fontWeight={t.bold ? 700 : 400} textAnchor={t.anchor ?? 'start'}>
          {t.text}
        </text>
      ))}
      {sheet.bubbles.map((b, i) =>
        filled.has(`${b.g}=${b.v}`) ? (
          <circle key={i} cx={b.x} cy={b.y} r={OMR_R} fill="#111" />
        ) : (
          <g key={i}>
            <circle cx={b.x} cy={b.y} r={OMR_R} fill="none" stroke="#888" strokeWidth={0.2} />
            <text x={b.x} y={b.y + 0.95} fontSize={2.7} textAnchor="middle" fill="#a3a3a3">
              {b.label}
            </text>
          </g>
        ),
      )}
      {children}
    </svg>
  );
}

const PRINT = `@media print {
  @page { size: A4 portrait; margin: 0; }
  body * { visibility: hidden; }
  .omr-print, .omr-print * { visibility: visible; }
  .omr-print { position: absolute; left: 0; top: 0; width: 210mm; display: block !important; }
  .omr-page { width: 210mm; height: 296.5mm; break-after: page; border: 0 !important; box-shadow: none !important; overflow: hidden; }
  .omr-page:last-child { break-after: auto; }
}`;

export function OmrPrintPage({ id }: { id: string }) {
  const q = useAssignment(id);
  const [classId, setClassId] = useState<string | null>(null);
  const cls = classId ?? q.data?.classes[0]?.id ?? null;
  const [who, setWho] = useState<'named' | 'blank'>('named');
  const [rotate, setRotate] = useState(false);
  const [copies, setCopies] = useState('1');
  const roster = useScans(id, cls);
  const sheet = useMemo(() => (q.data ? omrSheet(omrVersions(q.data.questions, q.data.paperLayout, q.data.id), q.data.paperLayout) : null), [q.data]);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data || !sheet) return <ListSkeleton rows={6} />;
  const a = q.data;
  const rows = roster.data?.rows ?? [];
  const numbers = omrNumbers(rows);
  const codes = sheet.map.map((m) => m.code).filter((c): c is number => c !== null);
  const n = Math.min(100, Math.max(1, Number(copies) || 1));
  const named = who === 'named' && rows.length > 0;
  const pages = named
    ? rows.map((r, i) => ({ key: r.studentId, name: r.fullName, number: numbers.get(r.studentId), code: rotate && codes.length ? codes[i % codes.length] : null }))
    : Array.from({ length: n }, (_, i) => ({ key: String(i), name: undefined, number: undefined, code: null }));
  const noNumber = rows.filter((r) => !numbers.has(r.studentId));
  const className = a.classes.find((c) => c.id === cls)?.name;

  return (
    <div>
      <style>{PRINT}</style>
      <PageHeader
        eyebrow={
          <Link href={`/teacher/assignments/${id}`} className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft aria-hidden className="size-3.5" /> {a.title}
          </Link>
        }
        title="In phiếu trả lời"
        description="Học sinh tô đáp án lên phiếu, thầy cô dùng camera điện thoại quét để chấm."
        actions={
          <>
            <Link href={`/teacher/assignments/${id}/scan`} className={buttonClass('secondary')}>
              <ScanLine aria-hidden className="size-4" /> Chấm bằng camera
            </Link>
            <Button disabled={!!sheet.error || (who === 'named' && roster.isPending && !!cls)} onClick={() => window.print()}>
              <Printer aria-hidden className="size-4" /> In {pages.length} phiếu
            </Button>
          </>
        }
      />
      {sheet.error ? (
        <EmptyState className="mt-6" title="Chưa tạo được phiếu cho đề này" description={sheet.error} />
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-4">
            <Field label="Loại phiếu">
              {(p) => (
                <Select {...p} value={who} onChange={(e) => setWho(e.target.value as 'named' | 'blank')}>
                  <option value="named">In sẵn tên từng học sinh</option>
                  <option value="blank">Phiếu trống</option>
                </Select>
              )}
            </Field>
            {a.classes.length > 0 ? (
              <Field label="Lớp">
                {(p) => (
                  <Select {...p} value={cls ?? ''} onChange={(e) => setClassId(e.target.value)}>
                    {a.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : (
              <p className="rounded-xs bg-warning-soft px-3 py-2 text-[13px] text-warning">Bài chưa giao cho lớp nào nên chỉ in được phiếu trống.</p>
            )}
            {!named && <Field label="Số bản">{(p) => <Input {...p} type="number" min={1} max={100} value={copies} onChange={(e) => setCopies(e.target.value)} />}</Field>}
            {named && codes.length > 1 && (
              <label className="flex gap-2 text-[13.5px]">
                <input type="checkbox" className="mt-0.5 size-4 accent-navy-700" checked={rotate} onChange={(e) => setRotate(e.target.checked)} />
                <span>
                  Tô sẵn mã đề luân phiên
                  <span className="block text-[12.5px] text-muted">Mỗi em được gán một mã ({codes.join(', ')}). Khi phát đề phải đưa đúng mã in trên phiếu.</span>
                </span>
              </label>
            )}
            <div className="space-y-2 rounded-sm border border-ivory-300 bg-white p-3 text-[13px] text-muted">
              <p>In khổ A4, tỉ lệ 100%, một mặt. Có thể photo lại từ phiếu trống.</p>
              {named && <p>Phiếu in sẵn tên đã tô sẵn số phiếu nên khi quét hệ thống tự biết của em nào.</p>}
              {named && noNumber.length > 0 && (
                <p className="text-warning">
                  {noNumber.map((r) => r.fullName).join(', ')}: mã học sinh trùng 4 số cuối hoặc không có số, khi quét thầy cô chọn tên bằng tay.
                </p>
              )}
              {sheet.manualIds.length > 0 && <p>{sheet.manualIds.length} câu không tô được trên phiếu (tự luận, điền khuyết hoặc đáp án không phải số). Học sinh làm ra giấy, thầy cô nhập điểm khi quét.</p>}
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-[13px] text-muted">Xem trước phiếu đầu tiên trong {pages.length} phiếu</p>
            {roster.isError && <ErrorState error={roster.error} onRetry={() => roster.refetch()} />}
            <div className="max-w-2xl rounded-sm border border-ivory-300 shadow-paper">
              <OmrSheetSvg sheet={sheet} title={a.title} name={pages[0]?.name} className={className} number={pages[0]?.number} code={pages[0]?.code} />
            </div>
          </div>
          <div className="omr-print hidden">
            {pages.map((p) => (
              <div key={p.key} className="omr-page">
                <OmrSheetSvg sheet={sheet} title={a.title} name={p.name} className={className} number={p.number} code={p.code} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
