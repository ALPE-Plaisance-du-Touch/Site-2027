import Link from 'next/link';
import { SCHOOL_TYPES, labelOf } from '@/lib/labels';
import type { SchoolType } from '@/lib/public-types';

const TONES: Record<SchoolType, string> = {
  NURSERY: 'bg-secondary-soft text-accent',
  ELEMENTARY: 'bg-brand-soft text-link',
  PRIMARY: 'bg-brand-soft text-link',
  MIDDLE: 'bg-neutral-soft text-strong',
  HIGH: 'bg-neutral-soft text-strong',
};

export function SchoolLevel({ type }: { type: SchoolType }) {
  return (
    <span className={`inline-block rounded-pill px-3 py-1 text-2xs font-extrabold tracking-wide uppercase ${TONES[type]}`}>
      {labelOf(SCHOOL_TYPES, type)}
    </span>
  );
}

interface SchoolChipProps {
  name: string;
  type: SchoolType;
  town: string;
  href: string;
}

/** One of the schools the association covers: its level, its name and its town. */
export function SchoolChip({ name, type, town, href }: SchoolChipProps) {
  return (
    <Link
      href={href}
      className="flex min-h-control-lg flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line-subtle bg-card px-4 py-3 shadow-xs transition hover:shadow-md"
    >
      <SchoolLevel type={type} />
      <span className="font-heading font-bold text-heading">{name}</span>
      <span className="text-sm text-muted">{town}</span>
    </Link>
  );
}
