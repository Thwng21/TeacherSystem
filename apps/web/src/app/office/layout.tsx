'use client';

import { AppShell } from '@/components/layout/app-shell';
import { OFFICE_NAV } from '@/components/layout/nav-config';
import { RequireRole } from '@/features/auth/require-role';

export default function OfficeLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={['OFFICE']}>
      <AppShell nav={OFFICE_NAV} area="office">
        {children}
      </AppShell>
    </RequireRole>
  );
}
