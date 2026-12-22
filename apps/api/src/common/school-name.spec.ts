import { schoolNameOf, withSchoolName } from './school-name';

describe('tên trường của giáo viên', () => {
  it('chưa đặt thì để trống, không mượn tên trường khác', () => {
    expect(schoolNameOf(null)).toBe('');
    expect(schoolNameOf({ bellSchedule: {} }, ['a'])).toBe('');
  });

  it('tên riêng của lớp được ưu tiên, các lớp khác dùng tên chung', () => {
    let p: unknown = withSchoolName({ bellSchedule: 1 }, ' THCS A ');
    p = withSchoolName(p, 'THCS B', 'lop-b');
    expect(schoolNameOf(p, ['lop-a'])).toBe('THCS A');
    expect(schoolNameOf(p, ['lop-b'])).toBe('THCS B');
    expect(p).toMatchObject({ bellSchedule: 1 });
  });

  it('để trống tên riêng thì quay về tên chung', () => {
    const p = withSchoolName(withSchoolName({ schoolName: 'THCS A' }, 'THCS B', 'x'), '', 'x');
    expect(schoolNameOf(p, ['x'])).toBe('THCS A');
  });
});
