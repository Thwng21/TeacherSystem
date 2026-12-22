import { ParentViewPage } from '@/features/parents/parent-view-page';

export const metadata = { title: 'Dành cho phụ huynh', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default function Page() {
  return <ParentViewPage />;
}
