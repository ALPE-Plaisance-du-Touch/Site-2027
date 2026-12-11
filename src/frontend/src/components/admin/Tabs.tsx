import Link from 'next/link';

interface TabsProps {
  /** What the tabs choose among, for screen readers. */
  label: string;
  current: string;
  tabs: { value: string; label: string; href: string }[];
}

/** Links that look like tabs: each view has its own address, and works without JavaScript. */
export function Tabs({ label, current, tabs }: TabsProps) {
  return (
    <nav aria-label={label}>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {tabs.map(({ value, label: text, href }) => (
          <li key={value}>
            <Link
              href={href}
              aria-current={value === current ? 'page' : undefined}
              className={`inline-flex min-h-control-md items-center rounded-pill border-2 px-4 text-sm font-bold ${
                value === current ? 'border-primary bg-primary text-on-brand' : 'border-line-control text-link'
              }`}
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
