import {
  gradeSheet,
  makeCodes,
  matchNumber,
  materializeCode,
  OMR_CORNER_SIZE,
  OMR_CORNERS,
  OMR_EDGES,
  OMR_H,
  OMR_MARK_SIZE,
  OMR_NUM_CHARS,
  OMR_ORIENT,
  OMR_R,
  OMR_W,
  omrAnswers,
  omrCode,
  omrNumbers,
  omrSheet,
  scanOmr,
  seededShuffle,
  type AssessmentQuestion,
  type GrayImage,
  type OmrSheet,
} from '@teacheros/shared';

// Jest tra biến toàn cục rất chậm: giữ Math trong biến của module
const math = Math;
const choice = (i: number): AssessmentQuestion => ({ id: `c${i}`, type: 'SINGLE_CHOICE', prompt: `Câu ${i}`, points: 0.25, options: ['p', 'q', 'r', 's'], answer: i % 4 });
const questions: AssessmentQuestion[] = [
  ...Array.from({ length: 24 }, (_, i) => choice(i)),
  { id: 'tf1', type: 'TRUE_FALSE', prompt: 'Xét', points: 1, statements: [true, false, true, false].map((answer, i) => ({ text: `ý ${i}`, answer })) },
  { id: 'tf2', type: 'TRUE_FALSE', prompt: 'Xét', points: 1, statements: [false, false, true, true].map((answer, i) => ({ text: `ý ${i}`, answer })) },
  { id: 'n1', type: 'SHORT_ANSWER', prompt: 'Số', points: 0.5, accepted: ['-1,5'] },
  { id: 'n2', type: 'SHORT_ANSWER', prompt: 'Số', points: 0.5, accepted: ['16'] },
  { id: 'e1', type: 'ESSAY', prompt: 'Viết', points: 1 },
];
const opts = { restartNumbering: false, startNumber: 1 };
const versions = makeCodes(questions, 4, 101, { seed: 's' }).map((c) => ({ code: c.code, questions: materializeCode(questions, c) }));
const sheet = omrSheet(versions, opts);

/** Vẽ phiếu đã tô thành ảnh, rồi "chụp" lại: nghiêng, xoay, bóng đổ, nhiễu, giấy cong. */
function photo(s: OmrSheet, filled: Set<string>, o: { rotate?: number; tilt?: number; bend?: number; shadow?: number; noise?: number; pencil?: number; size?: [number, number]; faint?: Set<string> } = {}): GrayImage {
  const k = 4;
  const W = OMR_W * k;
  const H = OMR_H * k;
  const page = new Uint8Array(W * H).fill(238);
  const rect = (cx: number, cy: number, size: number, v: number) => {
    for (let y = math.round((cy - size / 2) * k); y < (cy + size / 2) * k; y++) for (let x = math.round((cx - size / 2) * k); x < (cx + size / 2) * k; x++) page[y * W + x] = v;
  };
  OMR_CORNERS.forEach((c) => rect(c.x, c.y, OMR_CORNER_SIZE, 22));
  [OMR_ORIENT, ...OMR_EDGES].forEach((c) => rect(c.x, c.y, OMR_MARK_SIZE, 22));
  for (const b of s.bubbles) {
    const key = `${b.g}=${b.v}`;
    const on = filled.has(key);
    for (let y = math.floor((b.y - 2.4) * k); y <= (b.y + 2.4) * k; y++)
      for (let x = math.floor((b.x - 2.4) * k); x <= (b.x + 2.4) * k; x++) {
        const d = math.hypot(x / k - b.x, y / k - b.y);
        if (on && d < OMR_R - 0.15) page[y * W + x] = o.pencil ?? 70;
        else if (o.faint?.has(key) && d < OMR_R - 0.2) page[y * W + x] = 200;
        else if (math.abs(d - OMR_R) < 0.13) page[y * W + x] = 150;
        else if (d < 0.9 && (x + y) % 3 === 0) page[y * W + x] = 165; // chữ cái in nhạt trong ô
      }
  }
  // chữ in, khung viết tay
  for (const t of s.texts) for (let x = math.round(t.x * k); x < math.min(W, (t.x + t.text.length * 1.4) * k); x += 2) for (let y = math.round((t.y - 2) * k); y < t.y * k; y += 3) page[y * W + x] = 60;

  const [w, h] = o.size ?? [1000, 1360];
  const data = new Uint8Array(w * h);
  const a = ((o.rotate ?? 0) * math.PI) / 180;
  const scale = math.min(w / OMR_W, h / OMR_H) * 0.88;
  let rnd = 7;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = (x - w / 2) / scale;
      const py = (y - h / 2) / scale;
      const persp = 1 + ((o.tilt ?? 0) * py) / OMR_H;
      const rx = (px * math.cos(a) + py * math.sin(a)) * persp + OMR_W / 2;
      let ry = (-px * math.sin(a) + py * math.cos(a)) * persp + OMR_H / 2;
      ry += (o.bend ?? 0) * math.sin((ry / OMR_H) * math.PI * 2);
      const ix = math.round(rx * k);
      const iy = math.round(ry * k);
      let v = ix >= 0 && iy >= 0 && ix < W && iy < H ? page[iy * W + ix] : 95; // mặt bàn
      v *= 1 - (o.shadow ?? 0) * (x / w) * (0.6 + (0.4 * y) / h);
      rnd = (rnd * 1103515245 + 12345) & 0x7fffffff;
      v += ((rnd >> 12) % 21) - 10 > 0 ? (o.noise ?? 0) : -(o.noise ?? 0);
      data[y * w + x] = math.max(0, math.min(255, v));
    }
  return { data, w, h };
}

/** Tô phiếu theo một bài làm: đúng ngẫu nhiên khoảng nửa số câu. */
function fill(number: string, code: number, wrong: (i: number) => boolean) {
  const v = sheet.map.find((m) => m.code === code)!;
  const on = new Set<string>();
  [...number].forEach((d, c) => on.add(`s${c}=${d}`));
  [...String(code)].forEach((d, c) => on.add(`c${c}=${d}`));
  sheet.slots.forEach((_, i) => {
    const q = v.questions.find((x) => x.id === v.ids[i])!;
    const w = wrong(i);
    if (q.type === 'SINGLE_CHOICE') on.add(`q${i}=${w ? (q.answer + 1) % 4 : q.answer}`);
    if (q.type === 'TRUE_FALSE') q.statements.forEach((s, a) => on.add(`t${i}.${a}=${Number(w ? !s.answer : s.answer)}`));
    if (q.type === 'SHORT_ANSWER') [...(w ? '9' : q.accepted[0])].forEach((ch, c) => on.add(`n${i}.${c}=${OMR_NUM_CHARS.indexOf(ch as '0')}`));
  });
  return on;
}

function check(img: GrayImage, number: string, code: number, wrong: (i: number) => boolean) {
  const r = scanOmr(img, sheet);
  if (!r.ok) throw new Error(r.reason);
  expect(r.number).toBe(number);
  expect(omrCode(sheet, r.code)).toBe(code);
  const v = sheet.map.find((m) => m.code === code)!;
  const g = gradeSheet(v.questions, omrAnswers(sheet, r.marks, code, r.doubtful).answers);
  sheet.slots.forEach((_, i) => expect([v.ids[i], g.items[v.ids[i]].correct]).toEqual([v.ids[i], !wrong(i)]));
  return r;
}

describe('phiếu trả lời chấm bằng camera', () => {
  const half = (i: number) => seededShuffle([true, false], `x${i}`)[0];

  it('bố cục: mọi ô nằm trong trang, không đè nhau; câu tự luận chấm tay', () => {
    expect(sheet.error).toBeNull();
    expect(sheet.slots).toHaveLength(28);
    expect(sheet.manualIds).toEqual(['e1']);
    for (const b of sheet.bubbles) {
      expect(b.x).toBeGreaterThan(17);
      expect(b.x).toBeLessThan(OMR_W - 17);
      expect(b.y).toBeLessThan(OMR_H - 14);
    }
    for (let i = 0; i < sheet.bubbles.length; i++)
      for (let j = i + 1; j < sheet.bubbles.length; j++) expect(math.hypot(sheet.bubbles[i].x - sheet.bubbles[j].x, sheet.bubbles[i].y - sheet.bubbles[j].y)).toBeGreaterThan(OMR_R * 2 + 0.3);
  });

  it.each([
    ['chụp thẳng', {}],
    ['xoay 8 độ, bóng đổ, nhiễu', { rotate: 8, shadow: 0.5, noise: 8 }],
    ['nghiêng máy', { tilt: 0.25, rotate: -4 }],
    ['giấy cong 1,5 mm', { bend: 1.5, shadow: 0.3 }],
    ['chụp ngược đầu', { rotate: 180 }],
    ['chụp ngang', { rotate: 90, size: [1360, 1000] as [number, number] }],
    ['bút chì nhạt', { pencil: 150, noise: 6, shadow: 0.3 }],
    ['ảnh nhỏ 750 px', { size: [750, 1000] as [number, number], rotate: 3 }],
  ])('đọc đúng: %s', (_, o) => {
    check(photo(sheet, fill('0007', 103, half), o), '0007', 103, half);
  });

  it('vết tẩy mờ không bị tính là đáp án nhưng được báo xem lại', () => {
    const on = fill('0012', 101, () => false);
    const q0 = [0, 1, 2, 3].find((v) => !on.has(`q0=${v}`))!;
    const r = check(photo(sheet, on, { faint: new Set([`q0=${q0}`]) }), '0012', 101, () => false);
    expect(r.doubtful).toContain('q0');
  });

  it('tô hai ô: câu một đáp án tính sai và được báo', () => {
    const on = fill('0012', 101, () => false);
    [0, 1, 2, 3].forEach((v) => on.add(`q3=${v}`));
    const r = scanOmr(photo(sheet, on), sheet);
    if (!r.ok) throw new Error(r.reason);
    const id = sheet.map[0].ids[3];
    const a = omrAnswers(sheet, r.marks, 101);
    expect(a.answers[id]).toBeNull();
    expect(a.review[id]).toContain('nhiều hơn một ô');
  });

  it('không có phiếu hoặc phiếu bị che góc thì báo, không đoán bừa', () => {
    expect(scanOmr({ data: new Uint8Array(800 * 1000).fill(200), w: 800, h: 1000 }, sheet).ok).toBe(false);
    const img = photo(sheet, fill('0001', 101, half));
    for (let y = 0; y < 220; y++) for (let x = 0; x < 260; x++) img.data[y * img.w + x] = 200;
    expect(scanOmr(img, sheet).ok).toBe(false);
  });

  it('phiếu trắng: không tự tô câu nào', () => {
    const r = scanOmr(photo(sheet, new Set(), { shadow: 0.4, noise: 8 }), sheet);
    if (!r.ok) throw new Error(r.reason);
    expect(Object.values(r.marks).flat()).toEqual([]);
    expect(r.number).toBe('????');
  });

  it('thời gian xử lý không tăng vọt (trên trình duyệt khoảng 20–60 ms một ảnh)', () => {
    const img = photo(sheet, fill('0001', 101, half));
    const t = Date.now();
    for (let i = 0; i < 5; i++) scanOmr(img, sheet);
    expect((Date.now() - t) / 5).toBeLessThan(2500);
  });

  it('đề dài: bỏ dần phần chiếm chỗ; quá dài thì báo lỗi rõ', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => choice(i));
    const short = Array.from({ length: 6 }, (_, i): AssessmentQuestion => ({ id: `s${i}`, type: 'SHORT_ANSWER', prompt: 'x', points: 1, accepted: ['5'] }));
    const s = omrSheet([{ code: null, questions: [...many(120), ...short] }], opts);
    expect(s.error).toBeNull();
    expect(s.slots).toHaveLength(120);
    expect(s.manualIds).toHaveLength(6);
    expect(omrSheet([{ code: null, questions: many(300) }], opts).error).toContain('quá nhiều câu');
    expect(omrSheet([{ code: null, questions: [questions[28]] }], opts).error).toContain('chưa có câu nào');
  });

  it('cấu trúc thi tốt nghiệp 2025 (40 trắc nghiệm, 8 đúng/sai, 6 trả lời ngắn) vừa một trang', () => {
    const q = [
      ...Array.from({ length: 40 }, (_, i) => choice(i)),
      ...Array.from({ length: 8 }, (_, i): AssessmentQuestion => ({ ...(questions[24] as Extract<AssessmentQuestion, { type: 'TRUE_FALSE' }>), id: `t${i}` })),
      ...Array.from({ length: 6 }, (_, i): AssessmentQuestion => ({ id: `s${i}`, type: 'SHORT_ANSWER', prompt: 'x', points: 1, accepted: ['5'] })),
    ];
    const s = omrSheet([{ code: null, questions: q }], opts);
    expect(s.slots).toHaveLength(54);
    expect(s.codeDigits).toBe(0);
  });

  it('số phiếu theo mã học sinh; trùng thì để chọn tay; so khớp số', () => {
    const n = omrNumbers([
      { studentId: 'a', studentCode: 'THCS260001' },
      { studentId: 'b', studentCode: 'HS12' },
      { studentId: 'c', studentCode: 'X7770001' },
      { studentId: 'd', studentCode: 'ABC' },
    ]);
    expect([...n]).toEqual([['b', '0012']]);
    expect(matchNumber(['0.5'], '0,50')).toBe('0.5');
    expect(matchNumber(['16'], '61')).toBe('61');
  });
});
