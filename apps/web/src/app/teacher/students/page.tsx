import { Suspense } from 'react';
import { ListSkeleton } from '@/components/ui/states';
import { StudentListPage } from '@/features/students/student-list-page';

export default function StudentsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <StudentListPage />
    </Suspense>
  );
}
