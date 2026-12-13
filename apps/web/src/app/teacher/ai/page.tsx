import { Suspense } from 'react';
import { AiAssistantPage } from '@/features/ai/ai-page';

export const metadata = { title: 'Trợ lý AI' };

export default function Page() {
  return (
    <Suspense>
      <AiAssistantPage />
    </Suspense>
  );
}
