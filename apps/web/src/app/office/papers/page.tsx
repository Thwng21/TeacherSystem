import { Suspense } from 'react';
import { ListSkeleton } from '@/components/ui/states';
import { PaperPage } from '@/features/papers/paper-studio';

export default function Page() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <PaperPage docs={['meeting', 'private', 'confirm', 'list', 'exam', 'door', 'lookup', 'card']} title="In giấy tờ" description="Sửa chữ ngay trên tờ giấy, rồi in hoặc xuất PDF cho cả lớp một lần." />
    </Suspense>
  );
}
