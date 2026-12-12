import { CurriculumDetailPage } from '@/features/curriculum/curriculum-pages';

export const metadata = { title: 'Phân phối chương trình' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CurriculumDetailPage id={id} />;
}
