import type { Role } from '@/lib/api-types';

export interface NavGroup {
  label: string;
  screens: { href: string; label: string; description: string }[];
}

/** Every screen of the administration, with the role that opens it. Pages check it again. */
const GROUPS: (NavGroup & { role: Role })[] = [
  {
    label: 'Technique',
    role: 'ADMIN',
    screens: [
      {
        href: '/admin/comptes',
        label: 'Comptes',
        description: 'Donner, modifier ou retirer un accès à l’administration.',
      },
      {
        href: '/admin/jetons',
        label: 'Jetons d’API',
        description: 'Autoriser un programme ou un agent IA à utiliser le site.',
      },
      {
        href: '/admin/journal',
        label: 'Journal d’audit',
        description: 'Voir qui a fait quoi, et quand.',
      },
    ],
  },
];

export function screensFor(canOpen: (role: Role) => boolean): NavGroup[] {
  return GROUPS.filter(({ role }) => canOpen(role));
}
