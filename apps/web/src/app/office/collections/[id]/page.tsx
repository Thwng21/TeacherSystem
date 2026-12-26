import { OfficeCollectionPage } from '@/features/office/office-collections-page';

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OfficeCollectionPage id={id} />;
}
