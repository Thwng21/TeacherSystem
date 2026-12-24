'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen, ShieldCheck, BookOpen } from 'lucide-react';
import { useSession } from '@/features/auth/session-store';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { Wordmark } from './brand';
import type { NavGroup, NavItem, NavTint } from './nav-config';
import { useUi } from './ui-store';

function isActive(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Ô biểu tượng có màu nhấn — giúp nhận ra phân hệ bằng mắt nhanh hơn. */
const TINT: Record<NavTint, { chip: string; active: string }> = {
  sun: { chip: 'text-sun-500 bg-sun-500/12', active: 'bg-sun-500 text-navy-950' },
  sky: { chip: 'text-[#7fb6ea] bg-sky-600/18', active: 'bg-sky-600 text-white' },
  coral: { chip: 'text-[#f0957d] bg-coral-600/18', active: 'bg-coral-600 text-white' },
  leaf: { chip: 'text-[#8fcf9b] bg-leaf-600/18', active: 'bg-leaf-600 text-white' },
  grape: { chip: 'text-[#b9a0e6] bg-grape-600/22', active: 'bg-grape-600 text-white' },
  teal: { chip: 'text-[#7fd3cf] bg-teal-600/18', active: 'bg-teal-600 text-white' },
  rose: { chip: 'text-[#ec9ab2] bg-rose-600/18', active: 'bg-rose-600 text-white' },
  amber: { chip: 'text-[#f1c27a] bg-amber-600/20', active: 'bg-amber-600 text-white' },
  ivory: { chip: 'text-navy-100 bg-ivory-50/8', active: 'bg-navy-700 text-white' },
};

function NavRow({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const Icon = item.icon;
  const tint = TINT[item.tint ?? 'ivory'];
  const base = cn('group flex min-h-9 items-center gap-3 rounded-sm py-0.5 text-[13.5px] transition-colors', collapsed ? 'justify-center px-1' : 'px-2');
  const chip = 'grid size-7 shrink-0 place-items-center rounded-[7px] transition-colors';

  if (item.phase) {
    // Phân hệ chưa triển khai: hiển thị rõ ràng, KHÔNG phải liên kết.
    return (
      <div aria-disabled="true" title={`${item.label} — đang phát triển`} className={cn(base, 'cursor-default text-navy-300/50')}>
        <span className={cn(chip, 'bg-ivory-50/5')}>
          <Icon aria-hidden className="size-4" />
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <span className="shrink-0 rounded-full border border-navy-700 px-1.5 text-[10px] font-medium text-navy-300/70">Sắp có</span>
          </>
        )}
      </div>
    );
  }

  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(base, active ? 'bg-ivory-50/10 font-medium text-ivory-50' : 'text-navy-100/85 hover:bg-navy-800 hover:text-ivory-50')}
    >
      <span className={cn(chip, active ? tint.active : tint.chip)}>
        <Icon aria-hidden className="size-4" />
      </span>
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.badge && <span className="shrink-0 rounded-full bg-sun-500 px-1.5 text-[10px] font-bold leading-4 text-navy-950">{item.badge}</span>}
        </>
      )}
      {active && !collapsed && <span aria-hidden className="-mr-2 h-5 w-1 shrink-0 rounded-l-full bg-sun-500" />}
    </Link>
  );
}

export function SidebarContent({
  nav,
  collapsed,
  onNavigate,
  headerAction,
}: {
  nav: NavGroup[];
  collapsed: boolean;
  onNavigate?: () => void;
  headerAction?: React.ReactNode;
}) {
  const { user } = useSession();
  const pathname = usePathname();
  const isAdmin = user?.roles.includes('SYSTEM_ADMIN');
  const isTeacher = user?.roles.includes('TEACHER');
  const inAdmin = pathname.startsWith('/admin');
  const name = user?.displayName ?? user?.fullName ?? '';

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-navy-950 text-ivory-50">
      {/* Họa tiết bảng ô ly rất nhạt + viền vàng phấn trên cùng */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.05] [background-image:radial-gradient(#fcfaf5_1px,transparent_1px)] [background-size:16px_16px]" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 via-cyan-500 to-sun-500" />
      <div className={cn('relative flex min-h-16 shrink-0 items-center gap-2 border-b border-navy-800 pb-2 pt-3', collapsed ? 'flex-col justify-center px-2' : 'px-4')}>
        <Link href={inAdmin ? '/admin' : isTeacher ? '/teacher' : user?.roles.includes('OFFICE') ? '/office' : '/student'} onClick={onNavigate} aria-label="TeacherOS — trang chủ" className="min-w-0 flex-1">
          <Wordmark inverted compact={collapsed} />
        </Link>
        {headerAction}
      </div>

      <nav aria-label="Điều hướng chính" className="no-scrollbar relative flex-1 overflow-y-auto overscroll-contain px-2.5 py-3">
        {nav.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && 'mt-4')}>
            {group.label && !collapsed && <div className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-navy-300/70">{group.label}</div>}
            {group.label && collapsed && <div aria-hidden className="mx-3 mb-2 h-px bg-navy-800" />}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavRow item={item} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        {isAdmin && isTeacher && (
          <div className="mt-5 border-t border-navy-800 pt-4">
            <Link
              href={inAdmin ? '/teacher' : '/admin'}
              onClick={onNavigate}
              title={collapsed ? (inAdmin ? 'Khu giảng dạy' : 'Quản trị hệ thống') : undefined}
              className="flex h-9 items-center gap-3 rounded-xs px-2.5 text-[13.5px] text-navy-100/85 hover:bg-navy-800 hover:text-ivory-50"
            >
              {inAdmin ? <BookOpen aria-hidden className="size-[18px]" /> : <ShieldCheck aria-hidden className="size-[18px]" />}
              {!collapsed && <span>{inAdmin ? 'Về khu giảng dạy' : 'Quản trị hệ thống'}</span>}
            </Link>
          </div>
        )}
      </nav>

      {/* Khu nhận diện cá nhân — tinh tế, ở chân sidebar */}
      <div className={cn('relative shrink-0 border-t border-navy-800 py-3', collapsed ? 'px-2' : 'px-4')}>
        <div className={cn('flex items-center gap-3', collapsed && 'justify-center')}>
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ivory-100 font-serif text-[15px] font-semibold text-navy-900"
          >
            {initials(user?.fullName ?? '')}
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[13.5px] font-medium">{name}</div>
              <div className="truncate text-[12px] text-navy-300">{user?.title ?? (user?.roles.includes('STUDENT') ? user.username : '')}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ nav }: { nav: NavGroup[] }) {
  const { sidebarCollapsed, toggleSidebar } = useUi();
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-200 lg:block',
        sidebarCollapsed ? 'w-16' : 'w-[248px]',
      )}
    >
      <SidebarContent
        nav={nav}
        collapsed={sidebarCollapsed}
        headerAction={
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            title={sidebarCollapsed ? 'Mở rộng' : 'Thu gọn'}
            className="grid size-7 shrink-0 place-items-center rounded-md text-navy-300 transition-colors hover:bg-navy-800 hover:text-ivory-50"
          >
            {sidebarCollapsed ? <PanelLeftOpen aria-hidden className="size-4" /> : <PanelLeftClose aria-hidden className="size-4" />}
          </button>
        }
      />
    </aside>
  );
}
