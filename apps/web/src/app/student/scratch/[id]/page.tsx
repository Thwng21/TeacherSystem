import { StudentPracticePage } from '@/features/practice/student-practice-pages';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentPracticePage id={id} />;
}
