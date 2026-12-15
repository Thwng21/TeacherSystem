import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Source_Serif_4 } from 'next/font/google';
import { AppSplash } from '@/components/layout/app-splash';
import { Providers } from './providers';
import './globals.css';

const sans = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam',
  display: 'swap',
});

const serif = Source_Serif_4({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600'],
  variable: '--font-source-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'TeacherOS', template: '%s · TeacherOS' },
  description: 'Teaching Workspace of Thầy Thương — không gian làm việc số cho từng tiết dạy Tin học.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#1a37a8' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <AppSplash />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
