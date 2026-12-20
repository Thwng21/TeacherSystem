import { LiveHostPage } from '@/features/games/live-host-page';

export default async function Page({ params }: { params: Promise<{ id: string; sessionId: string }> }) {
  const { id, sessionId } = await params;
  return <LiveHostPage gameId={id} sessionId={sessionId} />;
}
