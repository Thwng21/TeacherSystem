import { LivePlayPage } from '@/features/games/live-play-page';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LivePlayPage id={id} />;
}
