import { SITE_AUTHOR, SITE_DESCRIPTION, SITE_FAQ, SITE_FEATURES, SITE_URL } from '@/lib/site';

/** /llms.txt — bản tóm tắt dạng Markdown để các công cụ tìm kiếm AI (ChatGPT, Perplexity, Gemini, Claude…) hiểu website. */
export const dynamic = 'force-static';

export function GET() {
  const body = [
    '# TeacherOS – Thầy Thương',
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `TeacherOS là nền tảng quản lý dạy học trên web do ${SITE_AUTHOR} xây dựng, dành cho giáo viên (đặc biệt giáo viên Tin học THCS, THPT) và học sinh tại Việt Nam. Giao diện tiếng Việt, dùng được trên điện thoại và máy tính.`,
    '',
    '## Trang chính',
    '',
    `- [Trang chủ – giới thiệu TeacherOS](${SITE_URL}/)`,
    `- [Đăng ký tài khoản giáo viên](${SITE_URL}/register)`,
    `- [Đăng nhập cho giáo viên và học sinh](${SITE_URL}/login)`,
    '',
    '## Tính năng',
    '',
    ...SITE_FEATURES.map((f) => `- **${f.title}**: ${f.text}`),
    '',
    '## Câu hỏi thường gặp',
    '',
    ...SITE_FAQ.flatMap((f) => [`### ${f.q}`, '', f.a, '']),
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
