import { Badge } from '@/components/ui/Badge';

/** An inactive school is no longer offered, and keeps its history. */
export function SchoolState({ active }: { active: boolean }) {
  return <Badge tone={active ? 'success' : 'neutral'}>{active ? 'Actif' : 'Inactif'}</Badge>;
}
