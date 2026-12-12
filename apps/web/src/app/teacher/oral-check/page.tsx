import { Suspense } from 'react';
import { ListSkeleton } from '@/components/ui/states';
import { OralCheckPage } from '@/features/oral-check/oral-check-page';

export const metadata = { title: 'Kiểm tra bài cũ' };

export default function Page() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <OralCheckPage />
    </Suspense>
  );
}
