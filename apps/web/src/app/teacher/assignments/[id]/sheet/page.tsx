import { OmrPrintPage } from '@/features/assignments/omr-print-page';

export const metadata = { title: 'In phiếu trả lời' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OmrPrintPage id={id} />;
}
