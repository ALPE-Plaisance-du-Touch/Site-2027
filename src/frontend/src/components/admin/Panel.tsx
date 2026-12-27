import type { ReactNode } from 'react';

/**
 * A white block of a form or record page, with its own heading when there are several. As wide as
 * its place: see PanelColumns and Fields for what fills a wide screen.
 */
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="@container flex min-w-0 flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-8">
      {title ? <h2 className="text-xl">{title}</h2> : null}
      {children}
    </section>
  );
}
