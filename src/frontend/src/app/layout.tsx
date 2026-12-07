import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { fontVariables } from './fonts';
import './globals.css';
import {
  ALLOW_INDEXING,
  BASE_URL,
  MAIN_CONTENT_ID,
  SITE_DESCRIPTION,
  SITE_LOCALE,
  SITE_NAME,
} from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: { default: SITE_NAME, template: `%s — ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  robots: ALLOW_INDEXING ? undefined : { index: false, follow: false },
  icons: { icon: '/favicon.png' },
};

export const viewport: Viewport = {
  themeColor: '#00a0d0',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render on every request: the CSP nonce set by src/proxy.ts cannot live in a cached page.
  await connection();

  return (
    <html lang={SITE_LOCALE} className={fontVariables}>
      <body>
        <a
          href={`#${MAIN_CONTENT_ID}`}
          className="absolute -top-24 left-2 z-10 rounded-pill bg-inverse px-5 py-3 font-bold text-on-brand hover:text-on-brand focus:top-2"
        >
          Aller au contenu
        </a>
        {children}
      </body>
    </html>
  );
}
