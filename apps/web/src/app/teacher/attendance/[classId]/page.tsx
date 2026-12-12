import { Suspense } from 'react';
import { AttendanceClassPage } from '@/features/attendance/attendance-pages';

export const metadata = { title: 'Điểm danh lớp' };

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  return (
    <Suspense>
      <AttendanceClassPage classId={classId} />
    </Suspense>
  );
}
