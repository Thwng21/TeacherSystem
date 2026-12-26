import { BadRequestException, ForbiddenException, StreamableFile } from '@nestjs/common';
import { Transform } from 'class-transformer';
import type { AuthUser } from '../common/types/auth-user';

export const YMD = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const DAY = 86400_000;
export const ymdOf = (d: Date) => d.toISOString().slice(0, 10);
export const dmy = (ymd: string) => ymd.split('-').reverse().join('/');
export const vi = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true });
/** Hôm nay theo giờ Việt Nam */
export const todayVN = () => ymdOf(new Date(Date.now() + 7 * 3600_000));

export function toDay(ymd: string): Date {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || ymdOf(d) !== ymd) throw new BadRequestException('Ngày không tồn tại');
  return d;
}

export function toRange(from: string, to: string, maxDays: number): { from: Date; to: Date } {
  const r = { from: toDay(from), to: toDay(to) };
  if (r.to < r.from) throw new BadRequestException('Ngày kết thúc phải từ ngày bắt đầu trở đi');
  if (r.to.getTime() - r.from.getTime() > maxDays * DAY) throw new BadRequestException(`Khoảng thời gian dài quá ${maxDays} ngày, kiểm tra lại năm đã nhập`);
  return r;
}

export function schoolOf(user: AuthUser): string {
  if (!user.schoolId) throw new ForbiddenException('Tài khoản chưa gắn với trường nào');
  return user.schoolId;
}

/** Cắt khoảng trắng thừa; ô bỏ trống gửi null cũng thành chuỗi rỗng */
export const Clean = () => Transform(({ value }) => (typeof value === 'string' ? value.normalize('NFC').replace(/[ \t]+/g, ' ').trim() : value === null ? '' : value));

export const xlsx = (buffer: Buffer, name: string) =>
  new StreamableFile(buffer, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', disposition: `attachment; filename="${name}.xlsx"`, length: buffer.length });

export interface LeaveSpan {
  fromDate: Date;
  toDate: Date;
  periods: number[];
}

/** Đơn nghỉ có phủ tiết này không. Không ghi tiết nào = nghỉ cả ngày. */
export const covers = (l: LeaveSpan, date: Date, period: number | null) => l.fromDate <= date && date <= l.toDate && (!l.periods.length || period === null || l.periods.includes(period));

/** Hai đơn của cùng một người chồng lên nhau */
export const spansMeet = (a: LeaveSpan, b: LeaveSpan) => a.fromDate <= b.toDate && b.fromDate <= a.toDate && (!a.periods.length || !b.periods.length || a.periods.some((p) => b.periods.includes(p)));

export const cleanPeriods = (p: number[] | undefined) => [...new Set(p ?? [])].sort((a, b) => a - b);

export const spanText = (from: Date, to: Date, periods: number[]) =>
  `${from.getTime() === to.getTime() ? `ngày ${dmy(ymdOf(from))}` : `từ ${dmy(ymdOf(from))} đến ${dmy(ymdOf(to))}`}${periods.length ? `, tiết ${periods.join(', ')}` : ''}`;
