import type { ReactNode } from 'react';
import { Breadcrumb } from './Breadcrumb';
import type { MenuLink } from './menu';
import { Swoosh } from './Swoosh';

interface PageHeroProps {
  title: string;
  /** The pages above this one, without the home page. */
  trail: MenuLink[];
  lead?: string | null;
  /** Below the lead: dates, tags, a button. */
  children?: ReactNode;
}

/** Breadcrumb, title with the page's swoosh, and lead. Every page but the home page opens with it. */
export function PageHero({ title, trail, lead, children }: PageHeroProps) {
  return (
    <div className="border-b border-line-subtle bg-page-muted py-10">
      <div className="mx-auto flex max-w-page flex-col items-start gap-3 px-gutter">
        <Breadcrumb trail={trail} current={title} />
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl wrap-anywhere sm:text-4xl">{title}</h1>
          <Swoosh />
        </div>
        {lead ? <p className="m-0 max-w-narrow text-lg leading-normal">{lead}</p> : null}
        {children}
      </div>
    </div>
  );
}
