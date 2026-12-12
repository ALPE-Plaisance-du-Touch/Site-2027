import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/PageHero';
import { SiteChrome } from '@/components/site/SiteChrome';

export const metadata: Metadata = { title: 'Page introuvable' };

/**
 * Any address no page answers, and the contents that do not exist or are no longer published:
 * the public reads send them to /introuvable, which no page answers either.
 */
export default function NotFound() {
  return (
    <SiteChrome>
      <PageHero title="Page introuvable" trail={[]} lead="Cette page n’existe pas, ou n’existe plus." />
      <div className="mx-auto flex w-full max-w-page flex-col items-start gap-4 px-gutter py-12">
        <p className="m-0 text-lg">Le menu ci-dessus mène à toutes les rubriques du site.</p>
        <Link href="/" className="inline-block py-2 font-bold">
          ← Retour à l’accueil
        </Link>
      </div>
    </SiteChrome>
  );
}
