import type { MetadataRoute } from 'next';

/** PWA manifest: lets phone users install ConsentGuard to their home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ConsentGuard',
    short_name: 'ConsentGuard',
    description: 'Consent management aligned with India\u2019s DPDP Act 2023.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0c18',
    theme_color: '#6366f1',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  };
}
