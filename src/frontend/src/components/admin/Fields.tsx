import type { ReactNode } from 'react';

/**
 * The fields of a form side by side, as many as their panel has room for: a field never stretches
 * over a wide screen, and the right half of the page is not left empty. Two fields take a half each.
 * Give `WIDE` to what must
 * keep a row of its own.
 */
export function Fields({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 @fields-2:grid-cols-2 @fields-3:has-[>:nth-child(3)]:grid-cols-3">{children}</div>;
}

export const WIDE = 'col-span-full min-w-0';
