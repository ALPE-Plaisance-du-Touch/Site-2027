import type { Metadata } from 'next';
import Image from 'next/image';
import type { ReactNode } from 'react';
import logo from '@/assets/logo-alpe.png';
import { Main } from '@/components/Main';

const LOGO_WIDTH = 114;

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function SignInLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-page-muted px-4 py-10">
      <Main className="flex w-full max-w-form flex-col gap-6 rounded-xl border border-line-subtle bg-card px-6 py-10 shadow-md sm:px-8">
        <Image
          src={logo}
          alt="ALPE Plaisance du Touch"
          width={LOGO_WIDTH}
          className="self-start"
          loading="eager"
        />
        {children}
      </Main>
    </div>
  );
}
