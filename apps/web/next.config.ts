import type { NextConfig } from 'next';

/**
 * Next.js KHÔNG chứa nghiệp vụ. `rewrites` chỉ proxy /api/v1/* sang NestJS để trình duyệt
 * làm việc với một origin duy nhất (cookie refresh httpOnly là first-party).
 */
const dev = process.env.NODE_ENV !== 'production';

/** API đã deploy (Render). Đặt API_INTERNAL_URL để trỏ sang máy chủ khác; chạy dev mặc định là API trên máy. */
const DEPLOYED_API = 'https://teachersystem.onrender.com';
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL || (dev ? 'http://localhost:4000' : DEPLOYED_API)).replace(/\/+$/, '');

/**
 * Content-Security-Policy: chỉ tải mã/ảnh/kết nối từ chính trang web; khung nhúng duy nhất được phép là Scratch.
 * Next.js App Router cần 'unsafe-inline' cho script khởi tạo (không dùng nonce); dev thêm 'unsafe-eval' + websocket HMR.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
  "frame-src 'self' https://scratch.mit.edu",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@teacheros/shared'],
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/api/v1/:path*` }];
  },
  async redirects() {
    return [{ source: '/teacher/students/invite', destination: '/teacher/papers', permanent: false }];
  },
  async headers() {
    // Khu vực sau đăng nhập và trang quản trị ẩn: không cho công cụ tìm kiếm lập chỉ mục.
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    const privatePaths = ['/teacher', '/student', '/admin', '/quan-tri', '/phu-huynh', '/change-password', '/reset-password', '/forgot-password'];
    return [
      { source: '/:path*', headers: securityHeaders },
      ...privatePaths.flatMap((p) => [
        { source: p, headers: noindex },
        { source: `${p}/:path*`, headers: noindex },
      ]),
    ];
  },
};

export default nextConfig;
