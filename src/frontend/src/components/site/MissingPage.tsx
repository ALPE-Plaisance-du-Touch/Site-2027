import Link from 'next/link';
import { PageHero } from './PageHero';

/** What a visitor sees at an address that leads nowhere, inside the site's chrome. */
export function MissingPage() {
  return (
    <>
      <PageHero title="Page introuvable" trail={[]} lead="Cette page n’existe pas, ou n’existe plus." />
      <div className="mx-auto flex w-full max-w-page flex-col items-start gap-4 px-gutter py-12">
        <p className="m-0 text-lg">Le menu ci-dessus mène à toutes les rubriques du site.</p>
        <Link href="/" className="inline-block py-2 font-bold">
          ← Retour à l’accueil
        </Link>
      </div>
    </>
  );
}
