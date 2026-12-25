import type { Metadata } from 'next';
import Link from 'next/link';
import { AudienceChoice } from '@/components/site/AudienceChoice';
import { PageHero } from '@/components/site/PageHero';
import { publicMetadata } from '@/lib/seo';

const LEAD = 'Nous comptons les visites du site sans cookie, sur notre propre serveur. Vous pouvez le refuser.';

export const metadata: Metadata = publicMetadata({ title: 'Mesure d’audience', description: LEAD, path: '/mesure-d-audience' });

export default function AudiencePage() {
  return (
    <>
      <PageHero title="Mesure d’audience" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-gutter py-12 [&>*]:max-w-narrow">
        <p>
          Umami, installé sur le serveur du site, compte les pages vues, le site d’où vous venez, le type d’appareil et
          le pays. Il ne dépose aucun cookie, ne garde aucun identifiant d’une visite à l’autre et ne transmet rien à un
          autre service. Les pages de l’administration ne sont pas mesurées, et les données sont effacées après 13 mois.
        </p>
        <p>
          Votre choix vaut pour ce navigateur. Le réglage «&nbsp;Ne pas me suivre&nbsp;» de votre navigateur, quand il existe, est
          aussi respecté.
        </p>
        <AudienceChoice />
        <p>
          Le reste de ce que nous faisons de vos données est dans la{' '}
          <Link href="/politique-de-confidentialite" className="underline">
            politique de confidentialité
          </Link>
          .
        </p>
      </div>
    </>
  );
}
