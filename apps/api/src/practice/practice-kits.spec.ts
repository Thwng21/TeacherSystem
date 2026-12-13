import { getPracticeKit, kitToPractice, kitTotal, LIB_LESSONS, matchLessonSlug, PRACTICE_KITS, practiceKitsOfGrade, validatePractice } from '@teacheros/shared';

describe('Thư viện phiếu thực hành', () => {
  it('mỗi bài trong danh mục có đúng một phiếu, khoá không trùng', () => {
    expect(PRACTICE_KITS).toHaveLength(LIB_LESSONS.length);
    expect(new Set(PRACTICE_KITS.map((k) => k.key)).size).toBe(PRACTICE_KITS.length);
  });

  it('lớp 6–9 đều là phiếu soạn chi tiết', () => {
    for (const g of [6, 7, 8, 9]) {
      const kits = practiceKitsOfGrade(g);
      expect(kits.length).toBeGreaterThan(10);
      expect(kits.filter((k) => !k.detailed).map((k) => k.key)).toEqual([]);
      for (const k of kits) {
        expect(k.tasks.length).toBeGreaterThanOrEqual(2);
        expect(k.prepare.length).toBeGreaterThan(10);
      }
    }
  });

  it('rubric luôn đủ 10 điểm và phiếu chuyển thành bài thực hành hợp lệ', () => {
    for (const k of PRACTICE_KITS) {
      expect([k.key, kitTotal(k)]).toEqual([k.key, 10]);
      const p = kitToPractice(k);
      expect([k.key, validatePractice(p)]).toEqual([k.key, []]);
      expect(p.steps.at(-1)?.title).toBe('Nộp bài');
      expect(p.steps[0].instruction).toMatch(/^1\. /);
    }
  });

  it('phiếu tự động cho lớp khác dùng đúng công cụ', () => {
    expect(getPracticeKit('tin10-bai19')?.platform).toBe('Python');
    expect(getPracticeKit('tin12-bai7')?.platform).toBe('HTML/CSS');
    expect(getPracticeKit('tin4-bai15')?.platform).toBe('Scratch');
    expect(getPracticeKit('tin10-bai19')?.detailed).toBe(false);
  });

  it('nhận ra bài từ tên trong phân phối chương trình / thời khóa biểu', () => {
    expect(matchLessonSlug(6, 'Bài 11. Định dạng văn bản')).toBe('tin6-bai11');
    expect(matchLessonSlug(8, 'Bai 8a: danh sach')).toBe('tin8-bai8a');
    expect(matchLessonSlug(7, 'Tính toán tự động trên bảng tính')).toBe('tin7-bai7');
    expect(matchLessonSlug(6, 'THỰC HÀNH')).toBeNull();
    expect(matchLessonSlug(6, null)).toBeNull();
  });
});
