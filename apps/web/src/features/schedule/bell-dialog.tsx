'use client';

import { useEffect, useState } from 'react';
import { Clock, Moon, Plus, Sun, Sunset, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { autoTimes, BELL_PRESETS, MAX_PERIODS, MAX_SESSIONS, presetSchedule, validateBellSchedule, type BellSchedule } from '@teacheros/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useBellSchedule, useSaveBellSchedule } from './api';

type Time = { start: string; end: string };
interface DraftSession {
  label: string;
  times: Time[];
}
interface Draft {
  preset: string;
  unit: string;
  sessions: DraftSession[];
}

const ICONS = [Sun, Sunset, Moon, Clock];
const TINTS = ['bg-sun-100 text-amber-600', 'bg-coral-100 text-coral-600', 'bg-brand-100 text-brand-700', 'bg-cyan-100 text-cyan-500'];
const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

function toDraft(s: BellSchedule): Draft {
  let i = 0;
  return {
    preset: s.preset,
    unit: s.unit,
    sessions: s.sessions.map((x) => {
      const times = s.times.slice(i, i + x.count).map((t) => ({ ...t }));
      i += x.count;
      return { label: x.label, times };
    }),
  };
}

function fromDraft(d: Draft): BellSchedule {
  return {
    preset: d.preset,
    unit: d.unit.trim() || 'Tiết',
    sessions: d.sessions.map((s) => ({ label: s.label.trim(), count: s.times.length })),
    times: d.sessions.flatMap((s) => s.times),
  };
}

/** Thêm / bớt tiết ở cuối buổi: tiết thêm nối tiếp tiết cuối, cùng độ dài, nghỉ 5 phút. */
function resize(times: Time[], count: number, fallbackStart: string): Time[] {
  if (count <= times.length) return times.slice(0, count);
  const last = times[times.length - 1];
  const len = last && HM.test(last.start) && HM.test(last.end) ? Math.max(10, toMin(last.end) - toMin(last.start)) : 45;
  const start = last && HM.test(last.end) ? toHm(Math.min(toMin(last.end) + 5, 23 * 60)) : fallbackStart;
  return [...times, ...autoTimes(start, count - times.length, len, 5)];
}

/**
 * Khung giờ thời khóa biểu của thầy cô: chọn mẫu (THCS/THPT, có buổi tối, giảng viên ĐH, trung tâm theo ca)
 * rồi sửa tự do tên buổi, số tiết, giờ từng tiết. Tiết đã xếp giữ nguyên giờ đã lưu.
 */
export function BellScheduleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const current = useBellSchedule();
  const save = useSaveBellSchedule();
  const [d, setD] = useState<Draft>(() => toDraft(current));
  const [auto, setAuto] = useState<{ start: string; len: number; gap: number }[]>([]);

  useEffect(() => {
    if (!open) return;
    const dr = toDraft(current);
    setD(dr);
    setAuto(dr.sessions.map((s) => guessAuto(s.times)));
    // Chỉ nạp lại khi mở hộp thoại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const total = d.sessions.reduce((n, s) => n + s.times.length, 0);
  const errors = validateBellSchedule(fromDraft(d));

  const edit = (fn: (x: Draft) => void) =>
    setD((prev) => {
      const x = structuredClone(prev);
      fn(x);
      x.preset = 'custom';
      return x;
    });

  const applyPreset = (key: string) => {
    const dr = toDraft(presetSchedule(key));
    setD(dr);
    setAuto(dr.sessions.map((s) => guessAuto(s.times)));
  };

  const addSession = (label: string, start: string, count: number, len: number) => {
    edit((x) => {
      x.sessions.push({ label, times: autoTimes(start, count, len, 5) });
    });
    setAuto((a) => [...a, { start, len, gap: 5 }]);
  };

  const hasEvening = d.sessions.some((s) => /tối/i.test(s.label));
  const lastLen = (() => {
    const t = d.sessions.flatMap((s) => s.times)[0];
    return t ? Math.max(10, toMin(t.end) - toMin(t.start)) : 45;
  })();

  const submit = async () => {
    if (errors.length) return;
    try {
      await save.mutateAsync(fromDraft(d));
      toast.success('Đã lưu khung giờ — thời khóa biểu đã cập nhật');
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Không lưu được khung giờ');
    }
  };

  let no = 0;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      dismissible={!save.isPending}
      title="Khung giờ thời khóa biểu"
      description="Mỗi trường một giờ học: chọn mẫu gần đúng rồi sửa tên buổi, số tiết và giờ từng tiết cho khớp lịch của thầy."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            Hủy
          </Button>
          <Button onClick={submit} loading={save.isPending} disabled={errors.length > 0}>
            Lưu khung giờ
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Mẫu */}
        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink">1. Chọn mẫu</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {BELL_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key)}
                aria-pressed={d.preset === p.key}
                className={cn(
                  'rounded-sm border px-3 py-2 text-left transition-colors',
                  d.preset === p.key ? 'border-brand-500 bg-brand-100/70 ring-1 ring-brand-500' : 'border-ivory-300 bg-white hover:border-brand-500/60',
                )}
              >
                <span className="block text-[13.5px] font-semibold text-navy-900">{p.name}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-subtle">{p.desc}</span>
              </button>
            ))}
          </div>
          {d.preset === 'custom' && <p className="mt-2 text-[12px] text-subtle">Đang dùng khung giờ tự đặt.</p>}
        </section>

        {/* Buổi & giờ */}
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h3 className="text-[13px] font-semibold text-ink">2. Buổi học và giờ từng {d.unit.toLowerCase()}</h3>
            <label className="ml-auto inline-flex items-center gap-2 text-[12.5px] text-muted">
              Gọi là
              <select
                value={d.unit}
                onChange={(e) => edit((x) => void (x.unit = e.target.value))}
                className="h-8 rounded-xs border border-ivory-300 bg-white px-2 text-[13px]"
              >
                <option value="Tiết">Tiết</option>
                <option value="Ca">Ca</option>
                <option value="Buổi">Buổi</option>
              </select>
            </label>
            <span className={cn('text-[12.5px]', total > MAX_PERIODS ? 'text-critical' : 'text-subtle')}>
              Tổng {total}/{MAX_PERIODS} {d.unit.toLowerCase()}
            </span>
          </div>

          <div className="space-y-3">
            {d.sessions.map((s, si) => {
              const Icon = ICONS[si] ?? Clock;
              const a = auto[si] ?? guessAuto(s.times);
              return (
                <div key={si} className="rounded-sm border border-ivory-300 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', TINTS[si] ?? TINTS[3])}>
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <input
                      value={s.label}
                      onChange={(e) => edit((x) => void (x.sessions[si].label = e.target.value))}
                      maxLength={40}
                      aria-label="Tên buổi"
                      className="h-9 min-w-0 flex-1 rounded-xs border border-ivory-300 px-2 text-[14px] font-semibold"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[12.5px] text-muted">
                      Số {d.unit.toLowerCase()}
                      <input
                        type="number"
                        min={0}
                        max={MAX_PERIODS}
                        value={s.times.length}
                        onChange={(e) => {
                          const n = Math.max(0, Math.min(MAX_PERIODS, Number(e.target.value) || 0));
                          edit((x) => void (x.sessions[si].times = resize(x.sessions[si].times, n, a.start)));
                        }}
                        className="h-9 w-16 rounded-xs border border-ivory-300 px-2 text-center text-[14px]"
                      />
                    </label>
                    {d.sessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          edit((x) => void x.sessions.splice(si, 1));
                          setAuto((v) => v.filter((_, i) => i !== si));
                        }}
                        className="grid size-9 place-items-center rounded-xs text-subtle hover:bg-critical-soft hover:text-critical"
                        aria-label={`Xoá ${s.label}`}
                        title="Xoá buổi này"
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    )}
                  </div>

                  {/* Tự tính giờ nhanh */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xs bg-ivory-50 px-2 py-1.5 text-[12.5px] text-muted">
                    <Wand2 aria-hidden className="size-3.5 text-grape-600" />
                    Bắt đầu
                    <TimeInput
                      value={a.start}
                      label={`Giờ bắt đầu ${s.label}`}
                      onChange={(v) => setAuto((list) => Object.assign([...list], { [si]: { ...a, start: v } }))}
                      className="h-8 w-16"
                    />
                    mỗi {d.unit.toLowerCase()}
                    <input
                      type="number"
                      min={10}
                      max={300}
                      value={a.len}
                      onChange={(e) => setAuto((v) => Object.assign([...v], { [si]: { ...a, len: Number(e.target.value) || 45 } }))}
                      className="h-8 w-14 rounded-xs border border-ivory-300 bg-white px-1 text-center"
                    />
                    phút, nghỉ
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={a.gap}
                      onChange={(e) => setAuto((v) => Object.assign([...v], { [si]: { ...a, gap: Math.max(0, Number(e.target.value) || 0) } }))}
                      className="h-8 w-14 rounded-xs border border-ivory-300 bg-white px-1 text-center"
                    />
                    phút
                    <button
                      type="button"
                      disabled={!s.times.length || !HM.test(a.start)}
                      onClick={() => edit((x) => void (x.sessions[si].times = autoTimes(a.start, s.times.length, Math.max(10, a.len), a.gap)))}
                      className="ml-auto rounded-xs bg-grape-100 px-2 py-1 font-medium text-grape-600 hover:bg-grape-600 hover:text-white disabled:opacity-50"
                    >
                      Tự tính giờ
                    </button>
                  </div>

                  {s.times.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                      {s.times.map((t, ti) => {
                        no++;
                        const bad = !HM.test(t.start) || !HM.test(t.end) || toMin(t.end) <= toMin(t.start);
                        return (
                          <div key={ti} className={cn('rounded-xs border px-2 py-1', bad ? 'border-critical bg-critical-soft' : 'border-ivory-200 bg-ivory-50/60')}>
                            <div className="text-[11px] font-semibold uppercase text-subtle">
                              {d.unit} {no}
                            </div>
                            <div className="flex items-center gap-1">
                              <TimeInput
                                value={t.start}
                                label={`Giờ bắt đầu ${d.unit} ${no}`}
                                onChange={(v) => edit((x) => void (x.sessions[si].times[ti].start = v))}
                                className="h-7 w-full min-w-0 text-[13px]"
                              />
                              <span className="text-subtle">–</span>
                              <TimeInput
                                value={t.end}
                                label={`Giờ kết thúc ${d.unit} ${no}`}
                                onChange={(v) => edit((x) => void (x.sessions[si].times[ti].end = v))}
                                className="h-7 w-full min-w-0 text-[13px]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {!s.times.length && <p className="mt-2 text-[12px] text-subtle">Buổi này đang ẩn (0 {d.unit.toLowerCase()}).</p>}
                </div>
              );
            })}
          </div>

          {d.sessions.length < MAX_SESSIONS && (
            <div className="mt-3 flex flex-wrap gap-2">
              {!hasEvening && (
                <Button size="sm" variant="secondary" onClick={() => addSession('Buổi tối', '18:00', 3, lastLen)}>
                  <Moon aria-hidden className="size-4 text-brand-700" /> Thêm buổi tối
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => addSession(`Buổi ${d.sessions.length + 1}`, '19:00', 2, lastLen)}>
                <Plus aria-hidden className="size-4" /> Thêm buổi khác
              </Button>
            </div>
          )}
        </section>

        {errors.length > 0 && (
          <ul role="alert" className="list-disc space-y-0.5 rounded-sm bg-critical-soft py-2 pl-7 pr-3 text-[13px] text-critical">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <p className="text-[12px] text-subtle">
          Tiết đã xếp giữ nguyên giờ đã lưu; khung giờ mới dùng khi xếp tiết, kéo thả tiết và hiện giờ trên lưới. Tiết đang nằm ngoài khung giờ mới vẫn hiện ở hàng “Ngoài khung
          giờ”.
        </p>
      </div>
    </Dialog>
  );
}

/**
 * Ô giờ 24h "HH:MM" gọn (ô time của trình duyệt quá rộng và có thể hiện SA/CH):
 * gõ 1830 → 18:30, 7:5 → 07:05 khi rời ô.
 */
function TimeInput({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    let h: number;
    let m: number;
    if (raw.includes(':')) {
      const [a, b = '0'] = raw.split(':');
      h = Number(a.replace(/\D/g, '') || 0);
      m = Number(b.replace(/\D/g, '') || 0);
    } else if (digits.length <= 2) {
      h = Number(digits || 0);
      m = 0;
    } else {
      h = Number(digits.slice(0, digits.length - 2));
      m = Number(digits.slice(-2));
    }
    if (!digits || h > 23 || m > 59) return setText(value);
    const v = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    setText(v);
    if (v !== value) onChange(v);
  };
  return (
    <input
      value={text}
      inputMode="numeric"
      maxLength={5}
      placeholder="HH:MM"
      aria-label={label}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        if (HM.test(v)) onChange(v);
      }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit(e.currentTarget.value))}
      onFocus={(e) => e.currentTarget.select()}
      className={cn('tabular rounded-xs border border-ivory-300 bg-white text-center', className)}
    />
  );
}

/** Đoán thông số "tự tính giờ" từ giờ đang có của buổi */
function guessAuto(times: Time[]): { start: string; len: number; gap: number } {
  const t0 = times[0];
  if (!t0 || !HM.test(t0.start) || !HM.test(t0.end)) return { start: '07:00', len: 45, gap: 5 };
  const len = Math.max(10, toMin(t0.end) - toMin(t0.start));
  const t1 = times[1];
  const gap = t1 && HM.test(t1.start) ? Math.max(0, toMin(t1.start) - toMin(t0.end)) : 5;
  return { start: t0.start, len, gap };
}
