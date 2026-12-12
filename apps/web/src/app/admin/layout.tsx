'use client';

import { AppShell } from '@/components/layout/app-shell';
import { ADMIN_NAV } from '@/components/layout/nav-config';
import { RequireRole } from '@/features/auth/require-role';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={['SYSTEM_ADMIN']}>
      <AppShell nav={ADMIN_NAV} area="admin">
        {children}
      </AppShell>
    </RequireRole>
  );
}
