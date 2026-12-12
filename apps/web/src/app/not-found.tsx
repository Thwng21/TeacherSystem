import Link from 'next/link';
import { Wordmark } from '@/components/layout/brand';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-ivory-50 px-6">
      <div className="max-w-md">
        <Wordmark />
        <p className="eyebrow mt-10">Lỗi 404</p>
        <h1 className="mt-2 font-serif text-[28px] font-semibold text-navy-900">Không tìm thấy trang này</h1>
        <p className="mt-2 text-muted">Đường dẫn có thể đã thay đổi, hoặc phân hệ này chưa được triển khai.</p>
        <Link href="/" className="mt-6 inline-block text-[13px] font-medium text-navy-700 hover:underline">
          ← Về trang chính
        </Link>
      </div>
    </main>
  );
}
