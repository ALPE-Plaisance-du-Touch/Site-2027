import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import type { FamilyChild, FamilyMembership, FamilyParent } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import {
  FAMILY_PATHS,
  GUARDIAN_RANKS,
  MEMBER_QUALITIES,
  MEMBERSHIP_STATUSES,
  PAYMENT_MEANS,
  SCHOOL_LEVELS,
  labelOf,
} from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { requireAccount } from '@/lib/session';
import { STATUS_TONES } from '../../adhesions/read';
import { addChild, addParent, removeChild, removeParent, updateChild, updateFamily, updateParent } from '../actions';
import { EMPTY_PARENT } from '../fields';
import { ChildForm, FamilyForm, ParentForm } from '../FamilyForm';
import { OTHER_SCHOOL, PATH, displayPhone, readFamily, schoolChoices } from '../read';

type Props = PageProps<'/admin/familles/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Famille ${(await readFamily((await params).id)).name}` };
}

const parentValues = (parent: FamilyParent) => ({
  firstName: parent.firstName,
  lastName: parent.lastName,
  email: parent.email ?? '',
  phone: parent.phone ? displayPhone(parent.phone) : '',
  occupation: parent.occupation ?? '',
  careersForum: parent.careersForum ?? '',
});

const childValues = (child: FamilyChild) => ({
  school: child.school?.id ?? (child.otherSchool ? OTHER_SCHOOL : ''),
  otherSchool: child.otherSchool ?? '',
  level: child.level ?? '',
});

/** « Enfant 1 : Daudet, CE2 », as a list reads it. */
function childLabel(child: FamilyChild): string {
  const school = child.school?.shortName ?? (child.otherSchool ? `${child.otherSchool} (à vérifier)` : 'établissement non précisé');
  return `Enfant ${child.rank}\u00a0: ${school}${child.level ? `, ${labelOf(SCHOOL_LEVELS, child.level)}` : ''}`;
}

export default async function FamilyPage({ params }: Props) {
  const family = await readFamily((await params).id);
  const [account, schools] = await Promise.all([requireAccount(), schoolChoices()]);
  const { id, name, notes, guardians, children } = family;
  const isAdmin = account.role === 'ADMIN';
  const key = (...parts: (string | null)[]) => parts.join('\u0000');

  return (
    <>
      <PageHeader
        title={`Famille ${name}`}
        back={{ href: PATH, label: 'Familles' }}
        summary={`Fiche créée le ${formatDay(family.createdAt)}. ${guardians.length > 1 ? '2 parents' : guardians.length === 1 ? '1 parent' : 'Aucun parent'}, ${children.length > 1 ? `${children.length} enfants` : children.length === 1 ? '1 enfant' : 'aucun enfant'}.`}
      />

      <PanelColumns
        aside={
          <>
            <Panel title="Enfants">
              {children.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-6 p-0">
                  {children.map((child) => (
                    <li key={child.id} className="flex flex-col gap-4 border-b border-line-subtle pb-6">
                      <h3 className="text-lg">{childLabel(child)}</h3>
                      {child.otherSchool && !child.school ? (
                        <Callout tone="warning" title="Établissement saisi à la main">
                          Choisissez-le dans la liste s’il y figure, pour qu’il compte dans ses effectifs.
                        </Callout>
                      ) : null}
                      <ChildForm
                        key={key(child.school?.id ?? null, child.otherSchool, child.level)}
                        action={updateChild.bind(null, id, child.id)}
                        initial={childValues(child)}
                        schools={schools}
                        otherValue={OTHER_SCHOOL}
                        submitLabel={`Enregistrer l’enfant ${child.rank}`}
                        idPrefix={`child-${child.rank}`}
                      />
                      <form action={removeChild.bind(null, id, child.id)}>
                        <Button type="submit" variant="ghost" size="lg">
                          Retirer l’enfant {child.rank}
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0">Aucun enfant pour l’instant.</p>
              )}
              <h3 className="text-lg">Ajouter un enfant</h3>
              <ChildForm
                action={addChild.bind(null, id)}
                initial={{ school: '', otherSchool: '', level: '' }}
                schools={schools}
                otherValue={OTHER_SCHOOL}
                submitLabel="Ajouter l’enfant"
                idPrefix="child-new"
              />
            </Panel>

            <Panel title="Foyer">
              <FamilyForm key={key(name, notes)} action={updateFamily.bind(null, id)} initial={{ name, notes: notes ?? '' }} />
            </Panel>
          </>
        }
      >
        {guardians.map((parent) => (
          <Panel key={parent.id} title={`${labelOf(GUARDIAN_RANKS, parent.rank)}\u00a0: ${parent.firstName} ${parent.lastName}`}>
            {parent.isLinkedToAccount && !isAdmin ? (
              <Callout tone="info" title="Cette personne est liée à un compte de l’administration">
                Seul un admin technique peut changer son nom ou son adresse e-mail.
              </Callout>
            ) : null}
            <ParentForm
              key={key(...Object.values(parentValues(parent)))}
              action={updateParent.bind(null, id, parent.id)}
              initial={parentValues(parent)}
              submitLabel={`Enregistrer le ${labelOf(GUARDIAN_RANKS, parent.rank).toLowerCase()}`}
              idPrefix={`parent-${parent.rank.toLowerCase()}`}
            />
            {parent.channelInvitedAt ? (
              <p className="m-0 text-sm text-muted">Invité au groupe des adhérents le {formatDay(parent.channelInvitedAt)}.</p>
            ) : null}
            <form action={removeParent.bind(null, id, parent.id)}>
              <Button type="submit" variant="ghost" size="lg">
                Retirer {parent.firstName} {parent.lastName} de la famille
              </Button>
            </form>
          </Panel>
        ))}

        {guardians.length < 2 ? (
          <Panel title={guardians.length === 0 ? 'Ajouter le parent 1' : 'Ajouter le parent 2'}>
            <ParentForm action={addParent.bind(null, id)} initial={EMPTY_PARENT} submitLabel="Ajouter le parent" idPrefix="parent-new" />
          </Panel>
        ) : null}
      </PanelColumns>

      <Panel title="Adhésions">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <Badge tone={family.quality === 'MEMBER' ? 'success' : family.quality === 'TO_RENEW' ? 'warning' : 'neutral'}>
            {labelOf(MEMBER_QUALITIES, family.quality)}
          </Badge>
          {family.path ? <span>Parcours&nbsp;: {labelOf(FAMILY_PATHS, family.path).toLowerCase()}.</span> : null}
        </p>
        <DataTable<FamilyMembership>
          caption="Adhésions de la famille"
          columns={[
            {
              header: 'Année',
              isCompact: true,
              cell: ({ id: membershipId, firstYear }) => (
                <Link href={`/admin/adhesions/${encodeURIComponent(membershipId)}`} className="font-bold">
                  {firstYear}-{firstYear + 1}
                </Link>
              ),
            },
            { header: 'Date', isCompact: true, cell: ({ joinedAt }) => formatDay(joinedAt) },
            { header: 'Cotisation', isCompact: true, cell: ({ feeCents }) => formatEuros(feeCents) },
            { header: 'Mode', cell: ({ paymentMeans }) => labelOf(PAYMENT_MEANS, paymentMeans) },
            {
              header: 'Statut',
              cell: ({ status }) => <Badge tone={STATUS_TONES[status]}>{labelOf(MEMBERSHIP_STATUSES, status)}</Badge>,
            },
          ]}
          rows={family.memberships}
          rowKey={({ id: membershipId }) => membershipId}
          empty="Aucune adhésion pour l’instant."
        />
        <Link
          href={`/admin/adhesions/nouvelle?famille=${encodeURIComponent(id)}`}
          className={`self-start ${buttonClasses({ variant: 'outline', size: 'lg' })}`}
        >
          Saisir une adhésion
        </Link>
      </Panel>

      <Panel title="Suppression">
        {family.memberships.length > 0 ? (
          <p className="m-0">
            Cette famille a adhéré&nbsp;: elle reste, avec ses adhésions, qui sont les comptes de l’association.
          </p>
        ) : (
          <>
            <p className="m-0">
              Supprimer la famille efface ses notes et ses enfants. Ses parents restent connus, avec leurs mandats.
            </p>
            <Link
              href={`${PATH}/${encodeURIComponent(id)}/supprimer`}
              className={`self-start ${buttonClasses({ variant: 'outline', size: 'lg' })}`}
            >
              Supprimer la famille
            </Link>
          </>
        )}
      </Panel>
    </>
  );
}
