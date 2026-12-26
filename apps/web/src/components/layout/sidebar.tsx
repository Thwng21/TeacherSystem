'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen, ShieldCheck, BookOpen } from 'lucide-react';
import { useSession } from '@/features/auth/session-store';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import { Wordmark } from './brand';
import type { NavGroup, NavItem } from './nav-config';
import { useUi } from './ui-store';

function isActive(pathname: string, item: NavItem): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavRow({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const Icon = item.icon;
  const base = cn('group flex min-h-9 items-center gap-3 rounded-xs py-0.5 text-[13.5px] transition-colors', collapsed ? 'justify-center px-1' : 'px-3');

  if (item.phase) {
    // Phân hệ chưa triển khai: hiển thị rõ ràng, KHÔNG phải liên kết.
    return (
      <div aria-disabled="true" title={`${item.label} — đang phát triển`} className={cn(base, 'cursor-default text-navy-300/50')}>
        <Icon aria-hidden className="size-[18px] shrink-0" />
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
      <Icon aria-hidden className={cn('size-[18px] shrink-0', active ? 'text-sun-500' : 'text-navy-300 group-hover:text-navy-100')} />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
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
      <div className={cn('relative flex min-h-16 shrink-0 items-center gap-2 border-b border-navy-800 pb-2 pt-3', collapsed ? 'flex-col justify-center px-2' : 'px-4')}>
        <Link href={inAdmin ? '/admin' : isTeacher ? '/teacher' : user?.roles.includes('OFFICE') ? '/office' : '/student'} onClick={onNavigate} aria-label="TeacherOS — trang chủ" className="min-w-0 flex-1">
          <Wordmark inverted compact={collapsed} />
        </Link>
        {headerAction}
      </div>

      <nav aria-label="Điều hướng chính" className="no-scrollbar relative flex-1 overflow-y-auto overscroll-contain px-2.5 py-3">
        {nav.map((group, gi) => (
          <div key={gi} className={cn(gi > 0 && 'mt-5')}>
            {group.label && !collapsed && <div className="mb-1 px-3 text-[12px] font-medium text-navy-300/80">{group.label}</div>}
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
