import type { RegisterStudent } from './api';

/** Sĩ số tối đa theo Điều lệ trường học: tiểu học 35, THCS và THPT 45 */
export const maxClassSize = (grade: number) => (grade <= 5 ? 35 : 45);

interface Count {
  all: number;
  male: number;
  female: number;
  unknown: number;
}
const count = (list: RegisterStudent[]): Count => {
  const male = list.filter((s) => s.gender === 'MALE').length;
  const female = list.filter((s) => s.gender === 'FEMALE').length;
  return { all: list.length, male, female, unknown: list.length - male - female };
};
const unique = (list: RegisterStudent[]) => [...new Map(list.map((s) => [s.id, s])).values()];

/** Thống kê từ danh sách học sinh. Một em học hai lớp là hai dòng: theo lớp tính cả hai, theo khối và toàn trường tính một. */
export function countStudents(students: RegisterStudent[], year: string | null) {
  // Năm bắt đầu của năm học, vd "2026-2027" → 2026; vào lớp 1 lúc 6 tuổi
  const start = Number(/20\d{2}/.exec(year ?? '')?.[0] ?? new Date().getFullYear());
  const group = <K>(key: (s: RegisterStudent) => K) => {
    const m = new Map<K, RegisterStudent[]>();
    for (const s of students) m.set(key(s), [...(m.get(key(s)) ?? []), s]);
    return m;
  };
  const classes = [...group((s) => s.classId).entries()].map(([id, list]) => ({ id, name: list[0].className, grade: list[0].gradeLevel, ...count(list) }));
  const grades = [...group((s) => s.gradeLevel).entries()]
    .sort(([a], [b]) => a - b)
    .map(([grade, rows]) => {
      const list = unique(rows);
      const birthYear = start - grade - 5;
      const born = list.filter((s) => s.dateOfBirth).map((s) => Number(s.dateOfBirth!.slice(0, 4)));
      const n = classes.filter((c) => c.grade === grade).length;
      return {
        grade,
        classes: n,
        ...count(list),
        average: Math.round((rows.length / n) * 10) / 10,
        birthYear,
        onAge: born.filter((y) => y === birthYear).length,
        older: born.filter((y) => y < birthYear).length,
        younger: born.filter((y) => y > birthYear).length,
        noDob: list.length - born.length,
      };
    });
  const people = unique(students);
  const off = (s: RegisterStudent) => Math.abs(Number(s.dateOfBirth!.slice(0, 4)) - (start - s.gradeLevel - 5));
  return {
    classes,
    grades,
    total: count(students),
    people: count(people),
    unique: people.length,
    oddAge: people.filter((s) => s.dateOfBirth && off(s) > 0).sort((a, b) => off(b) - off(a)),
  };
}
