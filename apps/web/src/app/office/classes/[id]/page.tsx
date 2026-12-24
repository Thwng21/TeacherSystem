import { ClassDetailPage } from '@/features/classes/class-detail-page';

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClassDetailPage id={id} />;
}
