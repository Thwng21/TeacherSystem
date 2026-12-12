/**
 * Đọc mục lục dán từ SGK / kế hoạch dạy học thành chủ đề + bài học.
 *   Chủ đề A. Máy tính và cộng đồng          → chủ đề (cũng nhận "Chương", "Phần", "Unit", dòng kết thúc bằng ":")
 *   Bài 1. Thông tin và dữ liệu (2 tiết) Tuần 1-2 → bài học, 2 tiết, tuần 1
 *   Ôn tập giữa kì | 1 | 9                    → bài, số tiết, tuần (dạng cột cách nhau bởi | hoặc tab)
 */
export interface OutlineLesson {
  title: string;
  periods: number;
  plannedWeek: number | null;
}
export interface OutlineUnit {
  code: string | null;
  title: string;
  lessons: OutlineLesson[];
}

const UNIT = /^(chủ đề|chu de|chương|chuong|phần|phan|unit|topic)\s*([a-z0-9ivx]+)?\s*[.:\-–)]?\s*(.*)$/i;

export function parseOutline(text: string): OutlineUnit[] {
  const units: OutlineUnit[] = [];
  let cur: OutlineUnit | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^[-•*+]\s*/, '');
    if (!line || /^(stt|tt|tên bài|ten bai)\b/i.test(line)) continue;
    const u = UNIT.exec(line);
    if (u && !/^bài/i.test(line)) {
      const code = u[2] ? `${u[1][0].toUpperCase()}${u[1].slice(1).toLowerCase()} ${u[2].toUpperCase()}` : null;
      cur = { code, title: (u[3] || line).slice(0, 200), lessons: [] };
      units.push(cur);
      continue;
    }
    if (line.endsWith(':') && !/^bài/i.test(line)) {
      cur = { code: null, title: line.slice(0, -1).slice(0, 200), lessons: [] };
      units.push(cur);
      continue;
    }
    let title = line;
    let periods = 1;
    let week: number | null = null;
    const cols = line.split(/\s*[|\t]\s*/);
    if (cols.length >= 2) {
      title = cols[0];
      const n = cols.slice(1).map((c) => parseInt(c, 10));
      if (Number.isFinite(n[0])) periods = n[0];
      if (Number.isFinite(n[1])) week = n[1];
    }
    const p = /\(?\s*(\d{1,2})\s*tiết\s*\)?/i.exec(title);
    if (p) {
      periods = Number(p[1]);
      title = title.replace(p[0], ' ');
    }
    const w = /\(?\s*tuần\s*(\d{1,2})(?:\s*[-–]\s*\d{1,2})?\s*\)?/i.exec(title);
    if (w) {
      week = Number(w[1]);
      title = title.replace(w[0], ' ');
    }
    title = title.replace(/\s+/g, ' ').replace(/[\s,;:–-]+$/, '').trim();
    if (!title) continue;
    if (!cur) {
      cur = { code: null, title: 'Nội dung', lessons: [] };
      units.push(cur);
    }
    cur.lessons.push({ title: title.slice(0, 200), periods: Math.min(Math.max(periods, 1), 20), plannedWeek: week && week <= 60 ? week : null });
  }
  return units.filter((u) => u.lessons.length > 0 || u.title);
}
