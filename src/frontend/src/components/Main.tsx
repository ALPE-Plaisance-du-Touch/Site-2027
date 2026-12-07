import type { ReactNode } from 'react';
import { MAIN_CONTENT_ID } from '@/lib/site';

/** Main area of a page, where the skip link of the root layout leads. One per page. */
export function Main({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={`focus:outline-none ${className}`}>
      {children}
    </main>
  );
}
