'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ApiError, refreshSession } from '@/lib/api-client';

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Không thử lại lỗi quyền/không tìm thấy — chỉ thử lại lỗi mạng/máy chủ
        retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      },
    },
  });
}

/** Khôi phục phiên từ cookie refresh (httpOnly) khi tải trang. */
function SessionBootstrap() {
  useEffect(() => {
    void refreshSession();
  }, []);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeClient);
  return (
    <QueryClientProvider client={client}>
      <SessionBootstrap />
      {children}
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: '!rounded-sm !border-ivory-300 !bg-white !text-ink !shadow-paper !font-sans',
            description: '!text-muted',
            error: '!border-critical/40',
            success: '!border-positive/40',
          },
        }}
      />
    </QueryClientProvider>
  );
}
