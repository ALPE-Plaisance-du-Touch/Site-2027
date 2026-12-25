import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { canOpen } from '@/lib/access';
import type { Candidate, ElectoralList, Page } from '@/lib/api-types';
import { CANDIDATE_ROLES, ELECTION_RESULTS, FEE_STATUSES, labelOf } from '@/lib/labels';
import { readAsAccount, requireAccess } from '@/lib/session';
import { addCandidate, removeCandidate, updateCandidate, updatePublication, updateResults } from '../actions';
import { COUNT_FIELDS } from '../fields';
import { CandidateForm, PublicationForm, ResultsForm } from '../ListForm';
import { MANAGERS, PATH, readList } from '../read';

type Props = PageProps<'/admin/elections/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const list = await readList((await params).id);
  return { title: `Élections ${list.firstYear}-${list.firstYear + 1} · ${list.school.shortName}` };
}

const number = (value: number | null) => (value === null ? '' : String(value));
const shown = (value: number | null, unit = '') => (value === null ? 'non connu' : `${String(value).replace('.', ',')}${unit}`);

const candidateValues = (candidate: Candidate) => ({
  firstName: candidate.firstName,
  lastName: candidate.lastName,
  role: candidate.role,
  result: candidate.result ?? '',
  guardianId: candidate.guardian?.id ?? '',
  notes: candidate.notes ?? '',
});

const FEE_TONES = { UP_TO_DATE: 'success', TO_REMIND: 'warning', UNKNOWN: 'neutral' } as const;

/** The people a candidate may be: the records of the same name, and the one linked already. */
async function peopleFor(candidate: Candidate): Promise<[string, string][]> {
  const { items } = await readAsAccount<Page<{ id: string; firstName: string; lastName: string; email: string | null }>>(
    `/api/guardians?search=${encodeURIComponent(candidate.lastName)}&pageSize=20`,
  );
  const found = items.map(({ id, firstName, lastName, email }): [string, string] => [id, `${firstName} ${lastName}${email ? ` (${email})` : ''}`]);
  const linked = candidate.guardian;
  return linked && !found.some(([id]) => id === linked.id) ? [[linked.id, `${linked.firstName} ${linked.lastName}`], ...found] : found;
}

export default async function ElectoralListPage({ params }: Props) {
  const account = await requireAccess(MANAGERS);
  const list: ElectoralList = await readList((await params).id);
  const isBureau = canOpen(account, 'BUREAU');
  const people = isBureau ? await Promise.all(list.candidates.map(peopleFor)) : [];
  const year = `${list.firstYear}-${list.firstYear + 1}`;

  return (
    <>
      <PageHeader
        title={`Élections ${year} · ${list.school.shortName}`}
        back={{ href: `${PATH}?annee=${list.firstYear}`, label: `Élections ${year}` }}
        summary={`${list.school.fullName}, ${list.school.town}.`}
      />
      <p className="m-0">
        <Link href={`/etablissements/${encodeURIComponent(list.school.slug)}`} className="underline">
          Voir la page publique de l’établissement
        </Link>
      </p>

      <Panel title="Résultats">
        <p className="m-0">
          Exprimés&nbsp;: {shown(list.expressed)} · participation&nbsp;: {shown(list.turnout, '\u00a0%')} · titulaires manquants&nbsp;:{' '}
          {shown(list.missingTitulars)}.
        </p>
        <ResultsForm
          key={list.updatedAt}
          action={updateResults.bind(null, list.id)}
          initial={{
            ...(Object.fromEntries(COUNT_FIELDS.map((field) => [field, number(list[field])])) as Record<(typeof COUNT_FIELDS)[number], string>),
            turnoutPercent: list.turnoutPercent === null ? '' : String(list.turnoutPercent).replace('.', ','),
            notes: list.notes ?? '',
          }}
        />
      </Panel>

      <Panel title="Publication et messages">
        <PublicationForm
          key={list.updatedAt}
          action={updatePublication.bind(null, list.id)}
          initial={{ shown: list.shown, nameFormat: list.nameFormat, contactEmails: list.contactEmails.join('; ') }}
        />
      </Panel>

      <Panel title="Candidats">
        {list.toRemind > 0 ? (
          <p className="m-0">
            {list.toRemind} {list.toRemind > 1 ? 'candidats dont la famille n’a pas cotisé' : 'candidat dont la famille n’a pas cotisé'} cette
            année&nbsp;: à relancer.
          </p>
        ) : null}
        {list.candidates.length === 0 ? <p className="m-0">Aucun candidat pour l’instant.</p> : null}
        <ul className="m-0 flex list-none flex-col gap-6 p-0">
          {list.candidates.map((candidate, index) => (
            <li key={candidate.id} className="flex flex-col gap-4 border-b border-line-subtle pb-6">
              <h3 className="flex flex-wrap items-center gap-2 text-lg">
                {candidate.position}. {candidate.firstName} {candidate.lastName}
                <span className="text-base font-regular text-muted">
                  {labelOf(CANDIDATE_ROLES, candidate.role)}
                  {candidate.result ? `, ${labelOf(ELECTION_RESULTS, candidate.result).toLowerCase()}` : ''}
                </span>
              </h3>
              <p className="m-0 flex flex-wrap items-center gap-2">
                Cotisation&nbsp;: <Badge tone={FEE_TONES[candidate.feeStatus]}>{labelOf(FEE_STATUSES, candidate.feeStatus)}</Badge>
                {candidate.guardian?.family && isBureau ? (
                  <Link href={`/admin/familles/${encodeURIComponent(candidate.guardian.family.id)}`} className="underline">
                    Famille {candidate.guardian.family.name}
                  </Link>
                ) : null}
              </p>
              <CandidateForm
                key={JSON.stringify(candidateValues(candidate))}
                action={updateCandidate.bind(null, list.id, candidate.id)}
                initial={candidateValues(candidate)}
                submitLabel={`Enregistrer le candidat ${candidate.position}`}
                idPrefix={`candidat-${candidate.position}`}
                {...(isBureau && { people: people[index] ?? [] })}
                mayAppointHead={isBureau}
              />
              <form action={removeCandidate.bind(null, list.id, candidate.id)}>
                <Button type="submit" variant="ghost" size="lg">
                  Retirer {candidate.firstName} {candidate.lastName} de la liste
                </Button>
              </form>
            </li>
          ))}
        </ul>
        <h3 className="text-lg">Ajouter un candidat</h3>
        <CandidateForm
          action={addCandidate.bind(null, list.id)}
          initial={{ firstName: '', lastName: '', role: 'CANDIDATE', result: '', guardianId: '', notes: '' }}
          submitLabel="Ajouter le candidat"
          idPrefix="candidat-nouveau"
          mayAppointHead={isBureau}
        />
      </Panel>
    </>
  );
}
