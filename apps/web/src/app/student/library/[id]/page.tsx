import { StudentLibraryItemPage } from '@/features/library/student-library-pages';

export const metadata = { title: 'Tài liệu' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentLibraryItemPage id={id} />;
}
