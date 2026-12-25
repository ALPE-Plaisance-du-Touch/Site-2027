'use client';

import { faBars } from '@fortawesome/free-solid-svg-icons';
import { usePathname } from 'next/navigation';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { CONTACT_LINK, MEMBERSHIP_LINK, MY_FAMILY_LINK, type MenuEntry, type MenuLink } from './menu';
import { NavLink } from './NavLink';

const ENTRY = 'block border-0 py-4 font-heading text-xl font-bold text-heading';
const CHILD = 'block border-0 py-3 text-md';
const FOOT = 'block border-0 py-3 font-bold';
const CURRENT = 'text-accent underline underline-offset-4';

/**
 * The menu on a phone. It unfolds with <details>, so it works without JavaScript; the key folds it
 * again once a page has been chosen.
 */
export function PhoneMenu({ menu, social, isSignedIn }: { menu: MenuEntry[]; social: MenuLink[]; isSignedIn: boolean }) {
  const pathname = usePathname();
  return (
    <details key={pathname} className="group lg:hidden">
      <summary
        className={`${buttonClasses({ variant: 'outline', size: 'lg' })} list-none [&::-webkit-details-marker]:hidden`}
      >
        <Icon icon={faBars} />
        Menu
      </summary>
      <nav
        aria-label="Navigation principale"
        className="absolute inset-x-0 top-full z-10 border-b border-line-subtle bg-page px-gutter pb-8 shadow-lg"
      >
        <ul className="m-0 flex list-none flex-col p-0">
          {menu.map(({ label, href, children }) => (
            <li key={href} className="border-b border-line-subtle">
              <NavLink href={href} className={ENTRY} currentClassName={CURRENT}>
                {label}
              </NavLink>
              {children ? (
                <ul className="m-0 flex list-none flex-col pb-2 pl-4">
                  {children.map((child) => (
                    <li key={child.href}>
                      <NavLink href={child.href} className={CHILD} currentClassName={CURRENT}>
                        {child.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
        <NavLink
          href={MEMBERSHIP_LINK.href}
          className={`mt-6 ${buttonClasses({ variant: 'secondary', size: 'lg', fullWidth: true })}`}
          currentClassName=""
        >
          {MEMBERSHIP_LINK.label}
        </NavLink>
        <ul className="m-0 mt-4 flex list-none flex-wrap gap-x-6 p-0">
          {[...(isSignedIn ? [MY_FAMILY_LINK] : []), CONTACT_LINK, ...social].map(({ label, href }) => (
            <li key={href}>
              {href.startsWith('/') ? (
                <NavLink href={href} className={FOOT} currentClassName={CURRENT}>
                  {label}
                </NavLink>
              ) : (
                <a href={href} className={FOOT}>
                  {label}
                </a>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
