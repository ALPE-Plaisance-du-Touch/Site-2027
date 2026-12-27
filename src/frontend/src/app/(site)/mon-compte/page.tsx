import type { Metadata } from 'next';
import Link from 'next/link';
import { signOut } from '@/app/admin/actions';
import { Notice } from '@/components/admin/Notice';
import { PhotoForm } from '@/components/admin/PhotoForm';
import { screensFor } from '@/components/admin/screens';
import { cardClasses } from '@/components/site/Card';
import { PageHero } from '@/components/site/PageHero';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { MyAccount } from '@/lib/api-types';
import { currentSchoolYear, formatMoment } from '@/lib/dates';
import { FUNCTIONS, labelOf } from '@/lib/labels';
import { readAsAccount, requireAccount } from '@/lib/session';
import { NameForm } from './NameForm';
import { removeMyPhoto, saveMyPhoto, setDisplayConsent, signOutEverywhere } from './actions';

export const metadata: Metadata = { title: 'Mon compte', robots: { index: false, follow: false } };

const SECTION = `${cardClasses()} flex min-w-0 flex-col gap-5 p-6`;

type Mandate = MyAccount['mandates'][number];

const nameOfMandate = ({ function: held, school }: Mandate) => `${labelOf(FUNCTIONS, held)}${school ? ` ${school}` : ''}`;

/** What the person may open, and where each right comes from: a role, or their place this year. */
function rightsOf({ role, isBureauMember, isTreasurer, headOfListSchools, hasFamily, mandates }: MyAccount) {
  const until = `jusqu’au 31\u00a0août ${currentSchoolYear().split('-')[1]}`;
  const held = (body: Mandate['body'] | null) =>
    mandates
      .filter((mandate) => mandate.isCurrent && (body === null || mandate.body === body))
      .map((mandate) => nameOfMandate(mandate).toLowerCase())
      .join(', ');
  return [
    role === 'ADMIN' ? { opens: 'Toute l’administration', from: 'Rôle d’admin technique.' } : null,
    role === 'EDITOR' ? { opens: 'Contenu et messages', from: 'Rôle d’éditeur, donné par un admin technique.' } : null,
    isBureauMember
      ? { opens: 'Adhésions, Délégués, Association et messages', from: `Mandat au bureau (${held('BUREAU')}), ${until}.` }
      : null,
    isTreasurer && !isBureauMember ? { opens: 'Adhésions', from: `Mandat de trésorerie (${held(null)}), ${until}.` } : null,
    ...headOfListSchools.map(({ shortName }) => ({
      opens: `Liste et messages de l’établissement ${shortName}`,
      from: `Tête de liste, ${until}.`,
    })),
    hasFamily ? { opens: 'Ma famille', from: 'Parent d’une famille enregistrée.' } : null,
  ].filter((right) => right !== null);
}

/** « Mon compte »: for whoever is signed in, volunteer or parent. */
export default async function MyAccountPage() {
  const account = await requireAccount();
  const mine = await readAsAccount<MyAccount>('/api/my-account');
  const rights = rightsOf(mine);

  return (
    <>
      <PageHero title="Mon compte" trail={[]} lead="Votre nom, vos accès et ce que le site montre de vous." />
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12">
        <Notice />

        <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 empty:hidden">
          {screensFor(account).length > 0 ? (
            <li>
              <Link href="/admin" className="inline-block py-2 font-bold">
                Aller à l’administration&nbsp;→
              </Link>
            </li>
          ) : null}
          {mine.hasFamily ? (
            <li>
              <Link href="/ma-famille" className="inline-block py-2 font-bold">
                Ma famille&nbsp;: coordonnées, enfants, adhésion&nbsp;→
              </Link>
            </li>
          ) : null}
        </ul>

        <div className="grid items-start gap-8 lg:grid-cols-2">
          <section aria-labelledby="identite" className={SECTION}>
            <h2 id="identite" className="text-xl">
              Mon identité
            </h2>
            <NameForm key={mine.name} name={mine.name} />
            <div className="flex flex-col gap-1">
              <p className="m-0 wrap-anywhere">
                <strong>Adresse e-mail&nbsp;:</strong> {mine.email}
              </p>
              <p className="m-0 text-sm text-muted">
                Elle sert à vous connecter. Pour la changer, <Link href="/contact" className="underline">écrivez à l’association</Link>.
              </p>
            </div>
          </section>

          <section aria-labelledby="acces" className={SECTION}>
            <h2 id="acces" className="text-xl">
              Mes accès
            </h2>
            {rights.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-4 p-0">
                {rights.map(({ opens, from }) => (
                  <li key={opens} className="flex flex-col gap-1">
                    <strong>{opens}</strong>
                    <span className="text-sm text-muted">{from}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0">
                Votre compte n’ouvre aucun écran. Si vous participez à la gestion du site, demandez un rôle à un admin technique.
              </p>
            )}
          </section>

          {mine.mandates.length > 0 ? (
            <section aria-labelledby="mandats" className={SECTION}>
              <h2 id="mandats" className="text-xl">
                Mes mandats
              </h2>
              <p className="m-0">
                Avec votre accord, la page <Link href="/association/equipe" className="underline">L’équipe</Link> montre votre nom et
                votre photo. Sans lui, elle ne montre que la fonction, et vos accès ne changent pas. Il est redemandé chaque année.
              </p>
              <ul className="m-0 flex list-none flex-col gap-5 p-0">
                {mine.mandates.map((mandate) => (
                  <li key={mandate.id} className="flex flex-col items-start gap-3 border-t border-line-subtle pt-5">
                    <h3 className="text-lg">
                      {nameOfMandate(mandate)}, {mandate.schoolYear}
                    </h3>
                    <Badge tone={mandate.displayConsent ? 'success' : 'warning'}>
                      {mandate.displayConsent ? 'Accord donné' : 'Accord non donné'}
                    </Badge>
                    <form action={setDisplayConsent.bind(null, mandate.id, !mandate.displayConsent, mandate.isCurrent)}>
                      <Button type="submit" variant={mandate.displayConsent ? 'outline' : 'primary'} size="lg">
                        {mandate.displayConsent ? 'Retirer mon accord' : 'Donner mon accord'}
                        <span className="sr-only">
                          {' '}
                          pour {nameOfMandate(mandate)}, {mandate.schoolYear}
                        </span>
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {mine.mandates.length > 0 ? (
            <section aria-labelledby="ma-photo" className={SECTION}>
              <h2 id="ma-photo" className="text-xl">
                Ma photo
              </h2>
              <p className="m-0">
                Pour la page «&nbsp;L’équipe&nbsp;», avec votre accord seulement. Elle s’affiche sans validation&nbsp;; un admin technique peut
                la remplacer ou la retirer.
              </p>
              <PhotoForm key={mine.photo?.id ?? ''} name={mine.name} photo={mine.photo} save={saveMyPhoto} remove={removeMyPhoto} />
            </section>
          ) : null}

          <section aria-labelledby="connexions" className={SECTION}>
            <h2 id="connexions" className="text-xl">
              Mes connexions
            </h2>
            <p className="m-0">Dernière connexion&nbsp;: {mine.lastLoginAt ? formatMoment(mine.lastLoginAt) : 'inconnue'}.</p>
            <p className="m-0">
              Après un passage sur un ordinateur partagé, «&nbsp;Me déconnecter partout&nbsp;» ferme votre session sur tous les appareils,
              celui-ci compris.
            </p>
            <div className="flex flex-wrap gap-3">
              <form action={signOut}>
                <Button type="submit" size="lg">
                  Me déconnecter
                </Button>
              </form>
              <form action={signOutEverywhere}>
                <Button type="submit" variant="outline" size="lg">
                  Me déconnecter partout
                </Button>
              </form>
            </div>
          </section>

          <section aria-labelledby="donnees" className={SECTION}>
            <h2 id="donnees" className="text-xl">
              Mes données
            </h2>
            <p className="m-0">
              Sans connexion pendant deux ans, votre compte est désactivé, puis supprimé un an plus tard. Pour recevoir une copie de vos
              données ou demander leur suppression, <Link href="/contact" className="underline">écrivez à l’association</Link>.
            </p>
            <Link href="/politique-de-confidentialite" className="self-start py-2 font-bold">
              Vos données et vos droits&nbsp;→
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
