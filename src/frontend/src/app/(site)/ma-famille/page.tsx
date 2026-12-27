import type { Metadata } from 'next';
import Link from 'next/link';
import { ChildForm, ParentForm } from '@/app/admin/familles/FamilyForm';
import { EMPTY_PARENT } from '@/app/admin/familles/fields';
import { OTHER_SCHOOL, displayPhone, schoolChoices } from '@/app/admin/familles/read';
import { Notice } from '@/components/admin/Notice';
import { cardClasses } from '@/components/site/Card';
import { PageHero } from '@/components/site/PageHero';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import type { MyFamily } from '@/lib/api-types';
import { formatLongDay } from '@/lib/dates';
import { GUARDIAN_RANKS, SCHOOL_LEVELS, labelOf } from '@/lib/labels';
import { readAsAccount, requireAccount } from '@/lib/session';
import { addMyChild, addMyParent, inviteParent, removeMyChild, updateMyChild, updateMyParent } from './actions';

export const metadata: Metadata = { title: 'Ma famille', robots: { index: false, follow: false } };

const SECTION = `${cardClasses()} flex flex-col gap-5 p-6`;

const STATES: Record<MyFamily['membership']['state'], string> = {
  VALIDATED: 'à jour',
  PENDING: 'en attente du règlement',
  NONE: 'pas encore réglée',
};

/** « Ma famille »: a parent reads and corrects their family's record. */
export default async function MyFamilyPage() {
  const account = await requireAccount();
  if (!account.familyId) {
    return (
      <>
        <PageHero title="Ma famille" trail={[]} />
        <div className="mx-auto w-full max-w-page px-gutter py-12 [&>*]:max-w-narrow">
          <Callout tone="info" title="Votre compte n’est lié à aucune famille">
            Écrivez à l’association depuis la page <Link href="/contact" className="underline">Contact</Link> si vous pensez qu’il devrait
            l’être.
          </Callout>
        </div>
      </>
    );
  }
  const [family, schools] = await Promise.all([readAsAccount<MyFamily>('/api/my-family'), schoolChoices()]);
  const { membership } = family;
  const isMember = membership.quality !== 'NON_MEMBER';
  const key = (...parts: (string | null)[]) => parts.join('\u0000');

  return (
    <>
      <PageHero title="Ma famille" trail={[]} lead={`Famille ${family.name}. Ce que l’association sait de vous, à corriger vous-même.`} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12">
        <Notice />
        <Link href="/mon-compte" className="self-start py-2 font-bold">
          Mon compte&nbsp;: nom, accès, déconnexion&nbsp;→
        </Link>

        <section aria-labelledby="adhesion" className={SECTION}>
          <h2 id="adhesion" className="text-xl">
            Adhésion {membership.schoolYear}
          </h2>
          <p className="m-0 text-md">
            {membership.state === 'NONE' && membership.quality === 'TO_RENEW'
              ? `Votre adhésion de l’an dernier vous donne accès jusqu’au 30 septembre\u00a0: renouvelez-la pour ${membership.schoolYear}.`
              : `Votre adhésion pour ${membership.schoolYear} est ${STATES[membership.state]}.`}
          </p>
          {membership.state === 'NONE' ? (
            <Link href="/adhesion" className={`self-start ${buttonClasses({ variant: 'secondary', size: 'lg' })}`}>
              {membership.quality === 'NON_MEMBER' ? `Adhérer pour ${membership.schoolYear}` : 'Renouveler mon adhésion'}
            </Link>
          ) : null}
          {isMember && family.membersChannelUrl ? (
            <p className="m-0">
              <a href={family.membersChannelUrl} className="underline" rel="noopener noreferrer">
                Rejoindre le groupe WhatsApp des adhérents
              </a>
            </p>
          ) : null}
        </section>

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-8">
            {family.guardians.map((parent) => {
              const isMe = parent.id === account.guardianId;
              const values = {
                firstName: parent.firstName,
                lastName: parent.lastName,
                email: parent.email ?? '',
                phone: parent.phone ? displayPhone(parent.phone) : '',
                occupation: parent.occupation ?? '',
                careersForum: parent.careersForum ?? '',
              };
              const rank = labelOf(GUARDIAN_RANKS, parent.rank);
              return (
                <section key={parent.id} aria-labelledby={`parent-${parent.rank}`} className={SECTION}>
                  <h2 id={`parent-${parent.rank}`} className="text-xl">
                    {rank}&nbsp;: {parent.firstName} {parent.lastName}
                    {isMe ? ' (vous)' : ''}
                  </h2>
                  <ParentForm
                    key={key(...Object.values(values))}
                    action={updateMyParent.bind(null, parent.id)}
                    initial={values}
                    submitLabel={`Enregistrer ${isMe ? 'mes coordonnées' : `le ${rank.toLowerCase()}`}`}
                    idPrefix={`parent-${parent.rank.toLowerCase()}`}
                  />
                  {!isMe && !parent.isLinkedToAccount && parent.email ? (
                    <form action={inviteParent.bind(null, parent.id)} className="flex flex-col gap-2">
                      <p className="m-0 text-sm text-muted">
                        {parent.firstName} recevra un lien pour se connecter à «&nbsp;Ma famille&nbsp;» avec son adresse.
                      </p>
                      <Button type="submit" variant="outline" size="lg" className="self-start">
                        Inviter {parent.firstName}
                      </Button>
                    </form>
                  ) : null}
                </section>
              );
            })}
            {family.guardians.length < 2 ? (
              <section aria-labelledby="parent-nouveau" className={SECTION}>
                <h2 id="parent-nouveau" className="text-xl">
                  Ajouter le parent 2
                </h2>
                <ParentForm action={addMyParent} initial={EMPTY_PARENT} submitLabel="Ajouter le parent" idPrefix="parent-new" />
              </section>
            ) : null}
          </div>

          <section aria-labelledby="enfants" className={SECTION}>
            <h2 id="enfants" className="text-xl">
              Enfants
            </h2>
            <p className="m-0 text-sm text-muted">Leur établissement et leur niveau seulement&nbsp;: jamais leur nom.</p>
            {family.children.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-6 p-0">
                {family.children.map((child) => {
                  const values = {
                    school: child.school?.id ?? (child.otherSchool ? OTHER_SCHOOL : ''),
                    otherSchool: child.otherSchool ?? '',
                    level: child.level ?? '',
                  };
                  return (
                    <li key={child.id} className="flex flex-col gap-4 border-b border-line-subtle pb-6">
                      <h3 className="text-lg">
                        Enfant {child.rank}&nbsp;: {child.school?.shortName ?? child.otherSchool ?? 'établissement non précisé'}
                        {child.level ? `, ${labelOf(SCHOOL_LEVELS, child.level)}` : ''}
                      </h3>
                      <ChildForm
                        key={key(values.school, values.otherSchool, values.level)}
                        action={updateMyChild.bind(null, child.id)}
                        initial={values}
                        schools={schools}
                        otherValue={OTHER_SCHOOL}
                        submitLabel={`Enregistrer l’enfant ${child.rank}`}
                        idPrefix={`child-${child.rank}`}
                      />
                      <form action={removeMyChild.bind(null, child.id)}>
                        <Button type="submit" variant="ghost" size="lg">
                          Retirer l’enfant {child.rank}
                        </Button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="m-0">Aucun enfant enregistré.</p>
            )}
            <h3 className="text-lg">Ajouter un enfant</h3>
            <ChildForm
              action={addMyChild}
              initial={{ school: '', otherSchool: '', level: '' }}
              schools={schools}
              otherValue={OTHER_SCHOOL}
              submitLabel="Ajouter l’enfant"
              idPrefix="child-new"
            />
          </section>
        </div>

        <p className="m-0 text-sm text-muted">
          Sans nouvelle adhésion, l’association garde ces informations jusqu’au {formatLongDay(`${family.keptUntil}T12:00:00Z`)}, puis les
          efface. <Link href="/politique-de-confidentialite" className="underline">Vos données et vos droits</Link>
        </p>
      </div>
    </>
  );
}
