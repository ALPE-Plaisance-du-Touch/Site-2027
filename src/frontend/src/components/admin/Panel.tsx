import type { ReactNode } from 'react';

/** A white block of a form or record page, with its own heading when there are several. */
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex max-w-narrow flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-8">
      {title ? <h2 className="text-xl">{title}</h2> : null}
      {children}
    </section>
  );
}
