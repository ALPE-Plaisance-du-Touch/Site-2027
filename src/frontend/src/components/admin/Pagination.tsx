import Link from 'next/link';
import { buttonClasses } from '@/components/ui/Button';
import type { Page } from '@/lib/api-types';
import { withQuery } from '@/lib/query';

interface PaginationProps {
  list: Page<unknown>;
  path: string;
  /** Filters to keep from one page to the next. */
  filters: Record<string, string>;
  /** What the list counts, capitalised. */
  unit?: string;
}

const LINK = buttonClasses({ variant: 'outline', size: 'lg' });

/** Plain links. Absent when everything fits on one page. */
export function Pagination({ list, path, filters, unit = 'Lignes' }: PaginationProps) {
  const { total, page, pageSize, items } = list;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  if (lastPage === 1 && page === 1) return null;

  const first = (page - 1) * pageSize + 1;
  const linkTo = (target: number) => withQuery(path, { ...filters, page: target });
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <p className="m-0 text-sm">
        {items.length > 0
          ? `${unit} ${first} à ${first + items.length - 1} sur ${total}`
          : `Page ${page}\u00a0: la liste s’arrête à la page ${lastPage}`}
      </p>
      <div className="flex flex-wrap gap-2">
        {page > 1 ? (
          <Link href={linkTo(Math.min(page - 1, lastPage))} className={LINK}>
            Précédentes
          </Link>
        ) : null}
        {page < lastPage ? (
          <Link href={linkTo(page + 1)} className={LINK}>
            Suivantes
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
