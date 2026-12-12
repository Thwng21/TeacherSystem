import { Suspense } from 'react';
import { GameNewPage } from '@/features/games/game-new-page';

export const metadata = { title: 'Tạo trò chơi' };

export default function Page() {
  return (
    <Suspense>
      <GameNewPage />
    </Suspense>
  );
}
