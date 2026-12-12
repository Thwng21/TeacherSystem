'use client';

import { AppShell } from '@/components/layout/app-shell';
import { STUDENT_NAV } from '@/components/layout/nav-config';
import { RequireRole } from '@/features/auth/require-role';

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={['STUDENT']}>
      <AppShell nav={STUDENT_NAV} area="student">
        {children}
      </AppShell>
    </RequireRole>
  );
}
