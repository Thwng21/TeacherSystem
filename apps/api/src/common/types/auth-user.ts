import type { RoleCode } from '@prisma/client';

/** Người dùng đã xác thực, được JwtAuthGuard nạp lại từ DB ở mỗi request. */
export interface AuthUser {
  id: string;
  roles: RoleCode[];
  teacherId: string | null;
  studentId: string | null;
  schoolId: string | null;
  mustChangePassword: boolean;
}

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export const isAdmin = (u: Pick<AuthUser, 'roles'>): boolean => u.roles.includes('SYSTEM_ADMIN');
export const isTeacher = (u: Pick<AuthUser, 'roles'>): boolean => u.roles.includes('TEACHER');
/** Giáo vụ luôn là tài khoản riêng; tài khoản có hồ sơ giáo viên thì vẫn chỉ thấy lớp được phân công. */
export const isOffice = (u: Pick<AuthUser, 'roles' | 'teacherId' | 'schoolId'>): boolean => u.roles.includes('OFFICE') && !u.teacherId && !!u.schoolId;
export const isStudent = (u: Pick<AuthUser, 'roles'>): boolean => u.roles.includes('STUDENT');
