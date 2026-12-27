'use client';

import { faBars, faChevronDown } from '@fortawesome/free-solid-svg-icons';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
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

const isWithin = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

interface SectionProps {
  group: NavGroup;
  pathname: string;
  /** Sections of one name fold each other: the browser keeps a single one open. */
  accordion: string;
  /** Open on arrival, and again after each change of page. */
  isOpen: boolean;
}

function Section({ group, pathname, accordion, isOpen }: SectionProps) {
  const section = useRef<HTMLDetailsElement>(null);
  // React only writes `open` when it changes, and knows nothing of what the person folded since.
  useEffect(() => {
    if (section.current) section.current.open = isOpen;
  }, [pathname, isOpen]);

  return (
    <details ref={section} name={accordion} open={isOpen} className="group/section">
      <summary className="flex min-h-control-lg cursor-pointer list-none items-center gap-2 rounded-md px-3 hover:bg-inverse-active [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-lg">
          {group.emoji}
        </span>
        <h2 className="flex-1 text-lg text-on-brand">{group.label}</h2>
        <Icon icon={faChevronDown} className="h-3 group-open/section:rotate-180" />
      </summary>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-1 pb-3 pl-6">
        {group.screens.map(({ href, label }) => {
          const isCurrent = isWithin(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                // "page" for the list itself, "true" for a page below it.
                aria-current={isCurrent ? (pathname === href ? 'page' : true) : undefined}
                className={`block rounded-md border-0 px-3 py-3 text-sm leading-normal text-on-brand hover:bg-inverse-active hover:text-on-brand ${
                  isCurrent ? 'bg-inverse-active font-extrabold underline underline-offset-4' : 'font-semibold'
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Menu({ groups, footer, pathname, accordion }: AdminNavProps & { pathname: string; accordion: string }) {
  return (
    <div className="flex flex-col gap-2">
      {groups.map((group) => (
        <Section
          key={group.label}
          group={group}
          pathname={pathname}
          accordion={accordion}
          // Folding a section that stands alone would only hide it.
          isOpen={groups.length === 1 || group.screens.some(({ href }) => isWithin(pathname, href))}
        />
      ))}
      <div className="mt-4 border-t border-link px-3 pt-4">{footer}</div>
    </div>
  );
}

/**
 * Menu of the administration: a column, or a bar that unfolds on a phone. Only the section of the
 * current page is open. Unfolding relies on <details>, so it works without JavaScript. Only one of
 * the two is ever displayed.
 */
export function AdminNav(props: AdminNavProps) {
  const pathname = usePathname();
  return (
    // Not selectable: a click on or beside a name would leave a text cursor in it, as in a field.
    <header className="bg-inverse text-on-brand select-none [--focus-ring:var(--shadow-focus-orange)] md:w-sidebar md:shrink-0">
      <nav aria-label="Administration" className="hidden flex-col gap-6 px-4 py-6 md:flex">
        <Identity />
        <Menu {...props} pathname={pathname} accordion="menu-column" />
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
            <Menu {...props} pathname={pathname} accordion="menu-phone" />
          </div>
        </details>
      </nav>
    </header>
  );
}
