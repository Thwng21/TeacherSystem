import { searchStudents } from '@teacheros/shared';

describe('tìm học sinh', () => {
  const rows = [
    { studentId: '1', studentCode: 'HS240015', fullName: 'Nguyễn Văn An' },
    { studentId: '2', studentCode: 'HS240115', fullName: 'Trần Thị Ánh' },
    { studentId: '3', studentCode: 'HS240003', fullName: 'Đỗ Minh Đức' },
    { studentId: '4', studentCode: 'HS240004', fullName: 'Nguyễn Văn An' },
  ];
  const ids = (q: string) => searchStudents(rows, q).map((r) => r.studentId);
  it('theo số cuối của mã, theo tên không dấu', () => {
    expect(ids('hs240003')).toEqual(['3']);
    expect(ids('015')).toEqual(['1']);
    expect(ids('15')).toEqual(['1', '2']);
    expect(ids('duc')).toEqual(['3']);
    expect(ids('do minh')).toEqual(['3']);
    expect(ids('')).toHaveLength(4);
    expect(ids('zzz')).toEqual([]);
  });
});
