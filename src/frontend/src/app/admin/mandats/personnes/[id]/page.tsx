import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { formatDay } from '@/lib/dates';
import { BODIES, FUNCTIONS, labelOf } from '@/lib/labels';
import { requireAccount } from '@/lib/session';
import { updatePerson } from '../../actions';
import { readGuardian } from '../../read';
import { PersonForm } from '../PersonForm';

type Props = PageProps<'/admin/mandats/personnes/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { firstName, lastName } = await readGuardian((await params).id);
  return { title: `${firstName} ${lastName}` };
}

export default async function PersonPage({ params }: Props) {
  const person = await readGuardian((await params).id);
  const account = await requireAccount();
  const { id, firstName, lastName, email, mandates, isLinkedToAccount } = person;
  // A person linked to an account gives it rights: only an administrator may change them.
  const canChange = !isLinkedToAccount || account.role === 'ADMIN';

  return (
    <>
      <PageHeader
        title={`${firstName} ${lastName}`}
        back={{ href: '/admin/mandats', label: 'Équipe et mandats' }}
        summary={`Fiche créée le ${formatDay(person.createdAt)}.`}
      />

      {isLinkedToAccount ? (
        <Callout tone="info" title="Cette personne est liée à un compte de l’administration">
          {canChange
            ? 'Ses mandats du bureau ouvrent les écrans de gestion à ce compte.'
            : 'Seul un admin technique peut modifier ou supprimer sa fiche.'}
        </Callout>
      ) : null}

      <PanelColumns
        aside={
          <>
            <Panel title="Mandats">
              {mandates.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {mandates.map((mandate) => (
                    <li key={mandate.id}>
                      <Link href={`/admin/mandats/${encodeURIComponent(mandate.id)}`}>
                        {labelOf(FUNCTIONS, mandate.function)}
                        {mandate.school ? ` ${mandate.school.shortName}` : ''}, {mandate.schoolYear.label}
                      </Link>{' '}
                      <span className="text-sm text-muted">
                        ({labelOf(BODIES, mandate.body).toLowerCase()}
                        {mandate.endedAt ? `, terminé le ${formatDay(mandate.endedAt)}` : ''})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0">Aucun mandat.</p>
              )}
            </Panel>

            <Panel title="Présences">
              {person.attendances.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {person.attendances.map((event) => (
                    <li key={event.id}>
                      <Link href={`/admin/presences/${encodeURIComponent(event.id)}`}>{event.title}</Link>{' '}
                      <span className="text-sm text-muted">({formatDay(event.startsAt)})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0">Aucune présence à un événement interne.</p>
              )}
            </Panel>

            {canChange ? (
              <Panel title="Suppression">
                <p className="m-0">
                  Supprimer la fiche efface le nom et l’adresse de la personne. Ses fonctions restent
                  dans l’archive, sans nom.
                </p>
                <Link
                  href={`/admin/mandats/personnes/${encodeURIComponent(id)}/supprimer`}
                  className={`self-start ${buttonClasses({ variant: 'outline', size: 'lg' })}`}
                >
                  Supprimer la personne
                </Link>
              </Panel>
            ) : null}
          </>
        }
      >
        <Panel title="Identité">
          {canChange ? (
            <PersonForm
              key={[firstName, lastName, email].join('\u0000')}
              action={updatePerson.bind(null, id)}
              initial={{ firstName, lastName, email: email ?? '' }}
            />
          ) : (
            <p className="m-0 wrap-anywhere">
              {firstName} {lastName}
              {email ? `, ${email}` : ''}
            </p>
          )}
        </Panel>
      </PanelColumns>
    </>
  );
}
