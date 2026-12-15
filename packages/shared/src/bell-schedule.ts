/**
 * Khung giờ thời khóa biểu của từng giáo viên: các buổi (sáng / chiều / tối / ca…), số tiết mỗi buổi
 * và giờ bắt đầu – kết thúc từng tiết. Tiết đánh số liên tục 1, 2, 3… qua các buổi (tối đa MAX_PERIODS).
 * Giáo viên phổ thông dùng giờ chuông của trường; giảng viên đại học / trung tâm mỗi nơi một khung →
 * chọn mẫu rồi sửa tự do. Mỗi tiết đã xếp lưu giờ riêng, nên đổi khung giờ không làm đổi tiết đã có.
 */
export const MAX_PERIODS = 15;
export const MAX_SESSIONS = 4;

export interface BellSession {
  /** Tên buổi in trên thời khóa biểu: "Buổi sáng", "Buổi tối", "Ca chiều"… */
  label: string;
  /** Số tiết của buổi (0 = ẩn buổi này) */
  count: number;
}
export interface BellSchedule {
  /** Mẫu đã chọn (BELL_PRESETS) hoặc 'custom' khi đã chỉnh riêng */
  preset: string;
  /** Gọi mỗi tiết là "Tiết" hay "Ca" */
  unit: string;
  sessions: BellSession[];
  /** Giờ từng tiết theo thứ tự: times[0] là tiết 1 */
  times: { start: string; end: string }[];
}

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Sinh giờ cho `count` tiết liền nhau: bắt đầu `start`, mỗi tiết `minutes` phút, nghỉ `gap` phút giữa hai tiết,
 * nghỉ dài `longGap` phút sau tiết thứ `longAfter` (vd ra chơi sau tiết 2).
 */
export function autoTimes(start: string, count: number, minutes: number, gap = 5, longAfter = 0, longGap = 15): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  let t = HM.test(start) ? toMin(start) : 7 * 60;
  for (let i = 0; i < count; i++) {
    out.push({ start: toHm(t), end: toHm(t + minutes) });
    t += minutes + (i + 1 === longAfter ? longGap : gap);
  }
  return out;
}

const SCHOOL_DAY = [
  ...autoTimes('07:00', 2, 45, 5),
  ...autoTimes('08:50', 3, 45, 5),
  ...autoTimes('13:30', 2, 45, 5),
  ...autoTimes('15:20', 3, 45, 5),
];

export const BELL_PRESETS: { key: string; name: string; desc: string; schedule: Omit<BellSchedule, 'preset'> }[] = [
  {
    key: 'school',
    name: 'THCS / THPT — 2 buổi',
    desc: 'Sáng tiết 1–5 (07:00), chiều tiết 6–10 (13:30), mỗi tiết 45 phút.',
    schedule: { unit: 'Tiết', sessions: [{ label: 'Buổi sáng', count: 5 }, { label: 'Buổi chiều', count: 5 }], times: SCHOOL_DAY },
  },
  {
    key: 'school-evening',
    name: 'THCS / THPT — có buổi tối',
    desc: 'Như trên, thêm buổi tối tiết 11–13 (18:00) để dạy thêm, bồi dưỡng, ôn thi.',
    schedule: {
      unit: 'Tiết',
      sessions: [
        { label: 'Buổi sáng', count: 5 },
        { label: 'Buổi chiều', count: 5 },
        { label: 'Buổi tối', count: 3 },
      ],
      times: [...SCHOOL_DAY, ...autoTimes('18:00', 3, 45, 5)],
    },
  },
  {
    key: 'university',
    name: 'Giảng viên ĐH – CĐ (tiết 50 phút)',
    desc: 'Sáng tiết 1–5 (07:00), chiều 6–10 (13:00), tối 11–14 (18:00), mỗi tiết 50 phút. Sửa theo giờ của trường.',
    schedule: {
      unit: 'Tiết',
      sessions: [
        { label: 'Buổi sáng', count: 5 },
        { label: 'Buổi chiều', count: 5 },
        { label: 'Buổi tối', count: 4 },
      ],
      times: [...autoTimes('07:00', 5, 50, 0, 2, 10), ...autoTimes('13:00', 5, 50, 0, 2, 10), ...autoTimes('18:00', 4, 50, 0, 2, 10)],
    },
  },
  {
    key: 'center',
    name: 'Trung tâm — học theo ca (90 phút)',
    desc: 'Ca 1–2 sáng, ca 3–4 chiều, ca 5–6 tối; mỗi ca 90 phút. Hợp với lớp ngoại ngữ, tin học, luyện thi.',
    schedule: {
      unit: 'Ca',
      sessions: [
        { label: 'Ca sáng', count: 2 },
        { label: 'Ca chiều', count: 2 },
        { label: 'Ca tối', count: 2 },
      ],
      times: [...autoTimes('07:30', 2, 90, 15), ...autoTimes('13:30', 2, 90, 15), ...autoTimes('17:45', 2, 90, 15)],
    },
  },
];

export function presetSchedule(key: string): BellSchedule {
  const p = BELL_PRESETS.find((x) => x.key === key) ?? BELL_PRESETS[0];
  return { preset: p.key, ...structuredClone(p.schedule) };
}

export const DEFAULT_BELL: BellSchedule = presetSchedule('school');

/** Tổng số tiết của khung giờ */
export const periodCount = (s: BellSchedule) => s.sessions.reduce((n, x) => n + x.count, 0);

/** Các buổi kèm danh sách số tiết (bỏ buổi 0 tiết) */
export function bellSessions(s: BellSchedule): { label: string; periods: number[]; index: number }[] {
  let p = 1;
  return s.sessions
    .map((x, index) => {
      const periods = Array.from({ length: x.count }, (_, i) => p + i);
      p += x.count;
      return { label: x.label, periods, index };
    })
    .filter((x) => x.periods.length);
}

/** Giờ của một tiết; tiết ngoài khung (vd tiết 12 khi khung chỉ có 10) → undefined */
export function bellOf(s: BellSchedule, period: number): { start: string; end: string } | undefined {
  return period >= 1 && period <= periodCount(s) ? s.times[period - 1] : undefined;
}

/** "Tiết 3" / "Ca 2" */
export const periodLabel = (s: BellSchedule, period: number) => `${s.unit || 'Tiết'} ${period}`;

export function validateBellSchedule(v: unknown): string[] {
  if (!v || typeof v !== 'object') return ['Khung giờ không hợp lệ'];
  const s = v as Partial<BellSchedule>;
  const errors: string[] = [];
  if (!Array.isArray(s.sessions) || !s.sessions.length || s.sessions.length > MAX_SESSIONS) return [`Cần từ 1 đến ${MAX_SESSIONS} buổi`];
  for (const x of s.sessions) {
    if (!x || typeof x.label !== 'string' || !x.label.trim() || x.label.length > 40) errors.push('Tên buổi không hợp lệ (1–40 ký tự)');
    if (!Number.isInteger(x?.count) || x.count < 0 || x.count > MAX_PERIODS) errors.push('Số tiết mỗi buổi không hợp lệ');
  }
  if (errors.length) return errors.slice(0, 5);
  const total = s.sessions.reduce((n, x) => n + x.count, 0);
  if (total < 1) return ['Khung giờ cần ít nhất 1 tiết'];
  if (total > MAX_PERIODS) return [`Tối đa ${MAX_PERIODS} tiết một ngày (hiện ${total})`];
  if (!Array.isArray(s.times) || s.times.length < total) return ['Thiếu giờ của một số tiết'];
  if (typeof s.unit !== 'string' || s.unit.length > 10) errors.push('Tên gọi tiết không hợp lệ');
  if (typeof s.preset !== 'string' || s.preset.length > 30) errors.push('Mẫu khung giờ không hợp lệ');
  for (let i = 0; i < total; i++) {
    const t = s.times[i];
    if (!t || !HM.test(t.start ?? '') || !HM.test(t.end ?? '')) errors.push(`Tiết ${i + 1}: giờ phải dạng HH:MM`);
    else if (toMin(t.end) <= toMin(t.start)) errors.push(`Tiết ${i + 1}: giờ kết thúc phải sau giờ bắt đầu`);
    else if (i > 0 && HM.test(s.times[i - 1]?.end ?? '') && toMin(t.start) < toMin(s.times[i - 1].end)) errors.push(`Tiết ${i + 1} bắt đầu trước khi tiết ${i} kết thúc`);
  }
  return errors.slice(0, 5);
}

/** Khung giờ đã lưu (có thể thiếu / hỏng) → khung hợp lệ; không hợp lệ thì dùng mặc định. */
export function normalizeBellSchedule(v: unknown): BellSchedule {
  if (!v || validateBellSchedule(v).length) return structuredClone(DEFAULT_BELL);
  const s = v as BellSchedule;
  const total = periodCount(s);
  return {
    preset: s.preset,
    unit: s.unit.trim() || 'Tiết',
    sessions: s.sessions.map((x) => ({ label: x.label.trim(), count: x.count })),
    times: s.times.slice(0, total).map((t) => ({ start: t.start, end: t.end })),
  };
}
