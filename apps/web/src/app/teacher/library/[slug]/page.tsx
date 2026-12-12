import { getLibLesson } from '@teacheros/shared';
import { LessonDetailPage } from '@/features/library/lesson-detail-page';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const l = getLibLesson((await params).slug);
  return { title: l ? `Tin ${l.grade}${l.no ? ` – Bài ${l.no}` : ''}: ${l.title}` : 'Kho học liệu' };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <LessonDetailPage slug={slug} />;
}
