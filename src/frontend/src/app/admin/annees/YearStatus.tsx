import { Badge, type BadgeTone } from '@/components/ui/Badge';
import type { SchoolYearStatus } from '@/lib/api-types';
import { YEAR_STATUSES, labelOf } from '@/lib/labels';

const TONES: Record<SchoolYearStatus, BadgeTone> = {
  upcoming: 'info',
  current: 'success',
  previous: 'neutral',
  archived: 'neutral',
};

/** Calculated from today by the API: no field changes it. */
export function YearStatus({ status }: { status: SchoolYearStatus }) {
  return <Badge tone={TONES[status]}>{labelOf(YEAR_STATUSES, status)}</Badge>;
}
