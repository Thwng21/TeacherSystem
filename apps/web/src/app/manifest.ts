import type { MetadataRoute } from 'next';
import { SITE_DESCRIPTION, SITE_NAME, SITE_SHORT_NAME } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_SHORT_NAME,
    description: SITE_DESCRIPTION,
    start_url: '/',
    display: 'standalone',
    background_color: '#fcfaf5',
    theme_color: '#1a37a8',
    lang: 'vi',
    icons: [
      { src: '/brand/logo-128.png', sizes: '128x128', type: 'image/png' },
      { src: '/brand/logo-256.png', sizes: '256x256', type: 'image/png' },
      { src: '/brand/logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
