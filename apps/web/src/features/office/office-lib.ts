import { givenName } from '@/lib/format';
import type { RegisterStudent } from './api';

const DAY = 86400_000;
export const todayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const addDays = (ymd: string, n: number) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10);
export const mondayOf = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7));
export const dmy = (ymd: string) => ymd.split('-').reverse().join('/');
export const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

/** Xếp theo TÊN trước, rồi mới tới họ đệm, như danh sách ở trường */
export const byGivenName = (a: { fullName: string }, b: { fullName: string }) => givenName(a.fullName).localeCompare(givenName(b.fullName), 'vi') || a.fullName.localeCompare(b.fullName, 'vi');

export interface Candidate extends RegisterStudent {
  sbd: string;
}

/** Chia phòng thi: xếp ABC theo tên, đánh số báo danh liên tục, các phòng chênh nhau tối đa một em. */
export function makeRooms(students: RegisterStudent[], perRoom: number, prefix: string): Candidate[][] {
  const unique = [...new Map(students.map((s) => [s.id, s])).values()].sort(byGivenName);
  if (!unique.length) return [];
  const width = Math.max(3, String(unique.length).length);
  const list = unique.map((s, i) => ({ ...s, sbd: `${prefix}${String(i + 1).padStart(width, '0')}` }));
  const n = Math.ceil(list.length / Math.max(1, perRoom));
  const base = Math.floor(list.length / n);
  const extra = list.length % n;
  const rooms: Candidate[][] = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    const size = base + (i < extra ? 1 : 0);
    rooms.push(list.slice(at, at + size));
    at += size;
  }
  return rooms;
}
