'use client';

import { Fragment, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, LogOut, Menu as MenuIcon, Search, Settings, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '@/features/auth/auth-api';
import { HelpButton } from '@/features/lesson/help-button';
import { NotificationBell } from '@/features/notifications/notification-ui';
import { useSession } from '@/features/auth/session-store';
import { longDate } from '@/lib/format';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useUi } from './ui-store';

const SEGMENT_LABELS: Record<string, string> = {
  teacher: 'Giảng dạy',
  student: 'Học tập',
  admin: 'Quản trị',
  office: 'Giáo vụ',
  timetable: 'Thời khóa biểu',
  absences: 'Chuyên cần',
  cover: 'Dạy thay',
  leaves: 'Đơn xin nghỉ học',
  collections: 'Thu hồ sơ',
  numbers: 'Sĩ số và biến động',
  documents: 'Sổ văn bản',
  records: 'Kiểm tra hồ sơ',
  papers: 'In giấy tờ',
  invite: 'Giấy mời phụ huynh',
  notices: 'Gửi thông báo',
  classes: 'Lớp học',
  students: 'Học sinh',
  settings: 'Cài đặt',
  'academic-years': 'Năm học & trường',
  audit: 'Nhật ký hoạt động',
  schedule: 'Thời khóa biểu',
  games: 'Trò chơi học tập',
  new: 'Tạo mới',
  notifications: 'Thông báo',
  analytics: 'Phân tích',
  ai: 'Trợ lý AI',
  play: 'Chơi',
  attendance: 'Điểm danh',
  assignments: 'Bài tập và kiểm tra',
  gradebook: 'Sổ điểm',
  print: 'In đề',
  curriculum: 'Phân phối chương trình',
  'lesson-plans': 'Giáo án',
  exams: 'Tạo đề',
  live: 'Thi đấu trực tiếp',
  library: 'Kho học liệu',
  'mo-phong': 'Mô phỏng thuật toán',
  scratch: 'Phòng thực hành',
  'oral-check': 'Kiểm tra bài cũ',
  grades: 'Điểm của em',
  overview: 'Tổng quan & dung lượng',
  content: 'Nội dung',
  backup: 'Sao lưu & kho tệp',
  'question-bank': 'Ngân hàng câu hỏi',
  matrix: 'Tạo đề từ ma trận',
  sheet: 'Phiếu trả lời',
  scan: 'Chấm phiếu bằng camera',
  journal: 'Nhật ký tiết dạy',
  lesson: 'Vào tiết',
  seating: 'Sơ đồ chỗ ngồi',
  conduct: 'Nề nếp & khen thưởng',
  parents: 'Phụ huynh',
  shared: 'Chia sẻ đồng nghiệp',
  questions: 'Hỏi đáp',
  monitor: 'Theo dõi làm bài',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Breadcrumb() {
  const pathname = usePathname();
  const parts = pathname.split('/').filter(Boolean);
  const crumbs = parts.map((p, i) => ({
    href: `/${parts.slice(0, i + 1).join('/')}`,
    label: UUID.test(p) ? 'Chi tiết' : (SEGMENT_LABELS[p] ?? p),
  }));
  if (crumbs.length === 1) crumbs.push({ href: crumbs[0].href, label: parts[0] === 'office' ? 'Hôm nay' : 'Tổng quan' });
  return (
    <nav aria-label="Đường dẫn" className="hidden min-w-0 items-center gap-1.5 text-[13px] md:flex">
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1;
        return (
          <Fragment key={`${c.href}-${i}`}>
            {i > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0 text-ivory-300" />}
            {last ? (
              <span aria-current="page" className="truncate font-medium text-ink">
                {c.label}
              </span>
            ) : (
              <Link href={c.href} className="truncate text-subtle hover:text-ink">
                {c.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}

function StudentSearch({ area }: { area: 'teacher' | 'office' }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(`/${area}/students${term ? `?search=${encodeURIComponent(term)}` : ''}`);
  };
  return (
    <form role="search" onSubmit={submit} className="relative hidden sm:block">
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
      <label htmlFor="global-search" className="sr-only">
        Tìm học sinh theo tên hoặc mã
      </label>
      <input
        id="global-search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Tìm học sinh…"
        className="h-9 w-56 rounded-xs border border-ivory-300 bg-white pl-8 pr-3 text-[13px] placeholder:text-subtle focus:w-72 focus:border-navy-700 focus:outline-none transition-[width]"
      />
    </form>
  );
}

export function Topbar({ area }: { area: 'teacher' | 'student' | 'admin' | 'office' }) {
  const { user } = useSession();
  const router = useRouter();
  const setMobileNav = useUi((s) => s.setMobileNav);

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      toast.error('Không liên hệ được máy chủ, phiên trên máy này đã được xóa.');
    }
    router.replace('/login');
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ivory-200 bg-ivory-50/90 px-4 backdrop-blur md:px-8">
      <button
        type="button"
        className="-ml-1 rounded-xs p-2 text-muted hover:bg-ivory-100 lg:hidden"
        aria-label="Mở menu điều hướng"
        onClick={() => setMobileNav(true)}
      >
        <MenuIcon aria-hidden className="size-5" />
      </button>
      <Breadcrumb />
      <div className="flex-1" />
      <time className="hidden text-[13px] text-subtle xl:block" suppressHydrationWarning>
        {longDate()}
      </time>
      {(area === 'teacher' || area === 'office') && <StudentSearch area={area} />}
      {area === 'student' && <HelpButton />}
      {area !== 'office' && <NotificationBell area={area} />}
      <Menu
        label="Tài khoản"
        trigger={
          <span className="flex items-center gap-2">
            <UserRound aria-hidden className="size-[18px]" />
            <span className="hidden max-w-36 truncate text-[13px] font-medium text-ink md:inline">{user?.displayName ?? user?.fullName}</span>
          </span>
        }
      >
        {(close) => (
          <>
            <div className="border-b border-ivory-200 px-3 pb-2 pt-1">
              <p className="truncate text-sm font-medium">{user?.fullName}</p>
              <p className="truncate text-[12px] text-subtle">{user?.email ?? user?.username}</p>
            </div>
            <MenuItem
              onSelect={() => {
                close();
                router.push(`/${area}/settings`);
              }}
            >
              <Settings aria-hidden /> Cài đặt tài khoản
            </MenuItem>
            <MenuItem
              tone="critical"
              onSelect={() => {
                close();
                void logout();
              }}
            >
              <LogOut aria-hidden /> Đăng xuất
            </MenuItem>
          </>
        )}
      </Menu>
    </header>
  );
}
