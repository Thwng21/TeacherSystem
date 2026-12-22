import { OmrScanPage } from '@/features/assignments/omr-scan-page';

export const metadata = { title: 'Chấm phiếu bằng camera' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OmrScanPage id={id} />;
}
