import { StudentTakePage } from '@/features/assignments/student-pages';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentTakePage id={id} />;
}
