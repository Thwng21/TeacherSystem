import { Suspense } from 'react';
import { AnalyticsPage } from '@/features/analytics/analytics-page';

export const metadata = { title: 'Phân tích' };

export default function Page() {
  return (
    <Suspense>
      <AnalyticsPage />
    </Suspense>
  );
}
