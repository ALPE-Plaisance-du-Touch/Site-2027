import type { Metadata } from 'next';
import { MissingPage } from '@/components/site/MissingPage';

export const metadata: Metadata = { title: 'Page introuvable', robots: { index: false, follow: true } };

/**
 * Where every public address that leads nowhere is sent, and src/proxy.ts answers it with a 404.
 * A page rather than notFound(), which leaves a blank page without JavaScript (verified).
 */
export default function Missing() {
  return <MissingPage />;
}
