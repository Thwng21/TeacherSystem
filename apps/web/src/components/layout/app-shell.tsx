'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import type { NavGroup } from './nav-config';
import { Sidebar, SidebarContent } from './sidebar';
import { Topbar } from './topbar';
import { useUi } from './ui-store';

export function AppShell({ nav, area, children }: { nav: NavGroup[]; area: 'teacher' | 'student' | 'admin' | 'office'; children: ReactNode }) {
  const { mobileNavOpen, setMobileNav } = useUi();
  const pathname = usePathname();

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
        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
