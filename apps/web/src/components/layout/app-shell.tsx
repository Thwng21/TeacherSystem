'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import type { NavGroup } from './nav-config';
import { Sidebar, SidebarContent } from './sidebar';
import { Topbar } from './topbar';
import { cn } from '@/lib/cn';
import { useSession } from '@/features/auth/session-store';
import { useUi } from './ui-store';

/** Màn hình chơi, thi đấu, quay tên: dùng bảng màu tươi */
const VIVID = /^\/(student\/games\/.|teacher\/games\/(live|.+\/play)|teacher\/oral-check)/;

export function AppShell({ nav: all, area, children }: { nav: NavGroup[]; area: 'teacher' | 'student' | 'admin' | 'office'; children: ReactNode }) {
  const { mobileNavOpen, setMobileNav } = useUi();
  const pathname = usePathname();
  const hidden = useSession((s) => s.user?.hiddenNav);
  const nav = area === 'teacher' && hidden?.length ? all.map((g) => ({ ...g, items: g.items.filter((i) => !hidden.includes(i.href)) })).filter((g) => g.items.length) : all;

  useEffect(() => setMobileNav(false), [pathname, setMobileNav]);

  return (
    <div className="flex min-h-dvh bg-ivory-50">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:px-3 focus:py-2">
        Bỏ qua điều hướng
      </a>
      <Sidebar nav={nav} />

      {/* Ngăn kéo điều hướng cho tablet/mobile */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Điều hướng">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMobileNav(false)} />
          <div className="absolute inset-y-0 left-0 w-[272px] shadow-paper">
            <SidebarContent nav={nav} collapsed={false} onNavigate={() => setMobileNav(false)} />
            <button
              type="button"
              aria-label="Đóng menu"
              onClick={() => setMobileNav(false)}
              className="absolute right-3 top-5 rounded-xs p-1 text-navy-300 hover:text-ivory-50"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar area={area} />
        <main id="main" className={cn('mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-8 md:py-8', VIVID.test(pathname) && 'vivid')}>
          {children}
        </main>
      </div>
    </div>
  );
}
