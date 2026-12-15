import { PrintExamPage } from '@/features/assignments/print-exam-page';

export const metadata = { title: 'In đề kiểm tra' };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ code?: string }> }) {
  const { id } = await params;
  const { code } = await searchParams;
  const n = Number(code);
  return <PrintExamPage id={id} onlyCode={Number.isInteger(n) && n > 0 ? n : undefined} />;
}
