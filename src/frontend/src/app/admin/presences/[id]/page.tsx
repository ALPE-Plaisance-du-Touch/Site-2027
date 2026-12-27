import type { Metadata } from 'next';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import type { EventAttendance, Guardian, Page } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { saveAttendance } from '../actions';

export const metadata: Metadata = { title: 'Présences' };

const PATH = '/admin/presences';
const FOUND = 20;

type Person = { id: string; firstName: string; lastName: string; detail: string };

export default async function EventAttendancePage({ params, searchParams }: PageProps<'/admin/presences/[id]'>) {
  await requireAccess('BUREAU');
  const { id } = await params;
  const search = textParam(await searchParams, 'recherche');
  const [event, found] = await Promise.all([
    readAsAccount<EventAttendance>(`/api/attendance/events/${id}`),
    search ? readAsAccount<Page<Guardian>>(withQuery('/api/guardians', { search, pageSize: FOUND })) : null,
  ]);
  const present: Person[] = event.attendees.map(({ id: personId, firstName, lastName, family }) => ({
    id: personId,
    firstName,
    lastName,
    detail: family ? `famille ${family.name}` : '',
  }));
  const others: Person[] = (found?.items ?? [])
    .filter(({ id: personId }) => !present.some((person) => person.id === personId))
    .map(({ id: personId, firstName, lastName, email }) => ({ id: personId, firstName, lastName, detail: email ?? '' }));
  const here = `${PATH}/${encodeURIComponent(event.id)}`;

  const box = (person: Person, isPresent: boolean) => (
    <li key={person.id}>
      <input type="hidden" name="shown" value={person.id} />
      <Checkbox
        id={`present-${person.id}`}
        name="present"
        value={person.id}
        defaultChecked={isPresent}
        label={`${person.firstName} ${person.lastName}`}
        {...(person.detail && { hint: person.detail })}
      />
    </li>
  );

  return (
    <>
      <PageHeader
        title={`Présences · ${event.title}`}
        back={{ href: PATH, label: 'Présences' }}
        summary={`${formatDay(event.startsAt)}. ${present.length} ${present.length > 1 ? 'personnes notées présentes' : present.length === 1 ? 'personne notée présente' : 'Personne n’est encore notée présente'}.`}
      />
      <FilterBar path={here} isFiltered={Boolean(search)}>
        <Input label="Rechercher une personne" name="recherche" hint="Prénom, nom ou adresse e-mail." defaultValue={search} maxLength={80} autoComplete="off" />
      </FilterBar>
      <Panel>
        <form action={saveAttendance.bind(null, event.id)} className="flex flex-col gap-5">
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-3 p-0 font-heading text-lg font-bold text-strong">Présents</legend>
            {present.length > 0 ? (
              <ul className="m-0 grid list-none gap-3 p-0 @fields-2:grid-cols-2 @fields-3:grid-cols-3">{present.map((person) => box(person, true))}</ul>
            ) : (
              <p className="m-0">Aucune pour l’instant&nbsp;: recherchez les personnes venues.</p>
            )}
          </fieldset>
          {search ? (
            <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
              <legend className="mb-3 p-0 font-heading text-lg font-bold text-strong">Trouvées pour «&nbsp;{search}&nbsp;»</legend>
              {others.length > 0 ? (
                <ul className="m-0 grid list-none gap-3 p-0 @fields-2:grid-cols-2 @fields-3:grid-cols-3">{others.map((person) => box(person, false))}</ul>
              ) : (
                <p className="m-0">Personne d’autre ne correspond.</p>
              )}
            </fieldset>
          ) : null}
          <Button type="submit" size="lg" className="self-start">
            Enregistrer les présences
          </Button>
        </form>
      </Panel>
    </>
  );
}
