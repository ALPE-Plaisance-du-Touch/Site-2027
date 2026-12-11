import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import type { Place } from '@/lib/api-types';
import { createPlace } from '../actions';
import { PLACES, SCREEN, readPlaces } from '../read';
import { PlaceForm } from './PlaceForm';

export const metadata: Metadata = { title: 'Lieux' };

const COLUMNS: Column<Place>[] = [
  {
    header: 'Nom',
    cell: ({ id, name }) => (
      <Link href={`${PLACES}/${encodeURIComponent(id)}`} className="font-bold">
        {name}
      </Link>
    ),
  },
  { header: 'Adresse', cell: ({ postalAddress }) => postalAddress },
  { header: 'Événements', cell: ({ events }) => events },
];

export default async function PlacesPage() {
  const places = await readPlaces();
  return (
    <>
      <PageHeader
        title="Lieux"
        back={{ href: SCREEN, label: 'Agenda' }}
        summary={`${places.length} ${places.length > 1 ? 'lieux' : 'lieu'}, proposés dans le formulaire des événements.`}
      />
      <DataTable caption="Lieux" columns={COLUMNS} rows={places} rowKey={({ id }) => id} empty="Aucun lieu pour l’instant." />
      <Panel title="Nouveau lieu">
        <PlaceForm action={createPlace} initial={{ name: '', postalAddress: '' }} submitLabel="Ajouter le lieu" />
      </Panel>
    </>
  );
}
