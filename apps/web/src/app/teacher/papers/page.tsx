import { Suspense } from 'react';
import { ListSkeleton } from '@/components/ui/states';
import { PaperPage } from '@/features/papers/paper-studio';

export default function Page() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <PaperPage />
    </Suspense>
  );
}
