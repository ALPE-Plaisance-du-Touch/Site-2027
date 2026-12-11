import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { OrderButtons } from '@/components/admin/OrderButtons';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import type { ContentAction } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { readAsAccount, requireRole } from '@/lib/session';
import { moveAction } from './actions';
import { SCREEN } from './read';

export const metadata: Metadata = { title: 'Actions' };

export default async function ActionsPage() {
  await requireRole('EDITOR');
  const { items } = await readAsAccount<{ items: ContentAction[] }>('/api/actions');

  const columns: Column<ContentAction>[] = [
    {
      header: 'Nom',
      cell: ({ id, name }) => (
        <Link href={`${SCREEN}/${encodeURIComponent(id)}`} className="font-bold">
          {name}
        </Link>
      ),
    },
    { header: 'Résumé', cell: ({ summary }) => summary },
    { header: 'État', cell: ({ status }) => <PublicationBadge status={status} /> },
    { header: 'Modifiée le', isCompact: true, cell: ({ updatedAt }) => formatDay(updatedAt) },
    {
      header: 'Ordre',
      cell: (action) => {
        const index = items.indexOf(action);
        return (
          <OrderButtons
            name={action.name}
            up={index === 0 ? undefined : moveAction.bind(null, action.id, 'up')}
            down={index === items.length - 1 ? undefined : moveAction.bind(null, action.id, 'down')}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Actions"
        summary={`${items.length} ${items.length > 1 ? 'actions' : 'action'}, dans l’ordre du site. Chacune sert aussi de catégorie aux actualités et aux événements.`}
        action={
          <Link href={`${SCREEN}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle action
          </Link>
        }
      />
      <DataTable caption="Actions" columns={columns} rows={items} rowKey={({ id }) => id} empty="Aucune action pour l’instant." />
    </>
  );
}
