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

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Có giá trị = phân hệ chưa dùng được, hiển thị "Sắp có", không bấm được. */
  phase?: number;
  /** Khớp chính xác đường dẫn (cho trang tổng quan). */
  exact?: boolean;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const TEACHER_NAV: NavGroup[] = [
  { items: [{ label: 'Tổng quan', href: '/teacher', icon: LayoutDashboard, exact: true }] },
  {
    label: 'Chuẩn bị bài dạy',
    items: [
      { label: 'Thời khóa biểu', href: '/teacher/schedule', icon: CalendarDays },
      { label: 'Phân phối chương trình', href: '/teacher/curriculum', icon: BookMarked },
      { label: 'Giáo án', href: '/teacher/lesson-plans', icon: BookOpenText },
      { label: 'Tạo đề', href: '/teacher/exams', icon: FilePenLine },
      { label: 'Ngân hàng câu hỏi', href: '/teacher/question-bank', icon: Library },
    ],
  },
  {
    label: 'Lớp học',
    items: [
      { label: 'Vào tiết', href: '/teacher/lesson', icon: Presentation },
      { label: 'Lớp học', href: '/teacher/classes', icon: GraduationCap },
      { label: 'Học sinh', href: '/teacher/students', icon: Users },
      { label: 'In giấy tờ', href: '/teacher/papers', icon: ScrollText },
      { label: 'Bài tập và kiểm tra', href: '/teacher/assignments', icon: FileQuestion },
      { label: 'Trò chơi học tập', href: '/teacher/games', icon: Gamepad2 },
      { label: 'Điểm danh', href: '/teacher/attendance', icon: ClipboardCheck },
      { label: 'Sơ đồ chỗ ngồi', href: '/teacher/seating', icon: Armchair },
      { label: 'Nề nếp, khen thưởng', href: '/teacher/conduct', icon: Star },
      { label: 'Nhật ký tiết dạy', href: '/teacher/journal', icon: NotebookPen },
    ],
  },
  {
    label: 'Liên lạc',
    items: [
      { label: 'Hỏi đáp', href: '/teacher/questions', icon: MessagesSquare },
      { label: 'Phụ huynh', href: '/teacher/parents', icon: HeartHandshake },
      { label: 'Chia sẻ đồng nghiệp', href: '/teacher/shared', icon: Share2 },
      { label: 'Thông báo', href: '/teacher/notifications', icon: Bell },
    ],
  },
  {
    label: 'Học liệu',
    items: [
      { label: 'Kho học liệu', href: '/teacher/library', icon: FolderOpen },
      { label: 'Phòng thực hành', href: '/teacher/scratch', icon: Puzzle },
    ],
  },
  {
    label: 'Đánh giá',
    items: [
      { label: 'Phân tích', href: '/teacher/analytics', icon: BarChart3 },
      { label: 'Trợ lý AI', href: '/teacher/ai', icon: Sparkles },
    ],
  },
  { items: [{ label: 'Cài đặt', href: '/teacher/settings', icon: Settings }] },
];

export const STUDENT_NAV: NavGroup[] = [
  {
    items: [
      { label: 'Tổng quan', href: '/student', icon: LayoutDashboard, exact: true },
      { label: 'Lịch học', href: '/student/schedule', icon: CalendarRange },
      { label: 'Bài tập', href: '/student/assignments', icon: FileQuestion },
      { label: 'Điểm của em', href: '/student/grades', icon: Trophy },
      { label: 'Khen thưởng', href: '/student/conduct', icon: Star },
      { label: 'Thực hành', href: '/student/scratch', icon: Puzzle },
      { label: 'Trò chơi học tập', href: '/student/games', icon: Gamepad2 },
      { label: 'Điểm danh', href: '/student/attendance', icon: ClipboardCheck },
      { label: 'Tài liệu', href: '/student/library', icon: FolderOpen },
      { label: 'Thông báo', href: '/student/notifications', icon: Bell },
    ],
  },
  { items: [{ label: 'Tài khoản', href: '/student/settings', icon: Settings }] },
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
      { label: 'Tài khoản', href: '/admin', icon: Users, exact: true },
      { label: 'Tổng quan & dung lượng', href: '/admin/overview', icon: LayoutDashboard },
      { label: 'Nội dung', href: '/admin/content', icon: FolderOpen },
      { label: 'Sao lưu & kho tệp', href: '/admin/backup', icon: DatabaseBackup },
      { label: 'Năm học & trường', href: '/admin/academic-years', icon: CalendarDays },
      { label: 'Nhật ký hoạt động', href: '/admin/audit', icon: ScrollText },
    ],
  },
  { items: [{ label: 'Cài đặt', href: '/admin/settings', icon: Settings }] },
];
