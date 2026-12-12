import { LessonPlanEditorPage } from '@/features/lesson-plans/lesson-plan-pages';

export const metadata = { title: 'Soạn giáo án' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LessonPlanEditorPage id={id} />;
}
