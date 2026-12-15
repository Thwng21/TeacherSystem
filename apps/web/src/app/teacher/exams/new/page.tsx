import { ExamBuilderPage } from '@/features/exams/exam-builder';

export const metadata = { title: 'Tạo đề theo mẫu' };

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return <ExamBuilderPage templateKey={t ?? null} />;
}
