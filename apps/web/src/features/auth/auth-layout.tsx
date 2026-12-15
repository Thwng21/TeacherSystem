import type { ReactNode } from 'react';
import { CalendarDays, Gamepad2, GraduationCap, ShieldCheck } from 'lucide-react';
import { LOGO_SRC, Wordmark } from '@/components/layout/brand';
import { ClassroomIllustration } from '@/features/dashboard/hero';

const FEATURES = [
  { icon: CalendarDays, text: 'Thời khóa biểu cá nhân, lặp hằng tuần, đổi tiết – dạy bù' },
  { icon: Gamepad2, text: '8 mẫu trò chơi học tập, tự chấm điểm' },
  { icon: GraduationCap, text: 'Quản lý lớp, học sinh, tài khoản đăng nhập' },
];

/** Bố cục trang xác thực: cột trái là "bảng lớp học" mang bản sắc sư phạm, cột phải là biểu mẫu. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-1 bg-ivory-50 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="chalkboard relative hidden overflow-hidden text-ivory-50 lg:flex lg:flex-col lg:justify-between lg:gap-8 lg:p-12">
        <div aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand-500 via-cyan-500 to-sun-500" />
        <Wordmark inverted />
        <div className="relative z-10 max-w-md">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-sun-500">Trước · Trong · Sau giờ dạy</p>
          <p className="mt-4 font-serif text-[32px] font-semibold leading-[40px]">Mỗi tiết dạy có đủ lịch, lớp học và trò chơi ôn bài ở cùng một chỗ.</p>
          <ul className="mt-6 space-y-3">
            {FEATURES.map((f) => (
              <li key={f.text} className="flex items-center gap-3 text-[14.5px] text-ivory-50/85">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ivory-50/10 text-sun-500">
                  <f.icon aria-hidden className="size-4" />
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
        <ClassroomIllustration className="relative z-10 max-w-[320px] opacity-95" />
        <div className="relative z-10 flex flex-wrap gap-x-8 gap-y-2 text-[12px] text-ivory-50/60">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck aria-hidden className="size-3.5" /> Dữ liệu học sinh chỉ dùng cho việc dạy học
          </span>
          <span>Mật khẩu được mã hóa một chiều</span>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="animate-logo-in mb-6 flex justify-center">
            <div className="relative">
              <div aria-hidden className="animate-logo-glow absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgb(15_179_211/0.25),transparent_70%)]" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LOGO_SRC} alt="Thầy Thương" width={256} height={256} draggable={false} className="animate-logo-float relative size-28 object-contain drop-shadow-[0_8px_16px_rgb(26_55_168/0.2)] sm:size-32" />
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
