import type { KeyFigure } from '@/lib/api-types';
import { StatTile } from './StatTile';

/** Up to four key figures on a deep blue band. Nothing without figures. */
export function KeyFigures({ figures, label }: { figures: KeyFigure[]; label: string }) {
  if (figures.length === 0) return null;
  return (
    <section aria-label={label} className="mx-auto w-full max-w-page px-gutter pt-12">
      <div className="grid gap-8 rounded-2xl bg-inverse p-8 sm:grid-cols-2 sm:p-10 lg:grid-cols-4">
        {figures.slice(0, 4).map(({ value, label: text, subLabel }) => (
          <StatTile key={`${value} ${text}`} tone="inverse" value={value} label={text} subLabel={subLabel} />
        ))}
      </div>
    </section>
  );
}
