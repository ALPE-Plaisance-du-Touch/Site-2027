import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, buttonClasses } from '@/components/ui/Button';

interface FilterBarProps {
  path: string;
  isFiltered: boolean;
  children: ReactNode;
}

/**
 * A plain form that puts the filters in the address: a view can be shared or bookmarked. The buttons
 * line up with the controls: a hint under one of them would otherwise push the buttons down.
 */
export function FilterBar({ path, isFiltered, children }: FilterBarProps) {
  return (
    <form action={path} role="search" className="group grid gap-3 sm:flex sm:flex-wrap sm:items-end sm:has-[p]:items-start">
      {children}
      <div className="grid gap-2">
        {/* As high as a label, when the fields are aligned by their top. */}
        <span aria-hidden="true" className="hidden text-sm font-bold sm:group-has-[p]:block">
          &nbsp;
        </span>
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
      </div>
    </form>
  );
}
