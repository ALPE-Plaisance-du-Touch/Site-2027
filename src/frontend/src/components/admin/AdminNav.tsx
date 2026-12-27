'use client';

import { faBars } from '@fortawesome/free-solid-svg-icons';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import logo from '@/assets/logo-alpe.png';
import { Icon } from '@/components/ui/Icon';
import type { NavGroup } from './screens';

const LOGO_WIDTH = 63;

interface AdminNavProps {
  groups: NavGroup[];
  /** Name of the person, sign-out and link to the site. */
  footer: ReactNode;
}

function Identity() {
  return (
    <Link
      href="/admin"
      className="inline-flex items-center gap-2 border-0 font-heading text-sm font-bold md:gap-3 md:text-md text-on-brand hover:text-on-brand"
    >
      <Image src={logo} alt="" width={LOGO_WIDTH} className="rounded-sm bg-white p-1" loading="eager" />
      Administration
    </Link>
  );
}

function Menu({ groups, footer, pathname }: AdminNavProps & { pathname: string }) {
  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <h2 className="flex items-center gap-2 px-3 pb-1 text-lg text-on-brand">
            <span aria-hidden="true">{group.emoji}</span>
            {group.label}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 pl-6">
            {group.screens.map(({ href, label }) => {
              const isCurrent = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    // "page" for the list itself, "true" for a page below it.
                    aria-current={isCurrent ? (pathname === href ? 'page' : true) : undefined}
                    className={`block rounded-md border-0 px-3 py-3 text-sm leading-normal text-on-brand hover:bg-inverse-active hover:text-on-brand ${
                      isCurrent
                        ? 'bg-inverse-active font-extrabold underline underline-offset-4'
                        : 'font-semibold'
                    }`}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="border-t border-link px-3 pt-4">{footer}</div>
    </div>
  );
}

/**
 * Menu of the administration: a column, or a bar that unfolds on a phone. Unfolding relies on
 * <details>, so it works without JavaScript. Only one of the two is ever displayed.
 */
export function AdminNav(props: AdminNavProps) {
  const pathname = usePathname();
  return (
    <header className="bg-inverse text-on-brand [--focus-ring:var(--shadow-focus-orange)] md:w-sidebar md:shrink-0">
      <nav aria-label="Administration" className="hidden flex-col gap-6 px-4 py-6 md:flex">
        <Identity />
        <Menu {...props} pathname={pathname} />
      </nav>
      <nav aria-label="Administration" className="relative md:hidden">
        <div className="px-4 py-4">
          <Identity />
        </div>
        {/* The key folds the menu again once a page has been chosen. */}
        <details key={pathname}>
          <summary className="absolute top-3 right-4 flex min-h-control-lg cursor-pointer list-none items-center gap-2 rounded-pill border-2 border-white px-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
            <Icon icon={faBars} />
            Menu
          </summary>
          <div className="px-4 pt-2 pb-6">
            <Menu {...props} pathname={pathname} />
          </div>
        </details>
      </nav>
    </header>
  );
}
