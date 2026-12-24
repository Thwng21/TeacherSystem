import { Suspense } from 'react';
import { ListSkeleton } from '@/components/ui/states';
import { PaperPage } from '@/features/papers/paper-studio';

export default function Page() {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <PaperPage docs={['meeting', 'private']} title="Giấy mời phụ huynh" description="Sửa chữ ngay trên giấy mời, rồi in hoặc xuất PDF cho cả lớp một lần." />
    </Suspense>
  );
}
