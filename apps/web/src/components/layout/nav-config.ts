import {
  Armchair,
  BarChart3,
  HeartHandshake,
  MessagesSquare,
  NotebookPen,
  Presentation,
  Share2,
  Star,
  BookMarked,
  BookOpenText,
  CalendarDays,
  ClipboardCheck,
  DatabaseBackup,
  FilePenLine,
  FileQuestion,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  LayoutDashboard,
  ScrollText,
  Settings,
  Sparkles,
  Puzzle,
  Library,
  Users,
  CalendarRange,
  Trophy,
  Bell,
  CalendarX2,
  ChartNoAxesColumn,
  Inbox,
  ListChecks,
  Repeat2,
  type LucideIcon,
} from 'lucide-react';

/** Màu nhấn của biểu tượng trong menu (khớp token trong globals.css). */
export type NavTint = 'sun' | 'sky' | 'coral' | 'leaf' | 'grape' | 'teal' | 'rose' | 'amber' | 'ivory';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  tint?: NavTint;
  /** Có giá trị = phân hệ chưa dùng được, hiển thị "Sắp có", không bấm được. */
  phase?: number;
  /** Khớp chính xác đường dẫn (cho trang tổng quan). */
  exact?: boolean;
  /** Nhãn nhỏ nổi bật, ví dụ "Mới" */
  badge?: string;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const TEACHER_NAV: NavGroup[] = [
  { items: [{ label: 'Tổng quan', href: '/teacher', icon: LayoutDashboard, exact: true, tint: 'sun' }] },
  {
    label: 'Chuẩn bị bài dạy',
    items: [
      { label: 'Thời khóa biểu', href: '/teacher/schedule', icon: CalendarDays, tint: 'sky' },
      { label: 'Phân phối chương trình', href: '/teacher/curriculum', icon: BookMarked, tint: 'teal' },
      { label: 'Giáo án', href: '/teacher/lesson-plans', icon: BookOpenText, tint: 'leaf' },
      { label: 'Tạo đề', href: '/teacher/exams', icon: FilePenLine, tint: 'rose' },
      { label: 'Ngân hàng câu hỏi', href: '/teacher/question-bank', icon: Library, tint: 'leaf' },
    ],
  },
  {
    label: 'Lớp học',
    items: [
      { label: 'Vào tiết', href: '/teacher/lesson', icon: Presentation, tint: 'coral', badge: 'Mới' },
      { label: 'Lớp học', href: '/teacher/classes', icon: GraduationCap, tint: 'amber' },
      { label: 'Học sinh', href: '/teacher/students', icon: Users, tint: 'rose' },
      { label: 'In giấy tờ', href: '/teacher/papers', icon: ScrollText, tint: 'teal', badge: 'Mới' },
      { label: 'Bài tập và kiểm tra', href: '/teacher/assignments', icon: FileQuestion, tint: 'coral', badge: 'Mới' },
      { label: 'Trò chơi học tập', href: '/teacher/games', icon: Gamepad2, tint: 'grape' },
      { label: 'Điểm danh', href: '/teacher/attendance', icon: ClipboardCheck, tint: 'leaf' },
      { label: 'Sơ đồ chỗ ngồi', href: '/teacher/seating', icon: Armchair, tint: 'amber' },
      { label: 'Nề nếp, khen thưởng', href: '/teacher/conduct', icon: Star, tint: 'sun' },
      { label: 'Nhật ký tiết dạy', href: '/teacher/journal', icon: NotebookPen, tint: 'sky' },
    ],
  },
  {
    label: 'Liên lạc',
    items: [
      { label: 'Hỏi đáp', href: '/teacher/questions', icon: MessagesSquare, tint: 'coral' },
      { label: 'Phụ huynh', href: '/teacher/parents', icon: HeartHandshake, tint: 'rose' },
      { label: 'Chia sẻ đồng nghiệp', href: '/teacher/shared', icon: Share2, tint: 'grape' },
      { label: 'Thông báo', href: '/teacher/notifications', icon: Bell, tint: 'teal' },
    ],
  },
  {
    label: 'Học liệu',
    items: [
      { label: 'Kho học liệu', href: '/teacher/library', icon: FolderOpen, tint: 'amber', badge: 'Mới' },
      { label: 'Phòng thực hành', href: '/teacher/scratch', icon: Puzzle, tint: 'coral', badge: 'Mới' },
    ],
  },
  {
    label: 'Đánh giá',
    items: [
      { label: 'Phân tích', href: '/teacher/analytics', icon: BarChart3, tint: 'sky', badge: 'Mới' },
      { label: 'Trợ lý AI', href: '/teacher/ai', icon: Sparkles, tint: 'grape', badge: 'Mới' },
    ],
  },
  { items: [{ label: 'Cài đặt', href: '/teacher/settings', icon: Settings, tint: 'ivory' }] },
];

export const STUDENT_NAV: NavGroup[] = [
  {
    items: [
      { label: 'Tổng quan', href: '/student', icon: LayoutDashboard, exact: true, tint: 'sun' },
      { label: 'Lịch học', href: '/student/schedule', icon: CalendarRange, tint: 'sky' },
      { label: 'Bài tập', href: '/student/assignments', icon: FileQuestion, tint: 'coral' },
      { label: 'Điểm của em', href: '/student/grades', icon: Trophy, tint: 'sun' },
      { label: 'Khen thưởng', href: '/student/conduct', icon: Star, tint: 'sun' },
      { label: 'Thực hành', href: '/student/scratch', icon: Puzzle, tint: 'teal' },
      { label: 'Trò chơi học tập', href: '/student/games', icon: Gamepad2, tint: 'grape' },
      { label: 'Điểm danh', href: '/student/attendance', icon: ClipboardCheck, tint: 'leaf' },
      { label: 'Tài liệu', href: '/student/library', icon: FolderOpen, tint: 'amber' },
      { label: 'Thông báo', href: '/student/notifications', icon: Bell, tint: 'teal' },
    ],
  },
  { items: [{ label: 'Tài khoản', href: '/student/settings', icon: Settings, tint: 'ivory' }] },
];

export const OFFICE_NAV: NavGroup[] = [
  {
    items: [
      { label: 'Hôm nay', href: '/office', icon: ClipboardCheck, exact: true },
      { label: 'Thời khóa biểu', href: '/office/timetable', icon: CalendarDays },
      { label: 'Dạy thay', href: '/office/cover', icon: Repeat2 },
      { label: 'Đơn xin nghỉ học', href: '/office/leaves', icon: CalendarX2 },
      { label: 'Chuyên cần', href: '/office/absences', icon: BarChart3 },
    ],
  },
  {
    label: 'Hồ sơ',
    items: [
      { label: 'Lớp học', href: '/office/classes', icon: GraduationCap },
      { label: 'Học sinh', href: '/office/students', icon: Users },
      { label: 'Kiểm tra hồ sơ', href: '/office/records', icon: FolderOpen },
      { label: 'Thu hồ sơ', href: '/office/collections', icon: ListChecks },
      { label: 'Sĩ số và biến động', href: '/office/numbers', icon: ChartNoAxesColumn },
      { label: 'In giấy tờ', href: '/office/papers', icon: ScrollText },
      { label: 'Sổ văn bản', href: '/office/documents', icon: Inbox },
    ],
  },
  {
    label: 'Liên lạc',
    items: [{ label: 'Gửi thông báo', href: '/office/notices', icon: Bell }],
  },
  { items: [{ label: 'Cài đặt', href: '/office/settings', icon: Settings }] },
];

export const ADMIN_NAV: NavGroup[] = [
  {
    items: [
      { label: 'Tài khoản', href: '/admin', icon: Users, exact: true, tint: 'rose' },
      { label: 'Tổng quan & dung lượng', href: '/admin/overview', icon: LayoutDashboard, tint: 'teal' },
      { label: 'Nội dung', href: '/admin/content', icon: FolderOpen, tint: 'grape' },
      { label: 'Sao lưu & kho tệp', href: '/admin/backup', icon: DatabaseBackup, tint: 'leaf', badge: 'Mới' },
      { label: 'Năm học & trường', href: '/admin/academic-years', icon: CalendarDays, tint: 'sky' },
      { label: 'Nhật ký hoạt động', href: '/admin/audit', icon: ScrollText, tint: 'amber' },
    ],
  },
  { items: [{ label: 'Cài đặt', href: '/admin/settings', icon: Settings, tint: 'ivory' }] },
];
