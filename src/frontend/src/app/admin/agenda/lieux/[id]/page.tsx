import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { buttonClasses } from '@/components/ui/Button';
import { updatePlace } from '../../actions';
import { PLACES, readPlace } from '../../read';
import { PlaceForm } from '../PlaceForm';

type Props = PageProps<'/admin/agenda/lieux/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readPlace((await params).id))?.name ?? 'Lieu' };
}

export default async function PlacePage({ params }: Props) {
  const place = await readPlace((await params).id);
  if (!place) redirect('/admin/introuvable');
  const key = encodeURIComponent(place.id);
  return (
    <>
      <PageHeader title={place.name} back={{ href: PLACES, label: 'Lieux' }} summary={`${place.events} ${place.events > 1 ? 'événements' : 'événement'}, passés compris.`} />
      <PanelColumns
        aside={
          <>
            <Panel title="Supprimer">
              {place.events > 0 ? (
                <p className="m-0">
                  Un lieu où se tient un événement, même passé, ne se supprime pas&nbsp;: changez d’abord le lieu de ces événements.
                </p>
              ) : (
                <Link href={`${PLACES}/${key}/supprimer`} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
                  Supprimer le lieu
                </Link>
              )}
            </Panel>
          </>
        }
      >
        <Panel>
          <PlaceForm key={`${place.name}${place.postalAddress}`} action={updatePlace.bind(null, place.id)} initial={place} submitLabel="Enregistrer" />
        </Panel>
      </PanelColumns>
    </>
  );
}
