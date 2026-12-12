import Link from 'next/link';
import type { MenuLink } from './menu';

/** Where a page sits below the home page, as the menu orders it. The page itself ends it. */
export function Breadcrumb({ trail, current }: { trail: MenuLink[]; current: string }) {
  const links = [{ label: 'Accueil', href: '/' }, ...trail];
  return (
    <nav aria-label="Fil d’Ariane">
      <ol className="m-0 flex list-none flex-wrap items-center gap-x-2 p-0 text-sm">
        {links.map(({ label, href }) => (
          <li key={href} className="flex items-center gap-2">
            <Link href={href} className="inline-block py-2 font-semibold">
              {label}
            </Link>
            <span aria-hidden="true" className="text-muted">
              ›
            </span>
          </li>
        ))}
        <li aria-current="page" className="py-2 font-bold text-strong wrap-anywhere">
          {current}
        </li>
      </ol>
    </nav>
  );
}
