import { draftJournal, lessonAt } from './lesson-draft';

const an = { studentId: '1', fullName: 'Nguyễn Văn An' };
const binh = { studentId: '2', fullName: 'Trần Thị Bình' };
const none = { attendance: [], conduct: [], oral: [], given: [] };

describe('nháp nhật ký', () => {
  it('không có gì thì để trống, không bịa', () => {
    expect(draftJournal(none)).toEqual({ observations: '', issues: '', homework: '', studentNotes: [] });
  });

  it('gom bài cũ, khen, nhắc nhở, vắng muộn và bài giao', () => {
    const d = draftJournal({
      attendance: [{ ...an, status: 'LATE' }, { ...binh, status: 'UNEXCUSED_ABSENT' }],
      conduct: [{ ...an, points: 1, reason: 'Phát biểu' }, { ...an, points: 2, reason: 'Giúp bạn' }, { ...binh, points: -1, reason: 'Nói chuyện riêng' }, { ...binh, points: -1, reason: 'Nói chuyện riêng' }],
      oral: [{ ...an, score: 8.5 }, { ...binh, score: 4 }],
      given: [{ title: 'Phiếu 3', dueAt: new Date('2026-12-25T17:30:00Z') }],
    });
    expect(d.observations).toBe('Kiểm tra bài cũ: Văn An 8,5, Thị Bình 4. Tuyên dương: Văn An.');
    expect(d.issues).toBe('Vắng không phép: Thị Bình. Đi muộn: Văn An.');
    expect(d.homework).toBe('Phiếu 3 (hạn 26/12)');
    expect(d.studentNotes).toEqual([{ ...binh, note: 'Nói chuyện riêng; Kiểm tra bài cũ 4 điểm' }]);
  });

  it('hai tiết trong ngày: việc thuộc tiết đang diễn ra', () => {
    const l = [{ id: 'b', start: new Date('2026-12-23T07:50:00+07:00') }, { id: 'a', start: new Date('2026-12-23T07:00:00+07:00') }];
    expect(lessonAt(l, new Date('2026-12-23T07:20:00+07:00'))).toBe('a');
    expect(lessonAt(l, new Date('2026-12-23T07:45:00+07:00'))).toBe('b');
    expect(lessonAt(l, new Date('2026-12-23T06:00:00+07:00'))).toBe('a');
    expect(lessonAt([], new Date())).toBeNull();
  });
});
