/**
 * Thông tin công khai của website dùng cho SEO (metadata, sitemap, robots, JSON-LD, llms.txt).
 *
 * Chỉ đọc ở máy chủ (không có tiền tố NEXT_PUBLIC_). Địa chỉ gốc lấy theo thứ tự: SITE_URL (đặt khi có tên miền riêng)
 * → VERCEL_PROJECT_PRODUCTION_URL (Vercel tự cấp) → localhost khi chạy trên máy.
 */
function resolveSiteUrl(): string {
  const explicit = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL)?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, '')}`;
  return 'http://localhost:3000';
}

export const SITE_URL = resolveSiteUrl();

export const SITE_NAME = 'TeacherOS (TTTeacher) – Thầy Thương';
export const SITE_SHORT_NAME = 'TeacherOS';
export const SITE_AUTHOR = 'Thầy Thương (Thuong-Computer Sciences)';

export const SITE_TITLE = 'TeacherOS (TTTeacher) – Phần mềm quản lý dạy học, soạn giáo án, tạo đề kiểm tra cho giáo viên';

export const SITE_DESCRIPTION =
  'TeacherOS của Thầy Thương: nền tảng miễn phí giúp giáo viên Tin học soạn giáo án theo Công văn 5512, tạo đề kiểm tra và in đề nhiều mã, ' +
  'quản lý thời khóa biểu, lớp học, điểm danh, sổ điểm theo Thông tư 22, trò chơi học tập, phòng thực hành Scratch và kho học liệu lớp 3–12.';

export const SITE_KEYWORDS = [
  'TeacherOS',
  'TTTeacher',
  'ttteacher',
  'Teacher OS',
  'Thầy Thương',
  'Thuong-Computer Sciences',
  'phần mềm quản lý dạy học',
  'phần mềm cho giáo viên',
  'soạn giáo án Tin học',
  'giáo án Công văn 5512',
  'tạo đề kiểm tra',
  'tạo đề trắc nghiệm',
  'trộn đề nhiều mã đề',
  'đề thi THPT 2025',
  'đề kiểm tra định kỳ Công văn 7991',
  'sổ điểm Thông tư 22',
  'điểm danh học sinh',
  'thời khóa biểu giáo viên',
  'trò chơi học tập',
  'trò chơi kiểm tra bài cũ',
  'Scratch',
  'học liệu Tin học',
  'Tin học THCS',
  'Tin học THPT',
  'Kết nối tri thức',
  'đề HSK',
  'đề IELTS',
  'quản lý lớp học online',
];

/** Open Graph dùng chung (Next.js không gộp openGraph giữa layout và trang — trang phải truyền đủ). */
export function openGraphFor(path: string, title: string = SITE_TITLE, description: string = SITE_DESCRIPTION) {
  return {
    type: 'website' as const,
    locale: 'vi_VN',
    url: path,
    siteName: SITE_NAME,
    title,
    description,
    images: [{ url: '/brand/logo-512.png', width: 512, height: 512, alt: 'Logo Thầy Thương – TeacherOS' }],
  };
}

/** Các trang công khai được đưa vào sitemap.xml. */
export const PUBLIC_ROUTES: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly' }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/register', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/login', priority: 0.6, changeFrequency: 'monthly' },
];

export const SITE_FEATURES: { title: string; text: string }[] = [
  { title: 'Soạn giáo án theo Công văn 5512', text: 'Khung giáo án chuẩn, tự lưu, lưu nhiều phiên bản và xuất ra Word để nộp tổ chuyên môn.' },
  { title: 'Tạo đề kiểm tra và in đề', text: '30 mẫu đề: THPT 2025, định kỳ theo Công văn 7991, HSK, IELTS, TOEIC, VSTEP, Cambridge… Trộn nhiều mã đề, phiếu tô trắc nghiệm, xuất PDF và Word.' },
  { title: 'Thời khóa biểu và chương trình dạy', text: 'Lịch dạy lặp hằng tuần, kéo thả đổi tiết, dạy bù, tự chỉnh giờ chuông; theo dõi tiến độ chương trình từng lớp.' },
  { title: 'Quản lý lớp, học sinh và điểm danh', text: 'Nhập danh sách từ Excel, cấp tài khoản học sinh, điểm danh thủ công hoặc bằng mã 6 số thay đổi liên tục.' },
  { title: 'Bài tập, kiểm tra online và sổ điểm', text: 'Giao bài cho cả lớp hoặc từng học sinh, chấm điểm, trả bài, tính điểm trung bình theo Thông tư 22.' },
  { title: 'Trò chơi học tập và kiểm tra bài cũ', text: 'Hơn 10 mẫu trò chơi tự chấm điểm và 18 trò chơi gọi tên ngẫu nhiên: vòng quay, đèn, máy xèng, lật thẻ.' },
  { title: 'Phòng thực hành Scratch', text: 'Bài thực hành theo từng bước kèm tiêu chí chấm, học sinh nộp tệp .sb3 hoặc đường dẫn dự án.' },
  { title: 'Kho học liệu Tin học lớp 3–12', text: 'Gần 200 bài học theo bộ Kết nối tri thức cùng 14 mô phỏng thuật toán Python chạy từng bước.' },
  { title: 'Phân tích kết quả học tập', text: 'Thống kê theo lớp, theo bài kiểm tra, phân tích từng câu hỏi và hồ sơ từng học sinh kèm nhận xét tự động.' },
];

export const SITE_FAQ: { q: string; a: string }[] = [
  {
    q: 'TeacherOS (TTTeacher) là gì?',
    a: 'TeacherOS, còn gọi là TTTeacher (ttteacher.vercel.app), là nền tảng quản lý dạy học do Thầy Thương (Thuong-Computer Sciences) xây dựng, gom thời khóa biểu, giáo án, lớp học, điểm danh, bài tập, đề kiểm tra, trò chơi học tập và học liệu vào một nơi cho giáo viên và học sinh.',
  },
  {
    q: 'TeacherOS có miễn phí không?',
    a: 'Có. Giáo viên đăng ký tài khoản và dùng các chức năng dạy học miễn phí; tài khoản giáo viên mới được quản trị viên duyệt trước khi sử dụng.',
  },
  {
    q: 'Có soạn giáo án theo Công văn 5512 được không?',
    a: 'Được. TeacherOS có khung giáo án theo Công văn 5512, tự động lưu, lưu lịch sử phiên bản và xuất ra tệp Word.',
  },
  {
    q: 'TeacherOS tạo đề kiểm tra những dạng nào?',
    a: 'Có 30 mẫu đề gồm đề THPT 2025 (trắc nghiệm nhiều lựa chọn, đúng/sai, trả lời ngắn, tự luận), đề định kỳ theo Công văn 7991, HSK 1–6, TOPIK I, IELTS, TOEIC, VSTEP, Cambridge A2/B1 và đề tự thiết kế; hỗ trợ trộn nhiều mã đề, phiếu trả lời trắc nghiệm, xuất PDF và Word.',
  },
  {
    q: 'Học sinh dùng TeacherOS như thế nào?',
    a: 'Giáo viên cấp tài khoản cho học sinh. Học sinh đăng nhập để xem lịch học, làm bài tập và bài kiểm tra online, chơi trò chơi ôn bài, nộp bài Scratch, xem điểm và học liệu được chia sẻ.',
  },
  {
    q: 'TeacherOS dùng được trên điện thoại không?',
    a: 'Được. Giao diện tự co giãn cho điện thoại, máy tính bảng và máy tính, không cần cài đặt ứng dụng.',
  },
];
