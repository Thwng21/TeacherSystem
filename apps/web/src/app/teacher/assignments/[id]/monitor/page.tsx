import { MonitorPage } from '@/features/assignments/monitor-page';

export const metadata = { title: 'Theo dõi làm bài' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MonitorPage id={id} />;
}
