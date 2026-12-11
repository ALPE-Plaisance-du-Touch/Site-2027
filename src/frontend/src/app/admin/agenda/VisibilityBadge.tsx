import { Badge } from '@/components/ui/Badge';
import type { EventVisibility } from '@/lib/api-types';

/** Public in the agenda of the site, or internal to the administration. */
export function VisibilityBadge({ visibility }: { visibility: EventVisibility }) {
  return visibility === 'PUBLIC' ? <Badge tone="info">Public</Badge> : <Badge tone="warning">Interne</Badge>;
}
