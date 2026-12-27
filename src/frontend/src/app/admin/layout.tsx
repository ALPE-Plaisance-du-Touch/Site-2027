import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/AdminNav';
import { Notice } from '@/components/admin/Notice';
import { screensFor } from '@/components/admin/screens';
import { Main } from '@/components/Main';
import { requireAccount } from '@/lib/session';
import { signOut } from './actions';

export const metadata: Metadata = {
  title: { default: 'Administration', template: '%s — Administration ALPE' },
  robots: { index: false, follow: false },
};

const FOOTER_LINK =
  'cursor-pointer border-0 py-2 text-left text-sm text-on-brand underline hover:text-on-brand hover:no-underline';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const account = await requireAccount();

  return (
    <div className="flex min-h-dvh flex-col bg-page-muted md:flex-row">
      <AdminNav
        groups={screensFor(account)}
        footer={
          <div className="flex flex-col items-start">
            <span className="text-sm wrap-anywhere">{account.name}</span>
            <Link href="/mon-compte" className={FOOTER_LINK}>
              Mon compte
            </Link>
            <form action={signOut}>
              <button type="submit" className={FOOTER_LINK}>
                Se déconnecter
              </button>
            </form>
            <Link href="/" className={FOOTER_LINK}>
              Voir le site
            </Link>
          </div>
        }
      />
      <Main className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-8 md:p-10">
        <Notice />
        {children}
      </Main>
    </div>
  );
}
