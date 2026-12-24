import { lessonState, vnNow } from './office.module';
import { findClashes, type Slot } from './office-records';

const slot = (id: string, over: Partial<Slot> = {}): Slot => ({ id, date: '2026-12-25', startTime: '07:00', endTime: '07:45', classId: `c${id}`, teacherId: `t${id}`, room: null, off: false, ...over });

describe('Giáo vụ', () => {
  it('báo hai lớp chung phòng, không phân biệt cách viết', () => {
    expect(findClashes([slot('1', { room: 'Phòng Tin 1' }), slot('2', { room: ' phòng  tin 1 ', startTime: '07:30', endTime: '08:15' })])).toEqual([{ kind: 'ROOM', a: '1', b: '2' }]);
  });

  it('báo một lớp có hai tiết cùng giờ', () => {
    expect(findClashes([slot('1', { classId: 'x' }), slot('2', { classId: 'x' })])).toEqual([{ kind: 'CLASS', a: '1', b: '2' }]);
  });

  it('không báo khi nối tiếp, khác ngày, tiết nghỉ hoặc chưa ghi phòng', () => {
    const r = { room: 'P1' };
    expect(findClashes([slot('1', r), slot('2', { ...r, startTime: '07:45', endTime: '08:30' }), slot('3', { ...r, date: '2026-12-26' }), slot('4', { ...r, off: true }), slot('5')])).toEqual([]);
  });

  it('trạng thái điểm danh của tiết', () => {
    const now = { date: '2026-12-25', time: '08:00' };
    expect(lessonState(true, '2026-12-25', '07:00', undefined, now)).toBe('OFF');
    expect(lessonState(false, '2026-12-25', '07:00', undefined, now)).toBe('MISSING');
    expect(lessonState(false, '2026-12-25', '09:00', undefined, now)).toBe('UPCOMING');
    expect(lessonState(false, '2026-12-24', '09:00', { status: 'OPEN', marked: 0 }, now)).toBe('MISSING');
    expect(lessonState(false, '2026-12-25', '07:00', { status: 'OPEN', marked: 3 }, now)).toBe('OPEN');
    expect(lessonState(false, '2026-12-25', '07:00', { status: 'FINALIZED', marked: 3 }, now)).toBe('DONE');
  });

  it('ngày giờ theo Việt Nam', () => {
    expect(vnNow(Date.UTC(2026, 11, 24, 18, 5))).toEqual({ date: '2026-12-25', time: '01:05' });
  });
});
