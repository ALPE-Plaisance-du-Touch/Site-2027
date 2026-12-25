import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import type { InternalEvent } from '@/lib/api-types';
import { currentSchoolYear, formatDay } from '@/lib/dates';
import { textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';

export const metadata: Metadata = { title: 'Présences' };

const PATH = '/admin/presences';

export default async function AttendancePage({ searchParams }: PageProps<'/admin/presences'>) {
  await requireAccess('BUREAU');
  const typed = Number(textParam(await searchParams, 'annee'));
  const year = Number.isInteger(typed) && typed >= 2000 && typed <= 2100 ? typed : Number(currentSchoolYear().slice(0, 4));
  const { items } = await readAsAccount<{ items: InternalEvent[] }>(withQuery('/api/attendance/events', { year }));

  return (
    <>
      <PageHeader
        title={`Présences ${year}-${year + 1}`}
        summary="Les événements internes de l’année, tirés de l’agenda. Ouvrez-en un pour noter qui est venu."
        back={{ href: withQuery(PATH, { annee: year - 1 }), label: `Présences ${year - 1}-${year}` }}
      />
      {items.length === 0 ? (
        <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">
          Aucun événement interne cette année. Créez-en un dans l’agenda, en visibilité «&nbsp;Interne&nbsp;».
        </p>
      ) : (
        <ul aria-label="Événements internes" className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line-subtle bg-card p-0 shadow-sm">
          {items.map(({ id, title, startsAt, attendees }) => (
            <li key={id} className="flex flex-col gap-1 border-t border-line-subtle px-5 py-4 first:border-t-0">
              <Link href={`${PATH}/${encodeURIComponent(id)}`} className="font-bold wrap-anywhere">
                {title}
              </Link>
              <span className="text-sm text-muted">
                {formatDay(startsAt)} · {attendees} {attendees > 1 ? 'présents' : 'présent'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
