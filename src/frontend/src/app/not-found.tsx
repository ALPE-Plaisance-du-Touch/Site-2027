import type { Metadata } from 'next';
import Link from 'next/link';
import { Main } from '@/components/Main';

export const metadata: Metadata = { title: 'Page introuvable' };

export default function NotFound() {
  return (
    <Main className="mx-auto flex max-w-narrow flex-col items-start gap-6 px-gutter py-20">
      <h1>Page introuvable</h1>
      <p className="text-lg">Cette page n&apos;existe pas, ou n&apos;existe plus.</p>
      <Link href="/" className="font-bold">
        ← Retour au site
      </Link>
    </Main>
  );
}
