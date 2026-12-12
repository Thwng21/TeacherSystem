import { compareVietnameseNames, givenName, normalizeName, nowTimeInTimezone, todayInTimezone } from './text';

describe('text utils', () => {
  it('normalizes whitespace and unicode', () => {
    expect(normalizeName('  Nguyễn   Văn  An ')).toBe('Nguyễn Văn An');
    // "ễ" dạng tổ hợp (NFD) → NFC
    expect(normalizeName('Nguyễn')).toBe('Nguyễn');
  });

  it('extracts the given name', () => {
    expect(givenName('Trần Thị Mai Anh')).toBe('Anh');
  });

  it('sorts Vietnamese names by given name first', () => {
    const names = ['Lê Thị Bình', 'Nguyễn Văn An', 'Phạm Minh Ánh', 'Đỗ Văn An'];
    const sorted = [...names].sort(compareVietnameseNames);
    expect(sorted[0]).toBe('Đỗ Văn An');
    expect(sorted[1]).toBe('Nguyễn Văn An');
    expect(sorted[sorted.length - 1]).toBe('Lê Thị Bình');
  });

  it('computes the local date in Asia/Ho_Chi_Minh', () => {
    // 2026-12-11T18:30Z = 01:30 ngày 12/12 tại Việt Nam
    const d = todayInTimezone('Asia/Ho_Chi_Minh', new Date('2026-12-11T18:30:00Z'));
    expect(d.toISOString()).toBe('2026-12-12T00:00:00.000Z');
    expect(nowTimeInTimezone('Asia/Ho_Chi_Minh', new Date('2026-12-11T18:30:00Z'))).toBe('01:30');
  });
});
