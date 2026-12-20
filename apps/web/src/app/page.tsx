import Link from 'next/link';
import type { Metadata } from 'next';
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Gamepad2,
  Library,
  Puzzle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { LOGO_LARGE_SRC, Wordmark } from '@/components/layout/brand';
import { buttonClass } from '@/components/ui/button';
import { ClassroomIllustration } from '@/features/dashboard/hero';
import { AuthRedirect } from '@/features/landing/auth-redirect';
import { cn } from '@/lib/cn';
import { openGraphFor, SITE_AUTHOR, SITE_DESCRIPTION, SITE_FAQ, SITE_FEATURES, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: openGraphFor('/'),
};

const ICONS: LucideIcon[] = [FileText, ClipboardCheck, CalendarDays, Users, BookOpenCheck, Gamepad2, Puzzle, Library, BarChart3];
const TONES = [
  'bg-brand-100 text-brand-700',
  'bg-coral-100 text-coral-600',
  'bg-sky-100 text-sky-600',
  'bg-leaf-100 text-leaf-600',
  'bg-grape-100 text-grape-600',
  'bg-sun-100 text-amber-600',
  'bg-teal-100 text-teal-600',
  'bg-rose-100 text-rose-600',
  'bg-cyan-100 text-teal-600',
];

const STEPS = [
  { title: 'Đăng ký tài khoản giáo viên', text: 'Điền thông tin, chờ quản trị viên duyệt rồi đăng nhập.' },
  { title: 'Tạo lớp và thời khóa biểu', text: 'Đặt tên lớp tự do, nhập học sinh từ Excel, xếp lịch dạy hằng tuần.' },
  { title: 'Dạy học, giao bài, chấm điểm', text: 'Soạn giáo án, tạo đề, giao trò chơi ôn bài và theo dõi kết quả từng em.' },
];

function jsonLd() {
  const org = { '@type': 'Person', '@id': `${SITE_URL}/#author`, name: SITE_AUTHOR, url: SITE_URL, image: `${SITE_URL}/brand/logo-512.png` };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: SITE_URL, name: SITE_NAME, alternateName: ['TeacherOS', 'TTTeacher'], description: SITE_DESCRIPTION, inLanguage: 'vi-VN', publisher: { '@id': `${SITE_URL}/#author` } },
      org,
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_URL}/#app`,
        name: 'TeacherOS',
        alternateName: ['TTTeacher', 'Teacher OS', 'TeacherOS Thầy Thương', 'Góc dạy học của Thầy Thương'],
        url: SITE_URL,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web, Windows, macOS, Android, iOS',
        inLanguage: 'vi-VN',
        description: SITE_DESCRIPTION,
        image: `${SITE_URL}/brand/logo-512.png`,
        author: { '@id': `${SITE_URL}/#author` },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'VND' },
        audience: { '@type': 'EducationalAudience', educationalRole: ['teacher', 'student'] },
        featureList: SITE_FEATURES.map((f) => f.title),
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_URL}/#faq`,
        mainEntity: SITE_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  };
}

/** Trang chủ công khai: giới thiệu TeacherOS cho khách và công cụ tìm kiếm; người đã đăng nhập được chuyển thẳng vào khu làm việc. */
export default function Home() {
  return (
    <>
      <AuthRedirect />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, '\\u003c') }} />

      <div className="min-h-dvh bg-ivory-50 text-ink">
        <div aria-hidden className="h-1.5 bg-gradient-to-r from-brand-700 via-cyan-500 to-sun-500" />
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" aria-label="TeacherOS – trang chủ">
            <Wordmark />
          </Link>
          <nav aria-label="Tài khoản" className="flex items-center gap-2">
            <Link href="/login" className={buttonClass('secondary', 'sm')}>
              Đăng nhập
            </Link>
            <Link href="/register" className={buttonClass('primary', 'sm', 'max-sm:hidden')}>
              Đăng ký giáo viên
            </Link>
          </nav>
        </header>

        <main>
          {/* Phần mở đầu */}
          <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pt-12">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-700">TTTeacher · Góc dạy học của Thầy Thương</p>
              <h1 className="mt-3 font-serif text-[32px] font-semibold leading-[1.2] text-brand-900 sm:text-[44px]">
                TeacherOS – phần mềm quản lý dạy học cho giáo viên Việt Nam
              </h1>
              <p className="mt-5 max-w-2xl text-[16px] leading-7 text-muted sm:text-[17px]">
                Soạn giáo án theo Công văn 5512, tạo đề kiểm tra và trộn nhiều mã đề, xếp thời khóa biểu, điểm danh, giao bài tập, tính điểm theo
                Thông tư 22 và tổ chức trò chơi học tập – tất cả trong một nơi, dùng được trên điện thoại và máy tính.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/register" className={buttonClass('primary', 'md', 'h-11 px-5 text-[15px]')}>
                  Đăng ký miễn phí cho giáo viên
                </Link>
                <Link href="/login" className={buttonClass('secondary', 'md', 'h-11 px-5 text-[15px]')}>
                  Học sinh và giáo viên đăng nhập
                </Link>
              </div>
            </div>
            <div className="chalkboard relative overflow-hidden rounded-2xl p-8 text-ivory-50 shadow-paper">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={LOGO_LARGE_SRC} alt="Logo Thầy Thương" width={512} height={512} className="mx-auto size-28 rounded-2xl bg-white object-contain p-2 sm:size-32" />
              <p className="mt-5 text-center font-serif text-[20px] font-semibold leading-7">Mỗi tiết dạy có đủ lịch, lớp học và trò chơi ôn bài ở cùng một chỗ.</p>
              <ClassroomIllustration className="mx-auto mt-5 max-w-[280px] opacity-95" />
            </div>
          </section>

          {/* Tính năng */}
          <section aria-labelledby="tinh-nang" className="border-y border-ivory-200 bg-white">
            <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
              <h2 id="tinh-nang" className="font-serif text-[26px] font-semibold leading-[1.25] text-brand-900 sm:text-[30px]">
                Tính năng chính của TeacherOS
              </h2>
              <p className="mt-2 max-w-2xl text-muted">Thiết kế cho giáo viên Tin học THCS, THPT và dùng tốt cho mọi môn học.</p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {SITE_FEATURES.map((f, i) => {
                  const Icon = ICONS[i % ICONS.length];
                  return (
                    <li key={f.title} className="rounded-xl border border-ivory-200 bg-ivory-50 p-5">
                      <span className={cn('grid size-10 place-items-center rounded-lg', TONES[i % TONES.length])}>
                        <Icon aria-hidden className="size-5" />
                      </span>
                      <h3 className="mt-3 text-[16px] font-semibold text-ink">{f.title}</h3>
                      <p className="mt-1.5 text-[14.5px] leading-6 text-muted">{f.text}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          {/* Cách bắt đầu */}
          <section aria-labelledby="bat-dau" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
            <h2 id="bat-dau" className="font-serif text-[26px] font-semibold leading-[1.25] text-brand-900 sm:text-[30px]">
              Bắt đầu trong 3 bước
            </h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-xl border border-ivory-200 bg-white p-5 shadow-paper">
                  <span className="grid size-9 place-items-center rounded-full bg-brand-700 font-semibold text-white">{i + 1}</span>
                  <h3 className="mt-3 text-[16px] font-semibold">{s.title}</h3>
                  <p className="mt-1.5 text-[14.5px] leading-6 text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Câu hỏi thường gặp */}
          <section aria-labelledby="hoi-dap" className="border-t border-ivory-200 bg-white">
            <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
              <h2 id="hoi-dap" className="font-serif text-[26px] font-semibold leading-[1.25] text-brand-900 sm:text-[30px]">
                Câu hỏi thường gặp
              </h2>
              <div className="mt-6 divide-y divide-ivory-200 rounded-xl border border-ivory-200">
                {SITE_FAQ.map((f) => (
                  <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold">
                      <h3>{f.q}</h3>
                      <span aria-hidden className="text-brand-700 transition-transform group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-3 text-[15px] leading-7 text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </main>

        <footer className="chalkboard text-ivory-50">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <Wordmark inverted />
            <p className="text-[13px] text-ivory-50/70">
              © {new Date().getFullYear()} {SITE_AUTHOR}. TeacherOS – nền tảng quản lý dạy học.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
