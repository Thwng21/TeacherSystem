import { StudentPlayPage } from '@/features/games/student-games-pages';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentPlayPage id={id} />;
}
