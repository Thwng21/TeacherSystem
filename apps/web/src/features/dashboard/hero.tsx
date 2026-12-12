import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

const QUOTES = [
  { text: 'Dạy học không phải là đổ đầy một cái bình, mà là thắp sáng một ngọn lửa.', by: 'W. B. Yeats' },
  { text: 'Học, học nữa, học mãi.', by: 'V. I. Lênin' },
  { text: 'Vì lợi ích mười năm thì phải trồng cây, vì lợi ích trăm năm thì phải trồng người.', by: 'Chủ tịch Hồ Chí Minh' },
  { text: 'Người thầy giỏi là người biết khơi dậy niềm vui sáng tạo và hiểu biết.', by: 'Albert Einstein' },
  { text: 'Không thầy đố mày làm nên.', by: 'Tục ngữ Việt Nam' },
  { text: 'Hãy nói cho tôi, tôi sẽ quên. Hãy dạy tôi, tôi có thể nhớ. Hãy để tôi làm, tôi sẽ hiểu.', by: 'Benjamin Franklin' },
  { text: 'Giáo dục là vũ khí mạnh nhất mà bạn có thể dùng để thay đổi thế giới.', by: 'Nelson Mandela' },
  { text: 'Mọi đứa trẻ đều cần một người lớn tin vào chúng.', by: 'Rita Pierson' },
];

export function quoteOfDay(date = new Date()) {
  const n = Math.floor(date.getTime() / 86_400_000);
  return QUOTES[n % QUOTES.length];
}

/** Hình minh họa bảng phấn + sách + bút chì, vẽ bằng SVG. */
export function ClassroomIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 150" aria-hidden className={cn('h-auto w-full', className)}>
      {/* bảng */}
      <rect x="18" y="8" width="184" height="104" rx="8" fill="#285046" stroke="#a87b4f" strokeWidth="6" />
      <g stroke="#fcfaf5" strokeOpacity=".85" strokeWidth="2.2" strokeLinecap="round" fill="none">
        <path d="M38 34h40" />
        <path d="M38 48h64" />
        <path d="M38 62h52" />
        {/* sơ đồ khối thuật toán */}
        <rect x="128" y="26" width="46" height="16" rx="8" />
        <path d="M151 42v10" />
        <path d="M151 52l14 10-14 10-14-10z" />
        <path d="M151 72v10" />
        <rect x="132" y="82" width="38" height="14" rx="2" />
      </g>
      <path d="M38 86c8-10 16 8 24-2s14 6 22-2" stroke="#f2b632" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* khay phấn */}
      <rect x="40" y="112" width="140" height="6" rx="3" fill="#a87b4f" />
      <rect x="60" y="108" width="14" height="4" rx="2" fill="#fcfaf5" />
      <rect x="80" y="108" width="10" height="4" rx="2" fill="#f2b632" />
      {/* chồng sách */}
      <rect x="150" y="124" width="56" height="9" rx="2" fill="#d2593b" />
      <rect x="146" y="133" width="62" height="9" rx="2" fill="#2f74b5" />
      <rect x="154" y="115" width="48" height="9" rx="2" fill="#3f8a4f" />
      {/* bút chì */}
      <g transform="rotate(-18 40 134)">
        <rect x="14" y="130" width="52" height="8" rx="1" fill="#f2b632" />
        <path d="M66 130l10 4-10 4z" fill="#ece4d3" />
        <path d="M73 133l3 1-3 1z" fill="#1c2433" />
        <rect x="10" y="130" width="6" height="8" rx="1" fill="#c44569" />
      </g>
    </svg>
  );
}

export function QuickAction({ href, icon: Icon, label, hint, tone }: { href: string; icon: LucideIcon; label: string; hint: string; tone: string }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center gap-3 rounded-sm border border-ivory-300 bg-white p-3 transition-all hover:-translate-y-0.5 hover:shadow-paper">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-sm', tone)}>
        <Icon aria-hidden className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-ink group-hover:text-navy-700">{label}</span>
        <span className="block truncate text-[12px] text-muted">{hint}</span>
      </span>
    </Link>
  );
}

export function Hero({ eyebrow, title, subtitle, children }: { eyebrow: ReactNode; title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  const q = quoteOfDay();
  return (
    <section className="chalkboard relative overflow-hidden rounded-sm text-ivory-50">
      <div aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sun-500 via-coral-600 to-sky-600" />
      <div className="grid items-center gap-6 px-5 py-7 sm:px-8 md:grid-cols-[minmax(0,1fr)_220px] lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-sun-500" suppressHydrationWarning>
            {eyebrow}
          </p>
          <h1 className="mt-2 break-words font-serif text-[28px] font-semibold leading-9 sm:text-[34px] sm:leading-10" suppressHydrationWarning>
            {title}
          </h1>
          {subtitle && <div className="mt-2 text-[15px] text-ivory-50/85">{subtitle}</div>}
          <figure className="mt-5 max-w-xl border-l-2 border-sun-500/70 pl-3">
            <blockquote className="font-serif text-[15px] italic leading-6 text-ivory-50/90" suppressHydrationWarning>
              “{q.text}”
            </blockquote>
            <figcaption className="mt-1 text-[12px] text-ivory-50/60" suppressHydrationWarning>
              — {q.by}
            </figcaption>
          </figure>
          {children}
        </div>
        <ClassroomIllustration className="hidden max-w-[260px] justify-self-end md:block" />
      </div>
    </section>
  );
}
