import Link from 'next/link';

const BASE = 'inline-flex items-center rounded-pill border px-4 py-1 text-xs font-semibold';
const IDLE = 'border-line bg-white text-link hover:bg-brand-soft';
const ACTIVE = 'border-primary bg-primary text-on-brand hover:text-on-brand';

/** A category, in sentence case: a filter when it has an address, a label otherwise. */
export function Tag({ children, href, active = false }: { children: string; href?: string; active?: boolean }) {
  if (!href) return <span className={`${BASE} ${IDLE}`}>{children}</span>;
  return (
    <Link href={href} aria-current={active ? 'true' : undefined} className={`${BASE} min-h-control-sm ${active ? ACTIVE : IDLE}`}>
      {children}
    </Link>
  );
}
