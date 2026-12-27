import type { ReactNode } from 'react';

/**
 * The panels of a record in two columns once each has room for a form, one below the other
 * otherwise. The page chooses what goes in each, in reading order: a panel never changes column.
 */
export function PanelColumns({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-6 @panels:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <div className="flex min-w-0 flex-col gap-6">{aside}</div>
      </div>
    </div>
  );
}
