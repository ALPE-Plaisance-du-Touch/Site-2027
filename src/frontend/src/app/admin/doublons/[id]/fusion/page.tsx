import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import type { MergePreview } from '@/lib/api-types';
import { MEMBERSHIP_STATUSES, SCHOOL_LEVELS, labelOf } from '@/lib/labels';
import { textParam, withQuery } from '@/lib/query';
import { callAsAccount, requireAccess } from '@/lib/session';
import { displayPhone } from '../../../familles/read';
import { MergeForm } from '../../MergeForm';
import { mergeGroup } from '../../actions';
import { MANAGERS, PATH } from '../../read';

export const metadata: Metadata = { title: 'Fiche finale' };

const count = (value: number, one: string, many: string) => `${value === 0 ? 'Aucun' : value} ${value > 1 ? many : one}`;

/** What the merge gathers around the record. It is corrected on the family's record, afterwards. */
function gathered({ family, mandates, attendances, isLinkedToAccount }: MergePreview): [string, string[]][] {
  return [
    ...(family
      ? ([
          ['Autre parent', family.otherParents.map(({ firstName, lastName }) => `${firstName} ${lastName}`)],
          [
            'Enfants',
            family.children.map(
              ({ school, otherSchool, level }) =>
                `${school ?? (otherSchool ? `${otherSchool} (à vérifier)` : 'Établissement non précisé')}${level ? `, ${labelOf(SCHOOL_LEVELS, level)}` : ''}`,
            ),
          ],
          [
            'Adhésions',
            family.memberships.length > 0
              ? family.memberships.map(({ firstYear, status }) => `${firstYear}-${firstYear + 1}, ${labelOf(MEMBERSHIP_STATUSES, status).toLowerCase()}`)
              : ['Aucune'],
          ],
        ] satisfies [string, string[]][])
      : ([['Famille', ['Aucune']]] satisfies [string, string[]][])),
    ['Mandats', [count(mandates, 'mandat', 'mandats')]],
    ['Présences', [count(attendances, 'réunion', 'réunions').replace(/^Aucun /, 'Aucune ')]],
    ['Compte', [isLinkedToAccount ? 'Lié à un compte' : 'Aucun']],
  ];
}

export default async function FinalRecordPage({ params, searchParams }: PageProps<'/admin/doublons/[id]/fusion'>) {
  const account = await requireAccess(MANAGERS);
  const { id } = await params;
  const result = await callAsAccount<MergePreview>(withQuery(`/api/duplicates/${id}/preview`, { keepId: textParam(await searchParams, 'garder') }));
  if (!result.ok) redirect(`${PATH}/${id}?erreur=${result.error}`);
  const preview = result.data;
  const { person, choices, family, keepId, fingerprint, removedRecords } = preview;
  const isIdentityLocked = preview.isLinkedToAccount && account.role !== 'ADMIN';
  const removed = [
    removedRecords > 1 ? `${removedRecords} fiches` : 'l’autre fiche',
    ...(family?.removedFamilies ? [family.removedFamilies > 1 ? `${family.removedFamilies} familles` : 'l’autre famille'] : []),
  ].join(' et ');

  return (
    <>
      <PageHeader
        title="Fiche finale"
        back={{ href: `${PATH}/${id}`, label: 'Fiches à comparer' }}
        summary="Voici ce que donnera la fusion. Corrigez ce qui doit l’être&nbsp;: rien n’est enregistré avant «&nbsp;Fusionner les fiches&nbsp;»."
      />
      <Panel title="Fiche après la fusion">
        <MergeForm
          // Shown again after a change elsewhere: the fields start from the new values.
          key={fingerprint}
          action={mergeGroup.bind(null, { id: decodeURIComponent(id), keepId, fingerprint, hasFamily: family !== null, isIdentityLocked })}
          initial={{
            firstName: person.firstName,
            lastName: person.lastName,
            email: person.email ?? '',
            phone: person.phone ? displayPhone(person.phone) : '',
            occupation: person.occupation ?? '',
            careersForum: person.careersForum ?? '',
            familyName: family?.name ?? '',
            familyNotes: family?.notes ?? '',
          }}
          choices={{ ...choices, phone: choices.phone.map(displayPhone), ...(family && { familyName: family.names }) }}
          hasFamily={family !== null}
          isIdentityLocked={isIdentityLocked}
        >
          <section aria-labelledby="gathered-title" className="flex flex-col gap-4">
            <h3 id="gathered-title" className="text-lg">
              Réuni sur cette fiche
            </h3>
            <dl className="m-0 grid gap-4 @fields-2:grid-cols-2 @fields-3:grid-cols-3">
              {gathered(preview).map(([term, values]) => (
                <div key={term} className="flex min-w-0 flex-col">
                  <dt className="text-sm font-bold text-strong">{term}</dt>
                  {(values.length > 0 ? values : ['Aucun']).map((value, index) => (
                    <dd key={index} className="m-0 wrap-anywhere">
                      {value}
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
            {family ? <p className="m-0 text-sm text-muted">Les enfants et les adhésions se corrigent ensuite, sur la fiche de la famille.</p> : null}
          </section>
          <p className="m-0">
            La fusion supprime {removed}. Elle ne s’annule pas.
          </p>
        </MergeForm>
      </Panel>
    </>
  );
}
