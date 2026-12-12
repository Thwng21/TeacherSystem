import { getAlgoSim } from '@teacheros/shared';
import { SimPage } from '@/features/library/lesson-detail-page';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: getAlgoSim((await params).id)?.title ?? 'Mô phỏng thuật toán' };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SimPage id={id} />;
}
