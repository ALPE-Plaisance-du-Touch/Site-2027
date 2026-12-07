import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, buttonClasses } from '@/components/ui/Button';

interface FilterBarProps {
  path: string;
  isFiltered: boolean;
  children: ReactNode;
}

/** A plain form that puts the filters in the address: a view can be shared or bookmarked. */
export function FilterBar({ path, isFiltered, children }: FilterBarProps) {
  return (
    <form action={path} role="search" className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="lg">
          Filtrer
        </Button>
        {isFiltered ? (
          <Link href={path} className={buttonClasses({ variant: 'ghost', size: 'lg' })}>
            Tout afficher
          </Link>
        ) : null}
      </div>
    </form>
  );
}
