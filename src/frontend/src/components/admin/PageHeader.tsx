import Link from 'next/link';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  /** One line under the title, such as the number of results. */
  summary?: ReactNode;
  back?: { href: string; label: string };
  /** The main action of the page. */
  action?: ReactNode;
}

export function PageHeader({ title, summary, back, action }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-2">
      {back ? (
        <Link href={back.href} className="self-start py-2 font-bold">
          ← {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl leading-snug wrap-anywhere md:text-3xl">{title}</h1>
          {summary ? <p className="m-0 mt-1 text-md">{summary}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}
