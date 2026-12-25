import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import { BODIES, FUNCTIONS, labelOf } from '@/lib/labels';
import { renewTeam } from '../actions';
import { chosenYear, nameOf, readMandates, readYears, teamPath } from '../read';

export const metadata: Metadata = { title: 'Reconduire l’équipe' };

export default async function RenewTeamPage({
  searchParams,
}: PageProps<'/admin/mandats/reconduire'>) {
  const year = await chosenYear(await searchParams);
  const previous = (await readYears()).find(
    ({ firstYear }) => year && firstYear === year.firstYear - 1,
  );
  if (!year || !previous) redirect('/admin/mandats');

  // As the API does it: ended mandates and deleted people stay behind.
  const team = (await readMandates(previous.id)).filter(
    ({ endedAt, guardian }) => !endedAt && guardian,
  );
  const present = new Set(
    (await readMandates(year.id)).map(
      (mandate) => `${mandate.guardian?.id}|${mandate.function}|${mandate.school?.id}`,
    ),
  );
  const carried = team.filter(
    (mandate) => !present.has(`${mandate.guardian?.id}|${mandate.function}|${mandate.school?.id}`),
  );

  return (
    <ConfirmStep
      title={`Reconduire l’équipe ${previous.label} en ${year.label}\u00a0?`}
      action={renewTeam.bind(null, year.id)}
      actionLabel={`Reconduire ${carried.length} ${carried.length > 1 ? 'mandats' : 'mandat'}`}
      cancelHref={teamPath(year.id)}
    >
      {carried.length > 0 ? (
        <>
          <p className="m-0">
            Ces mandats seront recopiés en {year.label}, dans le même ordre. L’accord d’affichage
            sera demandé à nouveau à chacun, et les notes ne suivent pas.
          </p>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
            {carried.map((mandate) => (
              <li key={mandate.id}>
                {nameOf(mandate.guardian)}&nbsp;: {labelOf(FUNCTIONS, mandate.function)}
                {mandate.school ? ` ${mandate.school.shortName}` : ''} (
                {labelOf(BODIES, mandate.body).toLowerCase()})
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="m-0">
          Rien à reconduire&nbsp;: chaque mandat en cours de {previous.label} a déjà son équivalent en{' '}
          {year.label}.
        </p>
      )}
    </ConfirmStep>
  );
}
