/**
 * Mô phỏng thuật toán từng bước cho Kho học liệu.
 * Mỗi thuật toán: code Python mẫu (đúng như học sinh gõ) + hàm chạy sinh ra danh sách bước —
 * mỗi bước ghi dòng code đang chạy, giá trị các biến, trạng thái mảng và lời giải thích bằng tiếng Việt.
 * Hàm thuần, không phụ thuộc trình duyệt → kiểm thử được.
 */

export type SimValue = number | string | boolean | null | (number | string)[];
export type SimCell = number | string;

export interface SimMarks {
  /** ô đang so sánh */
  compare?: number[];
  /** ô vừa đổi chỗ / ghi đè */
  swap?: number[];
  /** ô đã về đúng vị trí cuối cùng */
  done?: number[];
  /** ô tìm thấy */
  found?: number;
  /** vùng còn xét [trái, phải] (tìm nhị phân) */
  range?: [number, number];
  /** con trỏ chỉ số hiển thị dưới mảng, ví dụ { i: 2, j: 3 } */
  pointers?: Record<string, number>;
}

export interface SimStep {
  /** dòng code (đếm từ 1) đang thực hiện */
  line: number;
  note: string;
  vars: Record<string, SimValue>;
  arr?: SimCell[];
  marks?: SimMarks;
  /** toàn bộ màn hình kết quả tới bước này */
  out: string[];
  /** số phép so sánh / đổi chỗ tích luỹ */
  compares?: number;
  swaps?: number;
}

export type SimInputKind = 'arr' | 'target' | 'n' | 'ab' | 'text' | 'char';

export interface SimInput {
  arr?: number[];
  target?: number;
  n?: number;
  a?: number;
  b?: number;
  text?: string;
  char?: string;
}

export interface AlgoSim {
  id: string;
  title: string;
  /** ý tưởng thuật toán, 1–3 câu */
  idea: string;
  complexity?: string;
  inputs: SimInputKind[];
  defaults: SimInput;
  /** hiển thị dữ liệu dạng mảng (cột) hay chỉ bảng biến */
  view: 'array' | 'vars';
  code: (input: SimInput) => string;
  run: (input: SimInput) => SimStep[];
}

const MAX_STEPS = 3000;
const fmt = (v: SimCell[]) => `[${v.join(', ')}]`;
const pyStr = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Ghi các bước: giữ bản sao mảng/biến tại từng thời điểm. */
class Recorder {
  steps: SimStep[] = [];
  out: string[] = [];
  compares = 0;
  swaps = 0;
  vars: Record<string, SimValue> = {};
  step(line: number, note: string, arr?: SimCell[], marks?: SimMarks) {
    if (this.steps.length >= MAX_STEPS) return;
    const vars: Record<string, SimValue> = {};
    for (const [k, v] of Object.entries(this.vars)) vars[k] = Array.isArray(v) ? [...v] : v;
    this.steps.push({ line, note, vars, arr: arr ? [...arr] : undefined, marks, out: [...this.out], compares: this.compares, swaps: this.swaps });
  }
  print(s: string) {
    this.out.push(s);
  }
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);

// ───────────────────────────── Sắp xếp ─────────────────────────────

const bubble: AlgoSim = {
  id: 'bubble-sort',
  title: 'Sắp xếp nổi bọt (Bubble Sort)',
  idea: 'Duyệt mảng nhiều lượt; mỗi lượt so sánh từng cặp phần tử kề nhau, nếu sai thứ tự thì đổi chỗ. Sau mỗi lượt, phần tử lớn nhất còn lại “nổi” về cuối mảng.',
  complexity: 'O(n²) phép so sánh',
  inputs: ['arr'],
  defaults: { arr: [5, 3, 8, 1, 4] },
  view: 'array',
  code: ({ arr = [] }) =>
    [
      'def sap_xep_noi_bot(a):',
      '    n = len(a)',
      '    for i in range(n - 1):',
      '        for j in range(n - 1 - i):',
      '            if a[j] > a[j + 1]:',
      '                a[j], a[j + 1] = a[j + 1], a[j]',
      '    return a',
      '',
      `a = ${fmt(arr)}`,
      'print(sap_xep_noi_bot(a))',
    ].join('\n'),
  run: ({ arr = [] }) => {
    const r = new Recorder();
    const a = [...arr];
    const n = a.length;
    const done: number[] = [];
    r.vars = { a };
    r.step(9, `Tạo danh sách a gồm ${n} phần tử cần sắp xếp tăng dần.`, a);
    r.vars = { a, n };
    r.step(2, `n = len(a) = ${n}.`, a);
    for (let i = 0; i < n - 1; i++) {
      r.vars = { a, n, i };
      r.step(3, `Lượt ${i + 1}: i = ${i}. Lượt này đưa phần tử lớn nhất trong đoạn a[0..${n - 1 - i}] về vị trí ${n - 1 - i}.`, a, { done: [...done], pointers: { i } });
      for (let j = 0; j < n - 1 - i; j++) {
        r.vars = { a, n, i, j };
        r.step(4, `j = ${j}: xét cặp kề nhau a[${j}] và a[${j + 1}].`, a, { done: [...done], pointers: { j, 'j+1': j + 1 } });
        r.compares++;
        const bigger = a[j] > a[j + 1];
        r.step(5, `So sánh a[${j}] = ${a[j]} > a[${j + 1}] = ${a[j + 1]}? → ${bigger ? 'Đúng' : 'Sai'}.`, a, { compare: [j, j + 1], done: [...done], pointers: { j, 'j+1': j + 1 } });
        if (bigger) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
          r.swaps++;
          r.step(6, `Đổi chỗ hai phần tử → a = ${fmt(a)}.`, a, { swap: [j, j + 1], done: [...done], pointers: { j, 'j+1': j + 1 } });
        }
      }
      done.push(n - 1 - i);
      r.step(3, `Hết lượt ${i + 1}: ${a[n - 1 - i]} đã nằm đúng vị trí cuối (ô ${n - 1 - i}).`, a, { done: [...done] });
    }
    if (n) done.push(0);
    r.vars = { a, n };
    r.step(7, 'Mọi lượt đã xong, trả về danh sách đã sắp xếp.', a, { done: range(0, n) });
    r.print(fmt(a));
    r.step(10, `In kết quả: ${fmt(a)}. Tổng cộng ${r.compares} phép so sánh, ${r.swaps} lần đổi chỗ.`, a, { done: range(0, n) });
    return r.steps;
  },
};

const selection: AlgoSim = {
  id: 'selection-sort',
  title: 'Sắp xếp chọn (Selection Sort)',
  idea: 'Ở bước i, tìm phần tử nhỏ nhất trong đoạn chưa sắp xếp a[i..n-1] rồi đổi chỗ nó với a[i]. Đoạn đầu mảng lớn dần và luôn đã sắp xếp.',
  complexity: 'O(n²) phép so sánh, tối đa n-1 lần đổi chỗ',
  inputs: ['arr'],
  defaults: { arr: [29, 10, 14, 37, 13] },
  view: 'array',
  code: ({ arr = [] }) =>
    [
      'def sap_xep_chon(a):',
      '    n = len(a)',
      '    for i in range(n - 1):',
      '        vt_min = i',
      '        for j in range(i + 1, n):',
      '            if a[j] < a[vt_min]:',
      '                vt_min = j',
      '        a[i], a[vt_min] = a[vt_min], a[i]',
      '    return a',
      '',
      `a = ${fmt(arr)}`,
      'print(sap_xep_chon(a))',
    ].join('\n'),
  run: ({ arr = [] }) => {
    const r = new Recorder();
    const a = [...arr];
    const n = a.length;
    const done: number[] = [];
    r.vars = { a };
    r.step(11, `Tạo danh sách a gồm ${n} phần tử.`, a);
    r.vars = { a, n };
    r.step(2, `n = ${n}.`, a);
    for (let i = 0; i < n - 1; i++) {
      r.vars = { a, n, i };
      r.step(3, `Bước i = ${i}: tìm phần tử nhỏ nhất trong a[${i}..${n - 1}] để đặt vào ô ${i}.`, a, { done: [...done], pointers: { i } });
      let m = i;
      r.vars = { a, n, i, vt_min: m };
      r.step(4, `Tạm coi a[${i}] = ${a[i]} là nhỏ nhất: vt_min = ${i}.`, a, { done: [...done], pointers: { i, vt_min: m } });
      for (let j = i + 1; j < n; j++) {
        r.vars = { a, n, i, vt_min: m, j };
        r.step(5, `j = ${j}.`, a, { done: [...done], pointers: { i, vt_min: m, j } });
        r.compares++;
        const less = a[j] < a[m];
        r.step(6, `So sánh a[${j}] = ${a[j]} < a[vt_min] = ${a[m]}? → ${less ? 'Đúng' : 'Sai'}.`, a, { compare: [j, m], done: [...done], pointers: { i, vt_min: m, j } });
        if (less) {
          m = j;
          r.vars = { a, n, i, vt_min: m, j };
          r.step(7, `Ghi nhớ vị trí nhỏ nhất mới: vt_min = ${j} (giá trị ${a[j]}).`, a, { done: [...done], pointers: { i, vt_min: m, j } });
        }
      }
      [a[i], a[m]] = [a[m], a[i]];
      if (m !== i) r.swaps++;
      done.push(i);
      r.vars = { a, n, i, vt_min: m };
      r.step(8, m === i ? `a[${i}] đã là nhỏ nhất, giữ nguyên.` : `Đổi chỗ a[${i}] và a[${m}] → a = ${fmt(a)}.`, a, { swap: m === i ? [i] : [i, m], done: [...done], pointers: { i, vt_min: m } });
    }
    r.vars = { a, n };
    r.step(9, 'Đã sắp xếp xong, trả về danh sách.', a, { done: range(0, n) });
    r.print(fmt(a));
    r.step(12, `In kết quả: ${fmt(a)}. ${r.compares} phép so sánh, ${r.swaps} lần đổi chỗ.`, a, { done: range(0, n) });
    return r.steps;
  },
};

const insertion: AlgoSim = {
  id: 'insertion-sort',
  title: 'Sắp xếp chèn (Insertion Sort)',
  idea: 'Giống xếp bài trên tay: lần lượt lấy phần tử a[i], dịch các phần tử lớn hơn nó ở phía trước sang phải một ô, rồi chèn a[i] vào chỗ trống.',
  complexity: 'O(n²) trường hợp xấu, O(n) khi mảng gần như đã sắp xếp',
  inputs: ['arr'],
  defaults: { arr: [12, 11, 13, 5, 6] },
  view: 'array',
  code: ({ arr = [] }) =>
    [
      'def sap_xep_chen(a):',
      '    for i in range(1, len(a)):',
      '        x = a[i]',
      '        j = i - 1',
      '        while j >= 0 and a[j] > x:',
      '            a[j + 1] = a[j]',
      '            j = j - 1',
      '        a[j + 1] = x',
      '    return a',
      '',
      `a = ${fmt(arr)}`,
      'print(sap_xep_chen(a))',
    ].join('\n'),
  run: ({ arr = [] }) => {
    const r = new Recorder();
    const a = [...arr];
    const n = a.length;
    r.vars = { a };
    r.step(11, `Tạo danh sách a gồm ${n} phần tử. Đoạn a[0..0] coi như đã sắp xếp.`, a, { done: n ? [0] : [] });
    for (let i = 1; i < n; i++) {
      const sorted = range(0, i);
      r.vars = { a, i };
      r.step(2, `i = ${i}: chèn a[${i}] vào đoạn đã sắp xếp a[0..${i - 1}].`, a, { done: sorted, pointers: { i } });
      const x = a[i];
      r.vars = { a, i, x };
      r.step(3, `Lấy x = a[${i}] = ${x} ra.`, a, { done: sorted, compare: [i], pointers: { i } });
      let j = i - 1;
      r.vars = { a, i, x, j };
      r.step(4, `j = ${j}.`, a, { done: sorted, pointers: { i, j } });
      for (;;) {
        const ok = j >= 0 && a[j] > x;
        if (j >= 0) r.compares++;
        r.step(5, j < 0 ? 'j < 0: đã tới đầu mảng → dừng dịch.' : `a[${j}] = ${a[j]} > x = ${x}? → ${ok ? 'Đúng, cần dịch' : 'Sai → dừng'}.`, a, { done: sorted, compare: j >= 0 ? [j] : [], pointers: j >= 0 ? { i, j } : { i } });
        if (!ok) break;
        a[j + 1] = a[j];
        r.swaps++;
        r.step(6, `Dịch a[${j}] = ${a[j]} sang ô ${j + 1} → a = ${fmt(a)}.`, a, { done: sorted, swap: [j + 1], pointers: { i, j } });
        j--;
        r.vars = { a, i, x, j };
        r.step(7, `j = ${j}.`, a, { done: sorted, pointers: j >= 0 ? { i, j } : { i } });
      }
      a[j + 1] = x;
      r.step(8, `Đặt x = ${x} vào ô ${j + 1} → a = ${fmt(a)}.`, a, { done: range(0, i + 1), swap: [j + 1] });
    }
    r.vars = { a };
    r.step(9, 'Đã sắp xếp xong.', a, { done: range(0, n) });
    r.print(fmt(a));
    r.step(12, `In kết quả: ${fmt(a)}. ${r.compares} phép so sánh, ${r.swaps} lần dịch chuyển.`, a, { done: range(0, n) });
    return r.steps;
  },
};

// ───────────────────────────── Tìm kiếm ─────────────────────────────

const linear: AlgoSim = {
  id: 'linear-search',
  title: 'Tìm kiếm tuần tự',
  idea: 'Lần lượt so sánh từng phần tử của danh sách với giá trị cần tìm, từ đầu đến cuối. Gặp phần tử bằng x thì dừng và trả về vị trí; hết danh sách mà không gặp thì trả về -1.',
  complexity: 'O(n) — xấu nhất phải xét hết n phần tử',
  inputs: ['arr', 'target'],
  defaults: { arr: [4, 9, 2, 7, 5, 1], target: 7 },
  view: 'array',
  code: ({ arr = [], target = 0 }) =>
    ['def tim_tuan_tu(a, x):', '    for i in range(len(a)):', '        if a[i] == x:', '            return i', '    return -1', '', `a = ${fmt(arr)}`, `x = ${target}`, 'print(tim_tuan_tu(a, x))'].join('\n'),
  run: ({ arr = [], target = 0 }) => {
    const r = new Recorder();
    const a = [...arr];
    r.vars = { a };
    r.step(7, `Danh sách a có ${a.length} phần tử.`, a);
    r.vars = { a, x: target };
    r.step(8, `Giá trị cần tìm x = ${target}.`, a);
    const checked: number[] = [];
    for (let i = 0; i < a.length; i++) {
      r.vars = { a, x: target, i };
      r.step(2, `i = ${i}: xét phần tử thứ ${i + 1}.`, a, { done: [...checked], pointers: { i } });
      r.compares++;
      if (a[i] === target) {
        r.step(3, `a[${i}] = ${a[i]} == ${target}? → Đúng!`, a, { compare: [i], done: [...checked], pointers: { i } });
        r.step(4, `Tìm thấy x tại vị trí ${i}, dừng ngay (không cần xét tiếp).`, a, { found: i, done: [...checked] });
        r.print(String(i));
        r.step(9, `In ra ${i}. Đã dùng ${r.compares} phép so sánh.`, a, { found: i });
        return r.steps;
      }
      r.step(3, `a[${i}] = ${a[i]} == ${target}? → Sai, xét phần tử tiếp theo.`, a, { compare: [i], done: [...checked], pointers: { i } });
      checked.push(i);
    }
    r.vars = { a, x: target };
    r.step(5, `Đã xét hết ${a.length} phần tử mà không thấy ${target} → trả về -1.`, a, { done: [...checked] });
    r.print('-1');
    r.step(9, `In ra -1 (không tìm thấy). ${r.compares} phép so sánh.`, a, { done: [...checked] });
    return r.steps;
  },
};

const binary: AlgoSim = {
  id: 'binary-search',
  title: 'Tìm kiếm nhị phân',
  idea: 'Chỉ dùng cho danh sách ĐÃ SẮP XẾP. So sánh x với phần tử ở giữa vùng đang xét: bằng thì dừng; nhỏ hơn thì bỏ nửa phải; lớn hơn thì bỏ nửa trái. Mỗi lần so sánh, vùng tìm kiếm giảm một nửa.',
  complexity: 'O(log n) — 1000 phần tử chỉ cần tối đa khoảng 10 lần so sánh',
  inputs: ['arr', 'target'],
  defaults: { arr: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 23 },
  view: 'array',
  code: ({ arr = [], target = 0 }) =>
    [
      'def tim_nhi_phan(a, x):',
      '    trai, phai = 0, len(a) - 1',
      '    while trai <= phai:',
      '        giua = (trai + phai) // 2',
      '        if a[giua] == x:',
      '            return giua',
      '        elif a[giua] < x:',
      '            trai = giua + 1',
      '        else:',
      '            phai = giua - 1',
      '    return -1',
      '',
      `a = ${fmt([...arr].sort((p, q) => p - q))}  # đã sắp xếp tăng dần`,
      `x = ${target}`,
      'print(tim_nhi_phan(a, x))',
    ].join('\n'),
  run: ({ arr = [], target = 0 }) => {
    const r = new Recorder();
    const a = [...arr].sort((p, q) => p - q);
    r.vars = { a };
    r.step(13, `Danh sách a đã sắp xếp tăng dần, gồm ${a.length} phần tử.`, a);
    r.vars = { a, x: target };
    r.step(14, `Cần tìm x = ${target}.`, a);
    let lo = 0;
    let hi = a.length - 1;
    r.vars = { a, x: target, trai: lo, phai: hi };
    r.step(2, `Vùng tìm kiếm ban đầu là cả danh sách: trai = ${lo}, phai = ${hi}.`, a, { range: [lo, hi], pointers: { trai: lo, phai: hi } });
    for (;;) {
      const cont = lo <= hi;
      r.step(3, `trai = ${lo} <= phai = ${hi}? → ${cont ? 'Đúng, còn vùng để tìm' : 'Sai, hết vùng tìm kiếm'}.`, a, { range: cont ? [lo, hi] : undefined, pointers: cont ? { trai: lo, phai: hi } : {} });
      if (!cont) break;
      const mid = Math.floor((lo + hi) / 2);
      r.vars = { a, x: target, trai: lo, phai: hi, giua: mid };
      r.step(4, `giua = (${lo} + ${hi}) // 2 = ${mid}, a[giua] = ${a[mid]}.`, a, { range: [lo, hi], pointers: { trai: lo, giua: mid, phai: hi } });
      r.compares++;
      if (a[mid] === target) {
        r.step(5, `a[${mid}] = ${a[mid]} == ${target}? → Đúng!`, a, { range: [lo, hi], compare: [mid], pointers: { giua: mid } });
        r.step(6, `Tìm thấy tại vị trí ${mid}.`, a, { found: mid });
        r.print(String(mid));
        r.step(15, `In ra ${mid}. Chỉ cần ${r.compares} lần so sánh (tìm tuần tự có thể cần tới ${mid + 1}).`, a, { found: mid });
        return r.steps;
      }
      r.step(5, `a[${mid}] = ${a[mid]} == ${target}? → Sai.`, a, { range: [lo, hi], compare: [mid], pointers: { trai: lo, giua: mid, phai: hi } });
      if (a[mid] < target) {
        r.step(7, `a[${mid}] = ${a[mid]} < ${target} → x nằm ở nửa bên phải.`, a, { range: [lo, hi], compare: [mid], pointers: { trai: lo, giua: mid, phai: hi } });
        lo = mid + 1;
        r.vars = { a, x: target, trai: lo, phai: hi, giua: mid };
        r.step(8, `Bỏ nửa trái: trai = ${lo}.`, a, { range: lo <= hi ? [lo, hi] : undefined, pointers: { trai: lo, phai: hi } });
      } else {
        r.step(9, `a[${mid}] = ${a[mid]} > ${target} → x nằm ở nửa bên trái.`, a, { range: [lo, hi], compare: [mid], pointers: { trai: lo, giua: mid, phai: hi } });
        hi = mid - 1;
        r.vars = { a, x: target, trai: lo, phai: hi, giua: mid };
        r.step(10, `Bỏ nửa phải: phai = ${hi}.`, a, { range: lo <= hi ? [lo, hi] : undefined, pointers: { trai: lo, phai: hi } });
      }
    }
    r.step(11, `Không tìm thấy ${target} → trả về -1.`, a);
    r.print('-1');
    r.step(15, `In ra -1. Đã dùng ${r.compares} lần so sánh.`, a);
    return r.steps;
  },
};

const findMax: AlgoSim = {
  id: 'find-max',
  title: 'Tìm giá trị lớn nhất',
  idea: 'Coi phần tử đầu tiên là lớn nhất, rồi duyệt các phần tử còn lại: gặp phần tử lớn hơn thì cập nhật giá trị lớn nhất.',
  complexity: 'O(n)',
  inputs: ['arr'],
  defaults: { arr: [7, 3, 9, 2, 9, 5] },
  view: 'array',
  code: ({ arr = [] }) =>
    ['def tim_max(a):', '    m = a[0]', '    for i in range(1, len(a)):', '        if a[i] > m:', '            m = a[i]', '    return m', '', `a = ${fmt(arr)}`, 'print("Lớn nhất:", tim_max(a))'].join('\n'),
  run: ({ arr = [] }) => {
    const r = new Recorder();
    const a = [...arr];
    r.vars = { a };
    r.step(8, `Danh sách a có ${a.length} phần tử.`, a);
    if (!a.length) return r.steps;
    let m = a[0];
    let at = 0;
    r.vars = { a, m };
    r.step(2, `Tạm coi m = a[0] = ${m} là lớn nhất.`, a, { found: 0 });
    for (let i = 1; i < a.length; i++) {
      r.vars = { a, m, i };
      r.step(3, `i = ${i}.`, a, { found: at, pointers: { i } });
      r.compares++;
      const big = a[i] > m;
      r.step(4, `a[${i}] = ${a[i]} > m = ${m}? → ${big ? 'Đúng' : 'Sai'}.`, a, { found: at, compare: [i], pointers: { i } });
      if (big) {
        m = a[i];
        at = i;
        r.vars = { a, m, i };
        r.step(5, `Cập nhật m = ${m}.`, a, { found: at, pointers: { i } });
      }
    }
    r.vars = { a, m };
    r.step(6, `Duyệt xong, giá trị lớn nhất là ${m}.`, a, { found: at });
    r.print(`Lớn nhất: ${m}`);
    r.step(9, `In ra: Lớn nhất: ${m}.`, a, { found: at });
    return r.steps;
  },
};

const listAverage: AlgoSim = {
  id: 'list-average',
  title: 'Tính tổng và trung bình danh sách',
  idea: 'Dùng biến tong bắt đầu bằng 0, duyệt từng phần tử của danh sách và cộng dồn vào tong; trung bình = tổng chia số phần tử.',
  inputs: ['arr'],
  defaults: { arr: [8, 7, 9, 6, 10] },
  view: 'array',
  code: ({ arr = [] }) => [`diem = ${fmt(arr)}`, 'tong = 0', 'for d in diem:', '    tong = tong + d', 'tb = tong / len(diem)', 'print("Tổng:", tong, "- Trung bình:", round(tb, 2))'].join('\n'),
  run: ({ arr = [] }) => {
    const r = new Recorder();
    const a = [...arr];
    r.vars = { diem: a };
    r.step(1, `Danh sách điểm gồm ${a.length} phần tử.`, a);
    let tong = 0;
    r.vars = { diem: a, tong };
    r.step(2, 'Khởi tạo tong = 0.', a);
    const seen: number[] = [];
    for (let k = 0; k < a.length; k++) {
      r.vars = { diem: a, tong, d: a[k] };
      r.step(3, `Lấy phần tử thứ ${k + 1}: d = ${a[k]}.`, a, { compare: [k], done: [...seen] });
      tong += a[k];
      r.vars = { diem: a, tong, d: a[k] };
      r.step(4, `tong = ${tong - a[k]} + ${a[k]} = ${tong}.`, a, { swap: [k], done: [...seen] });
      seen.push(k);
    }
    if (!a.length) return r.steps;
    const tb = Math.round((tong / a.length) * 100) / 100;
    r.vars = { diem: a, tong, tb };
    r.step(5, `tb = ${tong} / ${a.length} = ${tb}.`, a, { done: seen });
    r.print(`Tổng: ${tong} - Trung bình: ${tb}`);
    r.step(6, 'In kết quả ra màn hình.', a, { done: seen });
    return r.steps;
  },
};

// ───────────────────────────── Lệnh cơ bản ─────────────────────────────

const sumN: AlgoSim = {
  id: 'sum-for',
  title: 'Vòng lặp for: tính tổng 1 + 2 + … + n',
  idea: 'range(1, n + 1) sinh lần lượt các số 1, 2, …, n. Mỗi vòng lặp cộng i vào biến tong.',
  inputs: ['n'],
  defaults: { n: 5 },
  view: 'vars',
  code: () => ['n = int(input("Nhập n: "))', 'tong = 0', 'for i in range(1, n + 1):', '    tong = tong + i', 'print("Tổng =", tong)'].join('\n'),
  run: ({ n = 5 }) => {
    const r = new Recorder();
    r.print(`Nhập n: ${n}`);
    r.vars = { n };
    r.step(1, `Người dùng nhập ${n}, int() đổi chuỗi thành số nguyên: n = ${n}.`);
    let tong = 0;
    r.vars = { n, tong };
    r.step(2, 'tong = 0.');
    for (let i = 1; i <= n; i++) {
      r.vars = { n, tong, i };
      r.step(3, `Vòng lặp lần ${i}: i = ${i}.`);
      tong += i;
      r.vars = { n, tong, i };
      r.step(4, `tong = ${tong - i} + ${i} = ${tong}.`);
    }
    r.step(3, `range(1, ${n + 1}) đã hết số → thoát vòng lặp.`);
    r.print(`Tổng = ${tong}`);
    r.step(5, `In ra: Tổng = ${tong}.`);
    return r.steps;
  },
};

const gcd: AlgoSim = {
  id: 'gcd-while',
  title: 'Vòng lặp while: ước chung lớn nhất (Euclid)',
  idea: 'Chừng nào b còn khác 0: thay (a, b) bằng (b, a mod b). Khi b = 0 thì a chính là ƯCLN.',
  complexity: 'Số vòng lặp rất ít (cỡ log của số nhỏ hơn)',
  inputs: ['ab'],
  defaults: { a: 48, b: 18 },
  view: 'vars',
  code: () => ['a = int(input("a = "))', 'b = int(input("b = "))', 'while b != 0:', '    r = a % b', '    a = b', '    b = r', 'print("UCLN =", a)'].join('\n'),
  run: ({ a = 48, b = 18 }) => {
    const r = new Recorder();
    r.print(`a = ${a}`);
    r.vars = { a };
    r.step(1, `Nhập a = ${a}.`);
    r.print(`b = ${b}`);
    r.vars = { a, b };
    r.step(2, `Nhập b = ${b}.`);
    let loops = 0;
    for (;;) {
      const go = b !== 0;
      r.step(3, `b = ${b} != 0? → ${go ? 'Đúng, thực hiện thân vòng lặp' : 'Sai, thoát vòng lặp'}.`);
      if (!go || ++loops > 200) break;
      const rr = a % b;
      r.vars = { a, b, r: rr };
      r.step(4, `r = ${a} % ${b} = ${rr} (số dư).`);
      a = b;
      r.vars = { a, b, r: rr };
      r.step(5, `a = b = ${a}.`);
      b = rr;
      r.vars = { a, b, r: rr };
      r.step(6, `b = r = ${b}.`);
    }
    r.print(`UCLN = ${a}`);
    r.step(7, `In ra: UCLN = ${a}.`);
    return r.steps;
  },
};

const prime: AlgoSim = {
  id: 'prime-check',
  title: 'Kiểm tra số nguyên tố',
  idea: 'n là số nguyên tố nếu n ≥ 2 và không chia hết cho số nào từ 2 đến √n. Chỉ cần thử i với i·i ≤ n.',
  inputs: ['n'],
  defaults: { n: 29 },
  view: 'vars',
  code: () =>
    [
      'n = int(input("n = "))',
      'la_nt = n >= 2',
      'i = 2',
      'while i * i <= n and la_nt:',
      '    if n % i == 0:',
      '        la_nt = False',
      '    i = i + 1',
      'if la_nt:',
      '    print(n, "là số nguyên tố")',
      'else:',
      '    print(n, "không là số nguyên tố")',
    ].join('\n'),
  run: ({ n = 29 }) => {
    const r = new Recorder();
    r.print(`n = ${n}`);
    r.vars = { n };
    r.step(1, `Nhập n = ${n}.`);
    let ok = n >= 2;
    r.vars = { n, la_nt: ok };
    r.step(2, `la_nt = (${n} >= 2) = ${ok ? 'True' : 'False'}.`);
    let i = 2;
    r.vars = { n, la_nt: ok, i };
    r.step(3, 'Bắt đầu thử chia từ i = 2.');
    for (;;) {
      const go = i * i <= n && ok;
      r.step(4, `${i}·${i} = ${i * i} <= ${n} và la_nt = ${ok ? 'True' : 'False'}? → ${go ? 'Đúng' : 'Sai, dừng thử'}.`);
      if (!go) break;
      const div = n % i === 0;
      r.step(5, `${n} % ${i} = ${n % i} → ${div ? `chia hết cho ${i}` : 'không chia hết'}.`);
      if (div) {
        ok = false;
        r.vars = { n, la_nt: ok, i };
        r.step(6, `Tìm thấy ước ${i} → la_nt = False.`);
      }
      i++;
      r.vars = { n, la_nt: ok, i };
      r.step(7, `i = ${i}.`);
    }
    r.step(8, `la_nt = ${ok ? 'True' : 'False'}.`);
    const msg = `${n} ${ok ? 'là số nguyên tố' : 'không là số nguyên tố'}`;
    r.print(msg);
    r.step(ok ? 9 : 11, `In ra: ${msg}.`);
    return r.steps;
  },
};

const evenOdd: AlgoSim = {
  id: 'if-even-odd',
  title: 'Câu lệnh rẽ nhánh if … else: số chẵn hay lẻ',
  idea: 'Điều kiện n % 2 == 0 đúng thì chạy nhánh if, sai thì chạy nhánh else. Chỉ một trong hai nhánh được thực hiện.',
  inputs: ['n'],
  defaults: { n: 7 },
  view: 'vars',
  code: () => ['n = int(input("n = "))', 'if n % 2 == 0:', '    print(n, "là số chẵn")', 'else:', '    print(n, "là số lẻ")'].join('\n'),
  run: ({ n = 7 }) => {
    const r = new Recorder();
    r.print(`n = ${n}`);
    r.vars = { n };
    r.step(1, `Nhập n = ${n}.`);
    const even = n % 2 === 0;
    r.step(2, `${n} % 2 = ${((n % 2) + 2) % 2} → điều kiện “n % 2 == 0” ${even ? 'ĐÚNG → chạy nhánh if' : 'SAI → bỏ qua nhánh if, chạy nhánh else'}.`);
    if (even) {
      r.print(`${n} là số chẵn`);
      r.step(3, `In ra: ${n} là số chẵn.`);
    } else {
      r.step(4, 'Chuyển sang nhánh else.');
      r.print(`${n} là số lẻ`);
      r.step(5, `In ra: ${n} là số lẻ.`);
    }
    return r.steps;
  },
};

const factorial: AlgoSim = {
  id: 'function-factorial',
  title: 'Hàm trong Python: tính n!',
  idea: 'Định nghĩa hàm giai_thua(n) bằng def. Khi gọi hàm, n nhận giá trị truyền vào, hàm tính tích 1·2·…·n và trả kết quả về chỗ gọi bằng return.',
  inputs: ['n'],
  defaults: { n: 5 },
  view: 'vars',
  code: () => ['def giai_thua(n):', '    kq = 1', '    for i in range(2, n + 1):', '        kq = kq * i', '    return kq', '', 'n = int(input("n = "))', 'print(n, "! =", giai_thua(n))'].join('\n'),
  run: ({ n = 5 }) => {
    const r = new Recorder();
    r.step(1, 'Python ghi nhớ định nghĩa hàm giai_thua — chưa chạy thân hàm.');
    r.print(`n = ${n}`);
    r.vars = { n };
    r.step(7, `Nhập n = ${n}.`);
    r.step(8, `Gọi giai_thua(${n}) → nhảy vào thân hàm.`);
    let kq = 1;
    r.vars = { n, kq };
    r.step(2, 'Trong hàm: kq = 1.');
    for (let i = 2; i <= n; i++) {
      r.vars = { n, kq, i };
      r.step(3, `i = ${i}.`);
      kq *= i;
      r.vars = { n, kq, i };
      r.step(4, `kq = ${kq / i} × ${i} = ${kq}.`);
    }
    r.vars = { n, kq };
    r.step(5, `return ${kq} → quay về dòng gọi hàm.`);
    r.print(`${n} ! = ${kq}`);
    r.vars = { n };
    r.step(8, `In ra: ${n} ! = ${kq}.`);
    return r.steps;
  },
};

const countChar: AlgoSim = {
  id: 'string-count',
  title: 'Xâu kí tự: đếm số lần xuất hiện của một kí tự',
  idea: 'Duyệt từng kí tự ch của xâu bằng for; nếu ch bằng kí tự cần đếm thì tăng biến dem.',
  inputs: ['text', 'char'],
  defaults: { text: 'banana', char: 'a' },
  view: 'array',
  code: ({ char = 'a' }) => ['s = input("Nhập xâu: ")', 'dem = 0', 'for ch in s:', `    if ch == ${pyStr(char)}:`, '        dem = dem + 1', `print("Số chữ", ${pyStr(char)}, ":", dem)`].join('\n'),
  run: ({ text = 'banana', char = 'a' }) => {
    const r = new Recorder();
    const s = [...text];
    r.print(`Nhập xâu: ${text}`);
    r.vars = { s: text };
    r.step(1, `Nhập xâu s = "${text}" (${s.length} kí tự).`, s);
    let dem = 0;
    r.vars = { s: text, dem };
    r.step(2, 'dem = 0.', s);
    const hits: number[] = [];
    s.forEach((ch, k) => {
      r.vars = { s: text, dem, ch };
      r.step(3, `Lấy kí tự thứ ${k + 1}: ch = "${ch}".`, s, { done: [...hits], pointers: { ch: k } });
      r.compares++;
      const eq = ch === char;
      r.step(4, `"${ch}" == "${char}"? → ${eq ? 'Đúng' : 'Sai'}.`, s, { compare: [k], done: [...hits], pointers: { ch: k } });
      if (eq) {
        dem++;
        hits.push(k);
        r.vars = { s: text, dem, ch };
        r.step(5, `dem = ${dem}.`, s, { done: [...hits], pointers: { ch: k } });
      }
    });
    r.print(`Số chữ ${char} : ${dem}`);
    r.vars = { s: text, dem };
    r.step(6, `In ra: Số chữ ${char} : ${dem}.`, s, { done: hits });
    return r.steps;
  },
};

const toBinary: AlgoSim = {
  id: 'decimal-to-binary',
  title: 'Đổi số thập phân sang hệ nhị phân',
  idea: 'Chia liên tiếp n cho 2, ghi lại số dư (0 hoặc 1). Viết các số dư theo thứ tự ngược lại (dư sau cùng đứng đầu) được biểu diễn nhị phân.',
  inputs: ['n'],
  defaults: { n: 13 },
  view: 'vars',
  code: () => ['n = int(input("n = "))', 'nhi_phan = ""', 'while n > 0:', '    nhi_phan = str(n % 2) + nhi_phan', '    n = n // 2', 'print(nhi_phan)'].join('\n'),
  run: ({ n = 13 }) => {
    const r = new Recorder();
    r.print(`n = ${n}`);
    r.vars = { n };
    r.step(1, `Nhập n = ${n}.`);
    let s = '';
    r.vars = { n, nhi_phan: '""' };
    r.step(2, 'nhi_phan = "" (xâu rỗng).');
    let k = 0;
    for (;;) {
      const go = n > 0;
      r.step(3, `n = ${n} > 0? → ${go ? 'Đúng' : 'Sai, dừng'}.`);
      if (!go || ++k > 64) break;
      s = String(n % 2) + s;
      r.vars = { n, nhi_phan: `"${s}"` };
      r.step(4, `${n} % 2 = ${n % 2} → ghép vào ĐẦU xâu: nhi_phan = "${s}".`);
      const before = n;
      n = Math.floor(n / 2);
      r.vars = { n, nhi_phan: `"${s}"` };
      r.step(5, `n = ${before} // 2 = ${n}.`);
    }
    r.print(s);
    r.step(6, `In ra: ${s || '(xâu rỗng — vì n = 0)'}.`);
    return r.steps;
  },
};

export const ALGO_SIMS: AlgoSim[] = [bubble, selection, insertion, linear, binary, findMax, listAverage, sumN, gcd, prime, evenOdd, factorial, countChar, toBinary];

export const getAlgoSim = (id: string) => ALGO_SIMS.find((s) => s.id === id);

/** Chuẩn hoá dữ liệu học sinh/giáo viên nhập cho mô phỏng: giới hạn độ dài và độ lớn để mô phỏng gọn. */
export function normalizeSimInput(sim: AlgoSim, raw: SimInput): SimInput {
  const clampInt = (v: unknown, lo: number, hi: number, d: number) => {
    const x = Math.trunc(Number(v));
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
  };
  const out: SimInput = { ...sim.defaults };
  if (sim.inputs.includes('arr')) {
    const arr = (raw.arr ?? sim.defaults.arr ?? []).map((v) => clampInt(v, -999, 999, 0)).slice(0, 12);
    out.arr = arr.length ? arr : sim.defaults.arr;
  }
  if (sim.inputs.includes('target')) out.target = clampInt(raw.target, -999, 999, sim.defaults.target ?? 0);
  if (sim.inputs.includes('n')) {
    const hi = sim.id === 'decimal-to-binary' ? 100000 : sim.id === 'prime-check' ? 100000 : sim.id === 'function-factorial' ? 15 : sim.id === 'if-even-odd' ? 1000000 : 30;
    out.n = clampInt(raw.n, sim.id === 'if-even-odd' ? -1000000 : 0, hi, sim.defaults.n ?? 5);
  }
  if (sim.inputs.includes('ab')) {
    out.a = clampInt(raw.a, 1, 100000, sim.defaults.a ?? 48);
    out.b = clampInt(raw.b, 0, 100000, sim.defaults.b ?? 18);
  }
  if (sim.inputs.includes('text')) out.text = String(raw.text ?? sim.defaults.text ?? '').slice(0, 24) || sim.defaults.text;
  if (sim.inputs.includes('char')) out.char = [...String(raw.char ?? '')][0] ?? sim.defaults.char;
  return out;
}

/** Chạy mô phỏng với dữ liệu đã chuẩn hoá. */
export function runAlgoSim(sim: AlgoSim, raw: SimInput): { input: SimInput; code: string; steps: SimStep[] } {
  const input = normalizeSimInput(sim, raw);
  return { input, code: sim.code(input), steps: sim.run(input) };
}
