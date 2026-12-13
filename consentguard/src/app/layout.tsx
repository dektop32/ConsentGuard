import type { Metadata, Viewport } from 'next';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/400.css';
import './globals.css';
import { Providers } from '@/components/providers';
import { themeInitScript } from '@/lib/client/theme';

export const metadata: Metadata = {
  title: { default: 'ConsentGuard · DPDP consent management', template: '%s · ConsentGuard' },
  description: 'Consent management platform aligned with India\u2019s Digital Personal Data Protection Act, 2023.',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  applicationName: 'ConsentGuard',
  appleWebApp: { capable: true, title: 'ConsentGuard', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#6366f1' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0c18' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <div className="mesh-bg" aria-hidden />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
