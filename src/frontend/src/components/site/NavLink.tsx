'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { currentOf } from './menu';

/** A link of the site's menu, marked as current on its page and the pages below it. */
export function NavLink({
  href,
  className,
  currentClassName,
  children,
}: {
  href: string;
  className: string;
  /** Added while the visitor is on this entry. */
  currentClassName: string;
  children: string;
}) {
  const current = currentOf(usePathname(), href);
  return (
    <Link href={href} aria-current={current} className={`${className} ${current ? currentClassName : ''}`}>
      {children}
    </Link>
  );
}
