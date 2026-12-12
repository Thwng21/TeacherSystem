import { Suspense } from 'react';
import { AssignmentDetailPage } from '@/features/assignments/assignment-detail-page';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <AssignmentDetailPage id={id} />
    </Suspense>
  );
}
