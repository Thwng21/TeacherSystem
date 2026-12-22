import type { Prisma } from '@prisma/client';

export const SCHOOL_NAME_MAX = 200;

interface SchoolPrefs {
  schoolName?: string;
  /** Tên trường riêng cho từng lớp, dành cho giáo viên dạy nhiều trường */
  classSchools?: Record<string, string>;
}

const asPrefs = (p: unknown): SchoolPrefs & Record<string, unknown> => (p && typeof p === 'object' && !Array.isArray(p) ? { ...(p as Record<string, unknown>) } : {});

/**
 * Tên trường do chính giáo viên đặt (Profile.preferences): ưu tiên tên riêng của lớp, rồi tên chung.
 * Chưa đặt → chuỗi rỗng. Không lấy tên trường của hệ thống vì mọi giáo viên tự đăng ký đều nằm chung một trường đó.
 */
export function schoolNameOf(preferences: unknown, classIds: string[] = []): string {
  const p = asPrefs(preferences);
  const own = classIds.map((id) => p.classSchools?.[id]).find(Boolean);
  return own || p.schoolName || '';
}

/** Có classId: chỉ đổi cho lớp đó (để trống = dùng lại tên chung). Không có: đặt tên chung cho mọi lớp. */
export function withSchoolName(preferences: unknown, name: string, classId?: string): Prisma.InputJsonValue {
  const p = asPrefs(preferences);
  const v = name.trim();
  if (classId) {
    const { [classId]: _old, ...rest } = p.classSchools ?? {};
    p.classSchools = v ? { ...rest, [classId]: v } : rest;
  } else {
    p.schoolName = v;
  }
  return p as unknown as Prisma.InputJsonValue;
}
