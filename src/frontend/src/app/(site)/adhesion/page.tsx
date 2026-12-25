import type { Metadata } from 'next';
import Link from 'next/link';
import { cardClasses } from '@/components/site/Card';
import { PageHero } from '@/components/site/PageHero';
import { StatTile } from '@/components/site/StatTile';
import { buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { helloAssoForm } from '@/lib/membership';
import { formatEuros } from '@/lib/money';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { PublicMembership, PublicSettings } from '@/lib/public-types';

const LEAD = 'Une adhésion par famille et par année scolaire\u00a0: elle donne voix au chapitre dans chacun des établissements où nous sommes présents.';

export const metadata: Metadata = publicMetadata({ title: 'Adhésion', description: LEAD, path: '/adhesion' });

const REASONS = [
  'Vous soutenez des parents bénévoles qui représentent les familles aux conseils d’école et d’administration.',
  'Vous faites vivre les bourses aux vêtements, le forum des métiers et les actions de l’année.',
  'Vous gardez une association locale et indépendante\u00a0: la cotisation et les bourses sont nos seules ressources.',
];

export default async function MembershipPage() {
  const [membership, settings] = await Promise.all([
    readPublic<PublicMembership>('/api/public/membership'),
    readPublic<PublicSettings>('/api/public/settings'),
  ]);
  const form = helloAssoForm(membership, settings);
  const year = membership.schoolYear;

  return (
    <>
      <PageHero title="Adhésion" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-gutter py-12 lg:flex-row lg:items-start">
        <div className="flex min-w-0 max-w-narrow flex-1 flex-col gap-10">
          <section aria-labelledby="rejoindre" className="flex flex-col items-start gap-5">
            <h2 id="rejoindre" className="text-2xl sm:text-3xl">
              Adhérer pour l’année {year}
            </h2>
            {form ? (
              <>
                <p className="m-0 text-md">
                  L’adhésion se règle en ligne sur HelloAsso, la plateforme des associations&nbsp;: vous recevez votre reçu par
                  e-mail.
                </p>
                <a href={form} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
                  Adhérer pour {year} sur HelloAsso
                </a>
              </>
            ) : (
              <Callout tone="info" title={`Les adhésions pour ${year} ouvrent bientôt`}>
                Le formulaire en ligne n’est pas encore prêt. Revenez dans quelques jours, ou{' '}
                <Link href="/contact?sujet=MEMBERSHIP" className="underline">
                  écrivez-nous
                </Link>{' '}
                pour que nous vous prévenions.
              </Callout>
            )}
            <p className="m-0 text-sm text-muted">
              Jusqu’au 30 juin, l’adhésion vaut pour l’année scolaire en cours&nbsp;; à partir du 1er juillet, pour l’année
              suivante.
            </p>
          </section>

          <section aria-labelledby="pourquoi" className="flex flex-col gap-4">
            <h2 id="pourquoi" className="text-2xl sm:text-3xl">
              Pourquoi adhérer
            </h2>
            <ul className="m-0 flex list-disc flex-col gap-2 pl-6 text-md">
              {REASONS.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="autrement" className="flex flex-col gap-4">
            <h2 id="autrement" className="text-2xl sm:text-3xl">
              Par chèque ou en espèces
            </h2>
            <p className="m-0 text-md">
              Vous pouvez aussi régler par chèque à l’ordre de l’ALPE, ou en espèces, auprès d’un membre du bureau.{' '}
              <Link href="/contact?sujet=MEMBERSHIP" className="underline">
                Écrivez-nous
              </Link>{' '}
              pour convenir de la remise.
            </p>
          </section>
        </div>

        <aside aria-label="Cotisation" className={`${cardClasses()} flex flex-col gap-3 p-6 lg:w-sidebar lg:shrink-0`}>
          {membership.feeCents !== null ? (
            <StatTile tone="secondary" value={formatEuros(membership.feeCents)} label="par famille" subLabel={`pour l’année ${year}`} />
          ) : (
            <p className="m-0 leading-normal">La cotisation de l’année {year} n’est pas encore fixée.</p>
          )}
        </aside>
      </div>
    </>
  );
}
