'use client';

import { AppShell } from '@/components/layout/app-shell';
import { TEACHER_NAV } from '@/components/layout/nav-config';
import { RequireRole } from '@/features/auth/require-role';

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={['TEACHER']}>
      <AppShell nav={TEACHER_NAV} area="teacher">
        {children}
      </AppShell>
    </RequireRole>
  );
}
