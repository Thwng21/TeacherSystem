import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * Cho phép mọi công cụ tìm kiếm và bot AI đọc trang công khai.
 * Khu vực đăng nhập (giáo viên / học sinh / quản trị) được chặn lập chỉ mục bằng header
 * X-Robots-Tag trong next.config.ts — không liệt kê ở đây để không lộ đường dẫn quản trị.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
