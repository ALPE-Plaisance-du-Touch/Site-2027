import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { OrderButtons } from '@/components/admin/OrderButtons';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import type { ContentPage } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { movePage } from './actions';
import { SCREEN, readTree } from './read';

export const metadata: Metadata = { title: 'Pages' };

// The indent of each level of the tree.
const INDENTS = ['', 'pl-6', 'pl-12', 'pl-16'];

/** Whether a page has a sister before or after it, in the order of the tree. */
function sisters(tree: ContentPage[], page: ContentPage) {
  const same = tree.filter(({ parentId }) => parentId === page.parentId);
  const index = same.findIndex(({ id }) => id === page.id);
  return { isFirst: index === 0, isLast: index === same.length - 1 };
}

export default async function PagesPage() {
  const tree = await readTree();

  const columns: Column<ContentPage>[] = [
    {
      header: 'Titre',
      cell: ({ id, title, depth = 0 }) => (
        <span className={`block ${INDENTS[Math.min(depth, INDENTS.length - 1)]}`}>
          {depth > 0 ? <span aria-hidden="true">└ </span> : null}
          <Link href={`${SCREEN}/${encodeURIComponent(id)}`} className="font-bold">
            {title}
          </Link>
          {depth > 0 ? <span className="sr-only"> (sous-page)</span> : null}
        </span>
      ),
    },
    { header: 'Adresse', cell: ({ path }) => <span className="wrap-anywhere">{path}</span> },
    { header: 'État', cell: ({ status }) => <PublicationBadge status={status} /> },
    { header: 'Modifiée le', isCompact: true, cell: ({ updatedAt }) => formatDay(updatedAt) },
    {
      header: 'Ordre',
      cell: (page) => {
        const { isFirst, isLast } = sisters(tree, page);
        return (
          <OrderButtons
            name={page.title}
            up={isFirst ? undefined : movePage.bind(null, page.id, 'up')}
            down={isLast ? undefined : movePage.bind(null, page.id, 'down')}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Pages"
        summary={`${tree.length} ${tree.length > 1 ? 'pages' : 'page'}, dans l’ordre du menu du site.`}
        action={
          <Link href={`${SCREEN}/nouvelle`} className={buttonClasses({ size: 'lg' })}>
            Nouvelle page
          </Link>
        }
      />
      <DataTable
        caption="Pages"
        columns={columns}
        rows={tree}
        rowKey={({ id }) => id}
        empty="Aucune page pour l’instant."
      />
    </>
  );
}
