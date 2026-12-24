'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Camera, CameraOff, Check, ImageUp, ListChecks, Presentation, Printer, ScanLine, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  gradeSheet,
  omrAnswers,
  omrCode,
  omrNumbers,
  omrSheet,
  omrVersions,
  rgbaToGray,
  scaleScore,
  scanOmr,
  searchStudents,
  totalRawPoints,
  type AnswerSheet,
  type OmrRead,
  type OmrSheet,
} from '@teacheros/shared';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, SectionRule } from '@/components/ui/page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import type { AssignmentDetail } from '@/types/assessment';
import { AnswerEdit } from './answer-edit';
import { useAssignment, useSaveScans, useScans, type ScanRow, type ScanRowInput } from './api';
import { A4_RATIO, cameraError, FrameOverlay, frameRect } from './scan-frame';
import { ClassPills, errMsg, fmtScore, scoreTone } from './shared-ui';
import { DrawBoard, type BoardPage } from './draw-board';
import { StudentPicker, StudentSearchBox } from './student-picker';
import { examPage, photoPage, studentPages } from './teach-pages';

const MAX_SIDE = 1400;

interface Entry {
  key: number;
  studentId: string;
  code: number | null;
  /** Mã đề đọc được có trong bài không */
  codeKnown: boolean;
  marks: Record<string, number[]>;
  doubtful: string[];
  answers: AnswerSheet;
  review: Record<string, string>;
  /** Ảnh phiếu đã thu nhỏ (chỉ nằm trong bộ nhớ trình duyệt) */
  image: string;
  number: string;
  /** Em chọn sẵn khác với số phiếu đã tô: tên em theo số phiếu */
  clash: string;
}

let seq = 0;

function drawScaled(src: CanvasImageSource, w: number, h: number, canvas: HTMLCanvasElement) {
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return ctx;
}

/** Khoanh xanh ô đúng, đỏ ô sai, vòng đứt nét ở đáp án đúng mà học sinh bỏ qua. */
function annotate(canvas: HTMLCanvasElement, sheet: OmrSheet, read: OmrRead, code: number | null) {
  const ctx = canvas.getContext('2d')!;
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  const r = Math.max(5, Math.hypot(read.at(103, 150).x - read.at(100, 150).x, read.at(103, 150).y - read.at(100, 150).y));
  ctx.lineWidth = Math.max(2, r / 3.5);
  for (const b of sheet.bubbles) {
    const slot = Number(/^[qt](\d+)/.exec(b.g)?.[1] ?? -1);
    if (slot < 0) continue;
    const q = m.questions.find((x) => x.id === m.ids[slot]);
    if (!q) continue;
    const on = read.marks[b.g]?.includes(b.v) ?? false;
    let right = false;
    if (q.type === 'SINGLE_CHOICE') right = q.answer === b.v;
    else if (q.type === 'MULTIPLE_CHOICE') right = q.answers.includes(b.v);
    else if (q.type === 'TRUE_FALSE') right = q.statements[Number(b.g.split('.')[1])]?.answer === (b.v === 1);
    if (!on && !right) continue;
    const p = read.at(b.x, b.y);
    ctx.strokeStyle = on ? (right ? '#15803d' : '#dc2626') : '#15803d';
    ctx.setLineDash(on ? [] : [r / 2, r / 2.5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = ok ? 880 : 330;
    g.gain.value = 0.08;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.12);
    o.onended = () => void ctx.close();
  } catch {
    /* thiết bị không cho phát âm thanh */
  }
  navigator.vibrate?.(ok ? 60 : [60, 60, 60]);
}

function Review({
  entry,
  a,
  sheet,
  rows,
  saving,
  onSave,
  onSkip,
  onTeach,
}: {
  entry: Entry;
  a: AssignmentDetail;
  sheet: OmrSheet;
  rows: ScanRow[];
  saving: boolean;
  onSave: (r: ScanRowInput) => void;
  onSkip: () => void;
  onTeach: (p: BoardPage[]) => void;
}) {
  const [studentId, setStudentId] = useState(entry.studentId);
  const [code, setCode] = useState<number | null>(entry.code);
  const [answers, setAnswers] = useState<AnswerSheet>(entry.answers);
  const [review, setReview] = useState(entry.review);
  const row = rows.find((r) => r.studentId === studentId);
  const m = sheet.map.find((x) => x.code === code) ?? sheet.map[0];
  const manualQs = sheet.manualIds.flatMap((id) => m.questions.filter((q) => q.id === id));
  const [manual, setManual] = useState<Record<string, string>>({});
  const manualOf = (qid: string) => manual[qid] ?? (row?.scan?.items[qid]?.manual?.toString().replace('.', ',') ?? '');
  const parsed = Object.fromEntries(
    manualQs.map((q) => {
      const t = manualOf(q.id).trim().replace(',', '.');
      const v = Number(t);
      return [q.id, t === '' ? null : Number.isFinite(v) && v >= 0 && v <= q.points ? v : NaN];
    }),
  );
  const bad = Object.values(parsed).some((v) => Number.isNaN(v));
  const grade = gradeSheet(m.questions, answers);
  // Câu điền khuyết… không tô được: chưa nhập điểm tay thì coi như chưa chấm
  const auto = m.ids.reduce((t, id) => t + (grade.items[id].auto ?? 0), 0);
  const extra = Object.values(parsed).reduce<number>((t, v) => t + (v || 0), 0);
  const score = scaleScore(auto + extra, totalRawPoints(m.questions), a.totalPoints);
  const waiting = manualQs.filter((q) => parsed[q.id] === null).length;
  const issues = m.ids.map((id, i) => ({ id, no: sheet.slots[i].no })).filter((x) => review[x.id]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={entry.image} alt="Ảnh phiếu đã quét" className="max-h-[34vh] w-full rounded-sm border border-ivory-300 bg-ivory-100 object-contain lg:max-h-[70vh]" />
        <p className="mt-1.5 text-[12.5px] text-muted">Vòng xanh: tô đúng. Vòng đỏ: tô sai. Nét đứt: đáp án đúng học sinh không tô.</p>
        <Button size="sm" variant="secondary" className="mt-2" onClick={() => onTeach([photoPage(entry.image, `${a.id}:q${entry.key}`, row?.fullName ?? ''), examPage(a, a.paperLayout, { code: m.code, questions: m.questions })])}>
          <Presentation aria-hidden className="size-4" /> Chiếu và vẽ giảng bài
        </Button>
      </div>
      <div className="min-w-0 space-y-4">
        <div className="flex items-end justify-between gap-3">
          <p className="text-[15px]">
            Đúng <b className="tabular text-[20px] text-positive">{m.ids.filter((id) => grade.items[id].correct).length}</b>/{m.ids.length} câu
          </p>
          <p className={cn('tabular font-serif text-[34px] font-bold leading-none', scoreTone(score, a.totalPoints))}>
            {fmtScore(score)}
            <span className="text-[16px] text-subtle">/{a.totalPoints}</span>
          </p>
        </div>
        {entry.clash && studentId === entry.studentId && (
          <p className="rounded-xs bg-warning-soft px-3 py-2 text-[13px] text-warning">
            Số phiếu {entry.number} là của {entry.clash}, khác với học sinh đã chọn. Kiểm tra lại trước khi lưu.
          </p>
        )}
        <div className={cn('grid gap-3', sheet.codeDigits > 0 && 'sm:grid-cols-2')}>
          <StudentPicker rows={rows} value={studentId} onChange={setStudentId} error={!studentId ? `Không nhận ra số phiếu ${entry.number}, hãy tìm theo mã hoặc tên` : undefined} />
          {sheet.codeDigits > 0 && (
            <Field label="Mã đề" error={!entry.codeKnown && code === entry.code ? 'Không đọc được mã đề, hãy chọn đúng mã' : undefined}>
              {(p) => (
                <Select
                  {...p}
                  value={code ?? ''}
                  onChange={(e) => {
                    const c = Number(e.target.value);
                    const next = omrAnswers(sheet, entry.marks, c, entry.doubtful);
                    setCode(c);
                    setAnswers(next.answers);
                    setReview(next.review);
                  }}
                >
                  {!entry.codeKnown && <option value="">Chọn mã</option>}
                  {sheet.map.map((x) => (
                    <option key={x.code} value={x.code!}>
                      {x.code}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
        {row && row.score !== null && (
          <p className="rounded-xs bg-warning-soft px-3 py-2 text-[13px] text-warning">
            {row.fullName} đang có điểm {fmtScore(row.score)}
            {row.scan ? ' từ lần quét trước' : ' nhập tay'}. Lưu phiếu này sẽ thay điểm đó{row.published ? ' và học sinh thấy ngay vì bài đã trả' : ''}.
          </p>
        )}
        {issues.length > 0 && (
          <div className="rounded-xs bg-warning-soft px-3 py-2 text-[13px] text-warning">
            <p className="flex items-center gap-1.5 font-semibold">
              <TriangleAlert aria-hidden className="size-4" /> {issues.length} câu cần nhìn lại
            </p>
            <ul className="mt-1 space-y-0.5">
              {issues.map((x) => (
                <li key={x.id}>
                  Câu {x.no}: {review[x.id]}
                </li>
              ))}
            </ul>
          </div>
        )}
        {manualQs.length > 0 && (
          <fieldset className="rounded-sm border border-ivory-300 bg-white p-3">
            <legend className="px-1 text-[13px] font-medium">Điểm câu chấm tay</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {manualQs.map((q) => (
                <label key={q.id} className="text-[12.5px] text-muted">
                  <span className="line-clamp-1">{q.prompt || 'Câu điền khuyết'}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <Input inputMode="decimal" className="!h-9 max-w-24" aria-invalid={Number.isNaN(parsed[q.id])} value={manualOf(q.id)} onChange={(e) => setManual({ ...manual, [q.id]: e.target.value })} />/ {fmtScore(q.points)}
                  </span>
                </label>
              ))}
            </div>
            {waiting > 0 && <p className="mt-2 text-[12.5px] text-muted">Để trống thì bài được lưu ở trạng thái chờ chấm, chưa có điểm tổng.</p>}
          </fieldset>
        )}
        <details open={issues.length > 0}>
          <summary className="cursor-pointer text-[13.5px] font-medium text-navy-900">Xem và sửa từng câu</summary>
          <ul className="mt-2 max-h-72 divide-y divide-ivory-200 overflow-y-auto rounded-sm border border-ivory-300 bg-white">
            {m.ids.map((id, i) => {
              const q = m.questions.find((x) => x.id === id)!;
              const g = grade.items[id];
              return (
                <li key={id} className={cn('flex items-center gap-3 px-3 py-2', review[id] && 'bg-warning-soft/60')}>
                  <span className="tabular w-7 shrink-0 text-right text-[13px] font-semibold">{sheet.slots[i].no}</span>
                  <div className="min-w-0 flex-1">
                    <AnswerEdit
                      q={q}
                      value={answers[id]}
                      onChange={(v) => {
                        setAnswers({ ...answers, [id]: v });
                        setReview((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== id)));
                      }}
                    />
                  </div>
                  <span className={cn('tabular shrink-0 text-[12.5px] font-semibold', g.correct ? 'text-positive' : g.auto ? 'text-warning' : 'text-critical')}>
                    {fmtScore(g.auto)}/{fmtScore(q.points)}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
        <div className="sticky -bottom-5 flex flex-wrap gap-2 bg-ivory-50 py-3">
          <Button
            loading={saving}
            disabled={!studentId || bad || (sheet.codeDigits > 0 && !sheet.map.some((x) => x.code === code))}
            onClick={() => onSave({ studentId, code: m.code, answers, manual: Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== null)) as Record<string, number> })}
          >
            <Check aria-hidden className="size-4" /> Lưu điểm và quét tiếp
          </Button>
          <Button variant="ghost" disabled={saving} onClick={onSkip}>
            Bỏ phiếu này
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Cả lớp: ai đã có điểm, tìm nhanh theo mã học sinh. */
function RosterPanel({ a, rows, className, onTeach }: { a: AssignmentDetail; rows: ScanRow[]; className: string; onTeach: (r: ScanRow) => void }) {
  const [find, setFind] = useState('');
  const done = rows.filter((r) => r.score !== null).length;
  const shown = searchStudents(rows, find);
  return (
    <section className="min-w-0">
      <SectionRule title={`Lớp ${className}`} aside={`${done}/${rows.length} có điểm`} />
      <div aria-hidden className="mb-3 h-2 overflow-hidden rounded-full bg-ivory-200">
        <div className="h-full bg-leaf-600 transition-[width]" style={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
      </div>
      <StudentSearchBox value={find} onChange={setFind} className="mb-3" />
      <ul className="max-h-[70vh] divide-y divide-ivory-200 overflow-y-auto rounded-sm border border-ivory-300 bg-white">
        {shown.map((r) => (
          <li key={r.studentId} className="flex items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px]">{r.fullName}</span>
              <span className="tabular block truncate text-[12px] text-subtle">
                {r.studentCode} · {r.scan ? `Chấm bằng camera${r.scan.code ? `, mã ${r.scan.code}` : ''}` : r.absent ? 'Vắng' : r.score !== null ? 'Điểm nhập tay' : 'Chưa chấm'}
              </span>
            </span>
            {r.scan?.pending ? <Badge tone="warning">Chờ chấm tay</Badge> : <b className={cn('tabular font-serif text-[19px]', scoreTone(r.score, a.totalPoints))}>{fmtScore(r.score)}</b>}
            {r.scan && (
              <Button size="sm" variant="ghost" className="px-2" aria-label={`Chiếu bài của ${r.fullName}`} title="Chiếu bài và vẽ giảng" onClick={() => onTeach(r)}>
                <Presentation aria-hidden className="size-4" />
              </Button>
            )}
          </li>
        ))}
        {!shown.length && <li className="px-3 py-4 text-[13.5px] text-muted">Không có học sinh nào khớp</li>}
      </ul>
    </section>
  );
}

function Scanner({ a, classId, sheet, rows, onTeach, onPhoto }: { a: AssignmentDetail; classId: string; sheet: OmrSheet; rows: ScanRow[]; onTeach: (p: BoardPage[]) => void; onPhoto: (studentId: string, image: string) => void }) {
  const save = useSaveScans(a.id, classId);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const files = useRef<HTMLInputElement>(null);
  const [on, setOn] = useState(false);
  const [hint, setHint] = useState('');
  const [found, setFound] = useState(false);
  const [size, setSize] = useState({ w: 4, h: 3 });
  const [auto, setAuto] = useState(true);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [last, setLast] = useState<{ name: string; score: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState('');
  // Chỉ áp dụng cho một phiếu kế tiếp, kể cả khi tải nhiều ảnh một lúc
  const targetRef = useRef('');
  const aim = useCallback((id: string) => {
    targetRef.current = id;
    setTarget(id);
  }, []);
  const numbers = useMemo(() => new Map([...omrNumbers(rows)].map(([id, n]) => [n, id])), [rows]);

  const store = useCallback(
    async (r: ScanRowInput) => {
      const res = await save.mutateAsync([r]);
      const x = res.rows.find((y) => y.studentId === r.studentId)!;
      setLast({ name: x.fullName, score: x.score });
      return x;
    },
    [save],
  );

  /** Một phiếu đã đọc được: rõ ràng thì lưu luôn, còn nghi vấn thì đưa vào hàng chờ xem lại. */
  const accept = useCallback(
    async (read: OmrRead, cv: HTMLCanvasElement) => {
      const found = omrCode(sheet, read.code);
      const code = found === undefined ? (sheet.map.length === 1 ? sheet.map[0].code : null) : found;
      const codeKnown = found !== undefined || sheet.map.length === 1;
      const bySheet = numbers.get(read.number) ?? '';
      const studentId = targetRef.current || bySheet;
      const clash = bySheet && bySheet !== studentId ? (rows.find((r) => r.studentId === bySheet)?.fullName ?? '') : '';
      aim('');
      const { answers, review } = omrAnswers(sheet, read.marks, code, read.doubtful);
      const row = rows.find((r) => r.studentId === studentId);
      const clear = !!studentId && !clash && codeKnown && !Object.keys(review).length && !sheet.manualIds.length && row?.score === null;
      if (codeKnown) annotate(cv, sheet, read, code);
      const image = cv.toDataURL('image/jpeg', 0.72);
      if (auto && clear) {
        try {
          const x = await store({ studentId, code, answers });
          onPhoto(studentId, image);
          beep(true);
          const m = sheet.map.find((y) => y.code === code) ?? sheet.map[0];
          const g = gradeSheet(m.questions, answers);
          toast.success(`${x.fullName}: đúng ${m.ids.filter((id) => g.items[id].correct).length}/${m.ids.length} câu, ${fmtScore(x.score)} điểm`);
          return;
        } catch (e) {
          toast.error(errMsg(e, 'Không lưu được, phiếu được giữ lại để lưu sau'));
        }
      }
      beep(false);
      setQueue((q) => [...q, { key: ++seq, studentId, code, codeKnown, marks: read.marks, doubtful: read.doubtful, answers, review, image, number: read.number, clash }]);
    },
    [aim, auto, numbers, onPhoto, rows, sheet, store],
  );

  // Vòng quét chỉ khởi động lại khi bật/tắt camera; hàm nhận phiếu luôn là bản mới nhất
  const acceptRef = useRef(accept);
  useEffect(() => {
    acceptRef.current = accept;
  }, [accept]);
  const paused = queue.length > 0 || busy;
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!on) return;
    let stop = false;
    let previous = '';
    let done = '';
    let missing = 0;
    canvas.current ??= document.createElement('canvas');
    const cv = canvas.current;
    const tick = async () => {
      if (stop) return;
      const v = video.current;
      if (v && v.videoWidth && !pausedRef.current) {
        const ctx = drawScaled(v, v.videoWidth, v.videoHeight, cv);
        const read = scanOmr(rgbaToGray(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height), sheet);
        setFound(read.ok);
        if (!read.ok) {
          previous = '';
          if (++missing > 4) done = '';
          setHint(done ? 'Đã ghi nhận. Đưa phiếu tiếp theo vào khung.' : read.reason);
        } else {
          missing = 0;
          const sign = `${read.number}|${read.code}|${JSON.stringify(read.marks)}`;
          if (sign === done) setHint('Đã ghi nhận. Đưa phiếu tiếp theo vào khung.');
          else if (sign !== previous) {
            // Hai khung hình liên tiếp đọc giống nhau mới nhận: tránh ảnh nhòe khi đang di chuyển
            previous = sign;
            setHint('Đã thấy phiếu, giữ yên…');
          } else {
            done = sign;
            previous = '';
            await acceptRef.current(read, cv);
          }
        }
      }
      if (!stop) timer = setTimeout(tick, 220);
    };
    let timer = setTimeout(tick, 300);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [on, sheet]);

  const close = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOn(false);
  }, []);
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), []);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return toast.error('Trình duyệt này không mở được camera. Hãy dùng nút tải ảnh phiếu.');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
      stream.current = s;
      setHint('Canh tờ phiếu vừa khung chữ nhật');
      setOn(true);
      requestAnimationFrame(() => {
        if (!video.current) return;
        video.current.srcObject = s;
        void video.current.play().catch(() => {});
      });
    } catch (e) {
      toast.error(cameraError(e));
    }
  };

  const readFiles = async (list: File[]) => {
    setBusy(true);
    const failed: string[] = [];
    for (const f of list.slice(0, 60)) {
      try {
        const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
        const cv = document.createElement('canvas');
        const ctx = drawScaled(bmp, bmp.width, bmp.height, cv);
        bmp.close();
        const read = scanOmr(rgbaToGray(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height), sheet);
        if (read.ok) await acceptRef.current(read, cv);
        else failed.push(`${f.name}: ${read.reason}`);
      } catch {
        failed.push(`${f.name}: không mở được ảnh`);
      }
    }
    setBusy(false);
    if (failed.length) toast.error(`${failed.length} ảnh chưa đọc được`, { description: failed.slice(0, 4).join('\n'), duration: 10_000 });
  };

  const entry = queue[0];
  return (
    <div>
      <section className="min-w-0">
        <div className="mb-4">
          <StudentPicker rows={rows} value={target} onChange={aim} label="Chấm cho học sinh (bỏ trống nếu trên phiếu đã tô số phiếu)" />
        </div>
        <div className="relative overflow-hidden rounded-sm bg-navy-950">
          <div className={cn('relative mx-auto', !on && 'hidden')} style={{ width: `min(100%, ${(70 * size.w) / size.h}dvh)`, aspectRatio: `${size.w} / ${size.h}` }}>
            <video ref={video} playsInline muted className="size-full" onLoadedMetadata={(e) => setSize({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} />
            <FrameOverlay rect={frameRect(size.w, size.h, A4_RATIO)} vw={size.w} vh={size.h} sides={[found, found, found, found]} />
          </div>
          {on ? (
            <>
              <p role="status" className="absolute inset-x-3 bottom-3 rounded-xs bg-navy-950/85 px-3 py-2 text-center text-[14px] font-medium text-ivory-50">
                {paused ? 'Đang chờ thầy cô xem lại phiếu' : hint}
              </p>
            </>
          ) : (
            <div className="flex min-h-72 flex-col items-center justify-center gap-4 px-6 py-12 text-center text-ivory-50">
              <ScanLine aria-hidden className="size-12 text-sun-500" />
              <p className="max-w-md text-[15px] text-ivory-50/85">Canh tờ phiếu vào khung chữ nhật, đủ sáng, thấy rõ cả bốn ô đen ở góc. Máy tự nhận phiếu, không cần bấm chụp.</p>
              <Button className="!bg-sun-500 !text-navy-950 hover:!bg-sun-100" onClick={start}>
                <Camera aria-hidden className="size-4" /> Mở camera
              </Button>
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {on && (
            <Button size="sm" variant="secondary" onClick={close}>
              <CameraOff aria-hidden className="size-4" /> Tắt camera
            </Button>
          )}
          <Button size="sm" variant="secondary" loading={busy} onClick={() => files.current?.click()}>
            <ImageUp aria-hidden className="size-4" /> Tải ảnh phiếu
          </Button>
          <input
            ref={files}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const l = [...(e.target.files ?? [])];
              e.target.value = '';
              if (l.length) void readFiles(l);
            }}
          />
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="checkbox" className="size-4 accent-navy-700" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Tự lưu phiếu đọc rõ
          </label>
          {last && (
            <span aria-live="polite" className="ml-auto text-[13.5px]">
              Vừa lưu <b>{last.name}</b>
              {last.score === null ? ', chờ điểm chấm tay' : `: ${fmtScore(last.score)} điểm`}
            </span>
          )}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">
          Ảnh được xử lý ngay trên máy này và không gửi lên máy chủ; chỉ câu trả lời được lưu.
          {sheet.manualIds.length > 0 && ` Đề có ${sheet.manualIds.length} câu chấm tay nên mỗi phiếu đều mở ra để nhập điểm.`}
        </p>
      </section>

      <Dialog open={!!entry} onClose={() => {}} dismissible={false} size="xl" title="Xem lại phiếu" description={queue.length > 1 ? `Còn ${queue.length} phiếu đang chờ xem lại` : undefined}>
        {entry && (
          <Review
            key={entry.key}
            entry={entry}
            a={a}
            sheet={sheet}
            rows={rows}
            saving={save.isPending}
            onTeach={onTeach}
            onSkip={() => setQueue((q) => q.slice(1))}
            onSave={async (r) => {
              try {
                const x = await store(r);
                onPhoto(r.studentId, entry.image);
                toast.success(x.score === null ? `Đã lưu phiếu của ${x.fullName}, chờ điểm chấm tay` : `${x.fullName}: ${fmtScore(x.score)} điểm`);
                setQueue((q) => q.slice(1));
              } catch (e) {
                toast.error(errMsg(e, 'Không lưu được phiếu'));
              }
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

export function OmrScanPage({ id }: { id: string }) {
  const q = useAssignment(id);
  const [classId, setClassId] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardPage[] | null>(null);
  // Ảnh phiếu đã lưu trong phiên này, chỉ ở bộ nhớ trình duyệt; giữ 60 tấm gần nhất cho nhẹ máy
  const photos = useRef(new Map<string, string>());
  const keepPhoto = useCallback((studentId: string, image: string) => {
    const m = photos.current;
    m.delete(studentId);
    m.set(studentId, image);
    if (m.size > 60) m.delete(m.keys().next().value!);
  }, []);
  const cls = classId ?? q.data?.classes[0]?.id ?? null;
  const scans = useScans(id, cls);
  const sheet = useMemo(() => (q.data ? omrSheet(omrVersions(q.data.questions, q.data.paperLayout, q.data.id), q.data.paperLayout) : null), [q.data]);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data || !sheet) return <ListSkeleton rows={6} />;
  const a = q.data;
  const problem =
    a.mode !== 'PAPER'
      ? { title: 'Bài này không cần chấm bằng camera', text: 'Chỉ bài kiểm tra trên giấy mới chấm từ ảnh. Bài làm trên máy đã được chấm tự động.', tab: null, link: '' }
      : !a.questions.length
        ? { title: 'Bài chưa có đề và đáp án', text: 'Máy chấm theo đáp án của đề. Hãy nhập câu hỏi kèm đáp án đúng, hoặc nhập đề từ tệp Word, rồi quay lại đây.', tab: 'questions', link: 'Nhập đề và đáp án' }
        : !a.classes.length
          ? { title: 'Bài chưa giao cho lớp nào', text: 'Hãy giao bài cho lớp để có danh sách học sinh nhận điểm.', tab: 'assign', link: 'Giao cho lớp' }
          : sheet.error
            ? { title: 'Đề này không dùng được phiếu tô', text: sheet.error, tab: 'questions', link: 'Xem câu hỏi' }
            : null;
  return (
    <div>
      <PageHeader
        eyebrow={
          <Link href={`/teacher/assignments/${id}`} className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft aria-hidden className="size-3.5" /> {a.title}
          </Link>
        }
        title="Chấm trắc nghiệm bằng camera"
        actions={
          !problem && (
            <>
            <Button variant="secondary" onClick={() => setBoard([examPage(a, a.paperLayout)])}>
              <Presentation aria-hidden className="size-4" /> Chiếu đề
            </Button>
            <Link href={`/teacher/assignments/${id}/sheet`} className={buttonClass('secondary')}>
              <Printer aria-hidden className="size-4" /> In phiếu trả lời
            </Link>
            </>
          )
        }
      />
      {problem ? (
        <EmptyState
          className="mt-6"
          icon={<ScanLine aria-hidden />}
          title={problem.title}
          description={problem.text}
          action={
            problem.tab && (
              <Link href={`/teacher/assignments/${id}?tab=${problem.tab}`} className={buttonClass('primary')}>
                <ListChecks aria-hidden className="size-4" /> {problem.link}
              </Link>
            )
          }
        />
      ) : (
        <div className="mt-6 space-y-5">
          {a.classes.length > 1 && <ClassPills classes={a.classes} value={cls} onChange={setClassId} />}
          {scans.isError ? (
            <ErrorState error={scans.error} onRetry={() => scans.refetch()} />
          ) : scans.isPending ? (
            <ListSkeleton rows={6} />
          ) : (
            <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
              <Scanner key={cls} a={a} classId={cls!} sheet={sheet} rows={scans.data.rows} onTeach={setBoard} onPhoto={keepPhoto} />
              <RosterPanel
                a={a}
                rows={scans.data.rows}
                className={scans.data.class.name}
                onTeach={(r) => setBoard(studentPages(a, sheet, r, scans.data.class.name, omrNumbers(scans.data.rows).get(r.studentId), photos.current.get(r.studentId)))}
              />
            </div>
          )}
        </div>
      )}
      {board && <DrawBoard pages={board} title="Bảng giảng bài" fileTitle={a.title} onClose={() => setBoard(null)} />}
    </div>
  );
}
