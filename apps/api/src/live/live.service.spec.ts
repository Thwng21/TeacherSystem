import { mergeLiveAnswers, rankPlayers, type LiveEvent, type LiveState } from '@teacheros/shared';
import type { AuthUser } from '../common/types/auth-user';
import { LiveService } from './live.service';

const GAME_ID = '11111111-1111-4111-8111-111111111111';
const CLASS_ID = '22222222-2222-4222-8222-222222222222';
const N = 40;
const sid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

const teacher: AuthUser = { id: 'u-teacher', roles: ['TEACHER'], teacherId: 't1', studentId: null, schoolId: 's', mustChangePassword: false };
const student = (i: number): AuthUser => ({ id: `u-${i}`, roles: ['STUDENT'], teacherId: null, studentId: sid(i), schoolId: 's', mustChangePassword: false });

/** 4 câu trắc nghiệm, đáp án đúng lần lượt 0,1,2,3 */
const data = { items: [0, 1, 2, 3].map((a) => ({ prompt: `q${a}`, options: ['A', 'B', 'C', 'D'], answer: a })) };

function setup() {
  const created: unknown[] = [];
  const prisma = {
    assignment: { findFirst: jest.fn().mockResolvedValue({ id: GAME_ID, teacherId: 't1', title: 'Ôn tập', gameTemplate: 'QUIZ', gameData: data, resultVisibility: 'FULL_IMMEDIATE' }) },
    assignmentClass: { upsert: jest.fn().mockResolvedValue({ id: 'ac1' }) },
    classMember: {
      findMany: jest.fn().mockResolvedValue(
        Array.from({ length: N }, (_, i) => ({ studentNumber: i + 1, student: { id: sid(i), userId: `u-${i}`, user: { profile: { fullName: `Học sinh ${i + 1}` } } } })),
      ),
    },
    submission: {
      groupBy: jest.fn().mockResolvedValue([{ studentId: sid(0), _max: { attemptNo: 2 } }]),
      createMany: jest.fn().mockImplementation(({ data }: { data: unknown[] }) => (created.push(...data), Promise.resolve({ count: data.length }))),
    },
  };
  const access = { assertCanManageClass: jest.fn().mockResolvedValue({ id: CLASS_ID, name: '7A' }) };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const notifications = { notify: jest.fn().mockResolvedValue(0) };
  const svc = new LiveService(prisma as never, access as never, audit as never, notifications as never);
  return { svc, prisma, created, notifications };
}

describe('Thi đấu trực tiếp', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('40 học sinh chơi cùng lúc: xếp hạng, phát trực tiếp, hết giờ ghi kết quả', async () => {
    const { svc, created, notifications } = setup();
    const room = await svc.create(teacher, { gameId: GAME_ID, classId: CLASS_ID, durationSeconds: 60 }, { ip: null, userAgent: null });
    expect(room.status).toBe('LOBBY');
    expect(room.rosterSize).toBe(N);
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ link: `/student/games/live/${room.id}` }));

    // Giáo viên + mọi học sinh mở luồng
    const teacherEvents: LiveState[] = [];
    svc.subscribe(teacher, room.id, 'teacher', (e: LiveEvent) => e.t === 'state' && teacherEvents.push(e.state));
    const meEvents = new Map<number, LiveEvent[]>();
    for (let i = 0; i < N; i++) {
      meEvents.set(i, []);
      svc.subscribe(student(i), room.id, 'student', (e) => meEvents.get(i)!.push(e));
    }
    jest.advanceTimersByTime(300);
    expect(teacherEvents.at(-1)!.players).toHaveLength(N);

    // Phòng chờ: chưa lộ đề
    expect(svc.studentGet(student(0), room.id).data).toBeNull();
    expect(() => svc.progress(student(0), room.id, [0], false)).toThrow('chưa bắt đầu');

    svc.start(teacher, room.id);
    expect(svc.studentGet(student(0), room.id).data).toEqual(data);
    jest.advanceTimersByTime(3000); // đếm ngược

    // Em i làm đúng (i % 5) câu, em có số nhỏ hơn làm trước
    for (let i = 0; i < N; i++) {
      const k = i % 5;
      jest.advanceTimersByTime(50);
      svc.progress(student(i), room.id, [0, 1, 2, 3].map((a, j) => (j < k ? a : null)), false);
    }
    jest.advanceTimersByTime(300);
    const live = teacherEvents.at(-1)!;
    // 8 em đúng 4 câu đứng đầu, trong đó em nộp sớm nhất (em 4) hạng 1
    expect(live.players[0]).toMatchObject({ studentId: sid(4), correct: 4, rank: 1, finished: true });
    expect(live.players.slice(0, 8).every((p) => p.correct === 4)).toBe(true);
    // Mỗi học sinh nhận được dòng của chính mình
    const last = meEvents.get(7)!.filter((e) => e.t === 'state').at(-1) as Extract<LiveEvent, { t: 'state' }>;
    expect(last.me).toMatchObject({ studentId: sid(7), correct: 2 });
    // Gom thay đổi: 40 lần gửi bài không sinh ra 40 lần phát
    expect(teacherEvents.length).toBeLessThan(N);

    // Đã trả lời thì không đổi đáp án được (em 1 sai câu 2 → gửi đè đáp án đúng vẫn bị khóa)
    svc.progress(student(1), room.id, [0, 3, null, null], false);
    svc.progress(student(1), room.id, [0, 1, 2, 3], false);
    jest.advanceTimersByTime(300);
    expect(teacherEvents.at(-1)!.players.find((p) => p.studentId === sid(1))).toMatchObject({ correct: 3 });

    // Hết giờ → kết thúc, ghi một lượt chơi cho mỗi em đã làm
    await jest.advanceTimersByTimeAsync(61_000);
    const end = teacherEvents.at(-1)!;
    expect(end.status).toBe('ENDED');
    expect(end.saved).toBe(true);
    const played = N - N / 5; // em có i % 5 === 0 không làm câu nào
    expect(created).toHaveLength(played);
    expect(created.find((c) => (c as { studentId: string }).studentId === sid(4))).toMatchObject({ autoScore: 10, attemptNo: 1, assignmentClassId: 'ac1' });
    expect(() => svc.progress(student(2), room.id, [0, 1], false)).toThrow('kết thúc');
    // Học sinh xem kết quả của mình
    expect(svc.studentGet(student(4), room.id).result).toMatchObject({ score: 10, correct: 4 });
  });

  it('Cả phòng làm xong thì kết thúc sớm', async () => {
    const { svc } = setup();
    const room = await svc.create(teacher, { gameId: GAME_ID, classId: CLASS_ID, durationSeconds: 600 }, { ip: null, userAgent: null });
    svc.studentGet(student(0), room.id);
    svc.studentGet(student(1), room.id);
    svc.start(teacher, room.id);
    jest.advanceTimersByTime(3000);
    svc.progress(student(0), room.id, [0, 1, 2, 3], false);
    expect(svc.get(teacher, room.id).status).toBe('RUNNING');
    svc.progress(student(1), room.id, [1, null, null, null], true);
    await jest.advanceTimersByTimeAsync(10);
    expect(svc.get(teacher, room.id).status).toBe('ENDED');
  });

  it('Học sinh lớp khác không vào được phòng', async () => {
    const { svc } = setup();
    const room = await svc.create(teacher, { gameId: GAME_ID, classId: CLASS_ID, durationSeconds: 60 }, { ip: null, userAgent: null });
    expect(() => svc.studentGet(student(999), room.id)).toThrow('không dành cho lớp');
    expect(svc.studentList(student(999))).toHaveLength(0);
    expect(svc.studentList(student(3))).toHaveLength(1);
  });

  it('Luật khóa câu và xếp hạng', () => {
    expect(mergeLiveAnswers('QUIZ', [1, null], [2, 3])).toEqual([1, 3]);
    expect(mergeLiveAnswers('MATCHING', [1, null], [2, 3])).toEqual([2, 3]);
    expect(mergeLiveAnswers('WORD_GUESS', ['ab'], ['abc'])).toEqual(['abc']);
    expect(mergeLiveAnswers('WORD_GUESS', ['ab'], ['x'])).toEqual(['ab']);
    const base = { fullName: 'x', studentNumber: 1, total: 4, answered: 4, score: 0, finished: false, online: true };
    const r = rankPlayers([
      { ...base, studentId: 'a', correct: 3, reachedSec: 20 },
      { ...base, studentId: 'b', correct: 3, reachedSec: 10 },
      { ...base, studentId: 'c', correct: 4, reachedSec: 30 },
      { ...base, studentId: 'd', correct: 3, reachedSec: 10 },
    ]);
    expect(r.map((p) => [p.studentId, p.rank])).toEqual([
      ['c', 1],
      ['b', 2],
      ['d', 2],
      ['a', 4],
    ]);
  });
});
