import type { Metadata } from 'next';
import { MissingPage } from '@/components/site/MissingPage';
import { SiteChrome } from '@/components/site/SiteChrome';

export const metadata: Metadata = { title: 'Page introuvable' };

/** An address under /admin that no page answers: public ones go to the catch-all of the pages. */
export default function NotFound() {
  return (
    <SiteChrome>
      <MissingPage />
    </SiteChrome>
  );
}
