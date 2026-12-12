import { randomInt } from 'node:crypto';
import {
  buildStudentCodePrefix,
  formatStudentCode,
  generateClassCode,
  nextStudentSequence,
  STUDENT_CODE_PATTERN,
} from './student-code';

describe('student code', () => {
  it('builds prefix from school code and academic year start', () => {
    expect(buildStudentCodePrefix('thcs', new Date('2026-09-05T00:00:00Z'))).toBe('THCS26');
  });

  it('starts at 1 when there are no codes', () => {
    expect(nextStudentSequence('THCS26', [])).toBe(1);
  });

  it('continues after the highest numeric suffix and ignores foreign/custom codes', () => {
    const codes = ['THCS260001', 'THCS260007', 'THCS250099', 'THCS26ABC', 'HS2026001'];
    expect(nextStudentSequence('THCS26', codes)).toBe(8);
  });

  it('formats with 4-digit padding and grows past 9999', () => {
    expect(formatStudentCode('THCS26', 1)).toBe('THCS260001');
    expect(formatStudentCode('THCS26', 12345)).toBe('THCS2612345');
    expect(() => formatStudentCode('THCS26', 0)).toThrow();
  });

  it('produces codes matching the login pattern', () => {
    expect(STUDENT_CODE_PATTERN.test(formatStudentCode('THPTNT26', 42))).toBe(true);
  });

  it('generates unambiguous class codes', () => {
    for (let i = 0; i < 100; i++) {
      const code = generateClassCode(randomInt);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });
});
