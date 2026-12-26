/**
 * @teacheros/shared — hằng số và kiểu dữ liệu dùng chung giữa web và api.
 * Chỉ chứa code thuần TypeScript, không phụ thuộc framework.
 */

export const ROLE_CODES = ['SYSTEM_ADMIN', 'TEACHER', 'STUDENT', 'OFFICE'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'LOCKED', 'PENDING'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GENDERS)[number];

export const CLASS_MEMBER_STATUSES = ['ACTIVE', 'TRANSFERRED', 'LEFT'] as const;
export type ClassMemberStatus = (typeof CLASS_MEMBER_STATUSES)[number];

export const TEACHER_CLASS_ROLES = ['SUBJECT_TEACHER', 'HOMEROOM_TEACHER'] as const;
export type TeacherClassRole = (typeof TEACHER_CLASS_ROLES)[number];

/** Khối lớp được hỗ trợ: Tin học THCS (6–9) và THPT (10–12). */
export const GRADE_LEVELS = [6, 7, 8, 9, 10, 11, 12] as const;
export const MIN_GRADE = 6;
export const MAX_GRADE = 12;

/** Chính sách mật khẩu: 8–72 ký tự, có chữ và số. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const PASSWORD_PATTERN = /^(?=.*[A-Za-zÀ-ỹ])(?=.*\d).{8,72}$/;
export const PASSWORD_RULE_MESSAGE = 'Mật khẩu 8–72 ký tự, gồm cả chữ và số';

export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

/** Thông tin phiên đăng nhập trả về cho client. */
export interface SessionUser {
  id: string;
  email: string | null;
  username: string | null;
  roles: RoleCode[];
  mustChangePassword: boolean;
  fullName: string;
  displayName: string | null;
  title: string | null;
  /** Tên trường giáo viên tự đặt; rỗng = chưa đặt */
  schoolName: string;
  /** Trang mở ra sau khi đăng nhập và các mục menu đã ẩn (giáo viên, đặt ở trang Cài đặt) */
  startPage?: string;
  hiddenNav?: string[];
  avatarUrl: string | null;
  teacherId: string | null;
  studentId: string | null;
  schoolId: string | null;
}

export interface AuthResponse {
  accessToken: string;
  /** Số giây đến khi access token hết hạn. */
  expiresIn: number;
  user: SessionUser;
}

/** Trạng thái mở đăng ký giáo viên (GET /auth/registration). */
export interface RegistrationInfo {
  enabled: boolean;
  /** true khi hệ thống chưa có giáo viên nào: người đăng ký sẽ là quản trị. */
  firstAccount: boolean;
  /** true khi tài khoản đăng ký (không phải đầu tiên) phải chờ quản trị duyệt. */
  requiresApproval: boolean;
}

/** Kết quả POST /auth/register/teacher: tài khoản đầu tiên được đăng nhập ngay, các tài khoản sau chờ duyệt. */
export type RegisterResult = ({ pending: false } & AuthResponse) | { pending: true; message: string };

/** Thông tin đăng nhập cấp cho học sinh — chỉ trả về MỘT lần, không lưu ở đâu cả. */
export interface StudentCredential {
  studentId: string;
  studentCode: string;
  fullName: string;
  className?: string;
  temporaryPassword: string;
}

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
  requestId?: string;
}

export const ROLE_LABELS: Record<RoleCode, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  TEACHER: 'Giáo viên',
  STUDENT: 'Học sinh',
  OFFICE: 'Giáo vụ',
};

export const GENDER_LABELS: Record<Gender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

export * from './games';
export * from './live';
export * from './exam-import';
export * from './assessment-import';
export * from './ai';
export * from './assessment';
export * from './practice';
export * from './practice-kits';
export * from './practice-kit-library';
export * from './exam-layout';
export * from './exam-templates';
export * from './word-mht';
export * from './algo-sim';
export * from './library-catalog';
export * from './exam-fill';
export * from './exam-codes';
export * from './exam-prompt';
export * from './note-runs';
export * from './bell-schedule';
export * from './question-bank';
export * from './omr';
export * from './student-search';
export * from './conduct';
export * from './seating';
export * from './groups';
export * from './user-settings';
