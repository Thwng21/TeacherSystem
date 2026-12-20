import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro, Source_Serif_4 } from 'next/font/google';
import { AppSplash } from '@/components/layout/app-splash';
import { openGraphFor, SITE_AUTHOR, SITE_DESCRIPTION, SITE_KEYWORDS, SITE_SHORT_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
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

// Mã xác minh Google Search Console là công khai (nằm trong HTML), nên ghi sẵn làm mặc định; biến môi trường vẫn ghi đè được.
const googleVerification =
  (process.env.GOOGLE_SITE_VERIFICATION || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION)?.trim() ||
  'sc_KHTUQAKfrv6wSrOjJFCL3sLyaOEMFXmJp2YoVh3k';
const bingVerification = (process.env.BING_SITE_VERIFICATION || process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION)?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_SHORT_NAME}` },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_SHORT_NAME,
  authors: [{ name: SITE_AUTHOR, url: SITE_URL }],
  creator: SITE_AUTHOR,
  publisher: SITE_AUTHOR,
  category: 'education',
  openGraph: openGraphFor('/'),
  twitter: { card: 'summary', title: SITE_TITLE, description: SITE_DESCRIPTION, images: ['/brand/logo-512.png'] },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  },
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(bingVerification ? { other: { 'msvalidate.01': bingVerification } } : {}),
  },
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
