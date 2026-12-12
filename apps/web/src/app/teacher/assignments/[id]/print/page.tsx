import { PrintExamPage } from '@/features/assignments/print-exam-page';

export const metadata = { title: 'In đề kiểm tra' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PrintExamPage id={id} />;
}
