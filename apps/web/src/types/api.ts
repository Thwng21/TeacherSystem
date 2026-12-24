/** Kiểu dữ liệu phản hồi API (khớp với apps/api). */

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'PENDING';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type MembershipStatus = 'ACTIVE' | 'TRANSFERRED' | 'LEFT';
export type TimetableStatus = 'SCHEDULED' | 'TAUGHT' | 'CANCELLED' | 'RESCHEDULED' | 'MAKEUP';

export interface Term {
  id: string;
  name: string;
  order: number;
  startDate: string;
  endDate: string;
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  terms: Term[];
  _count?: { classes: number };
}

export interface School {
  id: string;
  code: string;
  name: string;
  address: string | null;
  timezone: string;
}

export interface ClassTeacher {
  id: string;
  teacherId: string;
  role: 'SUBJECT_TEACHER' | 'HOMEROOM_TEACHER';
  subject: string;
  name: string;
}

export interface ClassItem {
  id: string;
  name: string;
  gradeLevel: number;
  code: string;
  room: string | null;
  description: string | null;
  academicYear: { id: string; name: string; isCurrent: boolean };
  /** null = lớp học cả năm */
  term: { id: string; name: string; order: number } | null;
  studentCount: number;
  teachers: ClassTeacher[];
  createdAt: string;
}

export interface ClassDetail extends ClassItem {
  accounts: { neverLoggedIn: number; inactive: number };
}

/** Phụ huynh / người giám hộ của học sinh */
export interface Guardian {
  relation: string;
  name: string;
  phone: string;
}

export interface RosterRow {
  memberId: string;
  studentId: string;
  studentNumber: number | null;
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  membershipStatus: MembershipStatus;
  joinedAt: string;
  leftAt: string | null;
  accountStatus: AccountStatus;
  locked: boolean;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
  /** Không có khi máy chủ chưa cập nhật bản mới */
  guardians?: Guardian[];
}

export interface StudentListItem {
  id: string;
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  accountStatus: AccountStatus;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
  classes: { id: string; name: string; gradeLevel: number }[];
}

export interface StudentDetail {
  id: string;
  studentCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  accountStatus: AccountStatus;
  locked: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  contact: { phone: string | null; address: string | null; note: string | null; guardians: Guardian[] };
  memberships: {
    id: string;
    status: MembershipStatus;
    joinedAt: string;
    leftAt: string | null;
    studentNumber: number | null;
    class: { id: string; name: string; gradeLevel: number; academicYear: string; archived: boolean };
  }[];
}

export interface EnrollResult {
  credentials: import('@teacheros/shared').StudentCredential[];
  enrolled: { studentId: string; studentCode: string; fullName: string }[];
  skipped: { studentCode: string; fullName: string; reason: string }[];
}

export interface ImportResponse {
  dryRun: boolean;
  totalRows: number;
  validRows: { row: number; fullName: string; dateOfBirth: string | null; gender: Gender | null; studentCode: string | null; hasPassword?: boolean; guardians?: Guardian[] }[];
  errors: { row: number; message: string }[];
  result: EnrollResult | null;
}

export interface LessonSummary {
  id: string;
  date?: string;
  period: number;
  startTime: string;
  endTime: string;
  room: string | null;
  subject: string;
  status: TimetableStatus;
  class: { id: string; name: string };
  curriculumLesson: { title: string } | null;
  lessonPlan?: { id: string; title: string } | null;
}

export interface TeacherDashboard {
  today: string;
  timezone: string;
  academicYear: { id: string; name: string } | null;
  currentTerm: { id: string; name: string } | null;
  totals: { classes: number; students: number; accountsPendingFirstLogin: number; inactiveAccounts: number; lessonsToday: number };
  classes: { id: string; name: string; gradeLevel: number; room: string | null; studentCount: number; neverLoggedIn: number; inactive: number }[];
  todayLessons: LessonSummary[];
  nextLesson: LessonSummary | null;
  tasks: { kind: string; severity: 'info' | 'warning'; title: string; detail: string; href: string }[];
  recentActivity: { id: string; action: string; entityType: string; entityId: string | null; metadata: Record<string, unknown>; createdAt: string }[];
}

export type StudentFeedKind = 'assignment' | 'practice' | 'game' | 'library' | 'lesson' | 'grade';
export interface StudentFeedItem {
  id: string;
  kind: StudentFeedKind;
  title: string;
  className: string;
  teacher: string | null;
  at: string;
  dueAt: string | null;
  href: string;
  /** chỉ với bài được giao: todo / done / overdue / closed */
  state: 'todo' | 'done' | 'overdue' | 'closed' | null;
  score?: number | null;
  maxScore?: number;
  hasComment?: boolean;
}

export interface StudentDashboard {
  today: string;
  feed: StudentFeedItem[];
  todo: StudentFeedItem[];
  classes: { id: string; name: string; gradeLevel: number; academicYear: string; room: string | null; teachers: { role: string; subject: string; name: string }[] }[];
  todayLessons: LessonSummary[];
}

export interface AdminUser {
  id: string;
  email: string | null;
  username: string | null;
  status: AccountStatus;
  locked: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  fullName: string | null;
  title: string | null;
  roles: ('SYSTEM_ADMIN' | 'TEACHER' | 'STUDENT' | 'OFFICE')[];
}

export interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
  actor: { id: string; login: string | null; fullName: string | null } | null;
}

export interface TeacherOption {
  id: string;
  schoolId: string;
  email: string | null;
  fullName: string | null;
  displayName: string | null;
  title: string | null;
  subjects: string[];
  activeClassCount: number;
}
