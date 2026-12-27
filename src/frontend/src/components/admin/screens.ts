import { canOpen, type Access } from '@/lib/access';
import type { SignedInAccount } from '@/lib/api-types';

interface Screen {
  href: string;
  label: string;
}

export interface NavGroup {
  label: string;
  /** Decorative: makes the group stand out in the menu. Hidden from screen readers. */
  emoji: string;
  screens: Screen[];
}

/**
 * Every screen of the administration, with what opens it: its group's access, unless it has its
 * own. Pages check it again.
 */
const GROUPS: {
  label: string;
  emoji: string;
  access: Access | readonly Access[];
  screens: (Screen & { access?: readonly Access[] })[];
}[] = [
  {
    label: 'Contenu',
    emoji: '📝',
    access: 'EDITOR',
    screens: [
      {
        href: '/admin/actualites',
        label: 'Actualités',
      },
      {
        href: '/admin/agenda',
        label: 'Agenda',
      },
      {
        href: '/admin/pages',
        label: 'Pages',
      },
      {
        href: '/admin/actions',
        label: 'Actions',
      },
      {
        href: '/admin/etablissements',
        label: 'Établissements',
      },
      {
        href: '/admin/mediatheque',
        label: 'Médiathèque',
      },
      {
        href: '/admin/messages',
        label: 'Messages',
        access: ['EDITOR', 'BUREAU', 'HEAD_OF_LIST'],
      },
    ],
  },
  {
    label: 'Adhésions',
    emoji: '👪',
    access: ['BUREAU', 'TREASURY'],
    screens: [
      {
        href: '/admin/adhesions',
        label: 'Adhésions de l’année',
      },
      {
        href: '/admin/familles',
        label: 'Familles',
      },
      {
        href: '/admin/modifications',
        label: 'Modifications proposées',
      },
      {
        href: '/admin/doublons',
        label: 'Doublons',
      },
      {
        href: '/admin/relances',
        label: 'Relances',
      },
      {
        href: '/admin/helloasso',
        label: 'HelloAsso',
      },
    ],
  },
  {
    label: 'Délégués',
    emoji: '🗳️',
    access: ['BUREAU', 'HEAD_OF_LIST'],
    screens: [
      {
        href: '/admin/elections',
        label: 'Élections',
      },
    ],
  },
  {
    label: 'Association',
    emoji: '🤝',
    access: 'BUREAU',
    screens: [
      {
        href: '/admin/mandats',
        label: 'Équipe et mandats',
      },
      {
        href: '/admin/annees',
        label: 'Années scolaires',
      },
      {
        href: '/admin/presences',
        label: 'Présences',
      },
      {
        href: '/admin/archives',
        label: 'Archive annuelle',
      },
    ],
  },
  {
    label: 'Technique',
    emoji: '🛠️',
    access: 'ADMIN',
    screens: [
      {
        href: '/admin/comptes',
        label: 'Comptes',
      },
      {
        href: '/admin/jetons',
        label: 'Jetons d’API',
      },
      {
        href: '/admin/journal',
        label: 'Journal d’audit',
      },
      {
        href: '/admin/redirections',
        label: 'Redirections',
      },
      {
        href: '/admin/reglages',
        label: 'Réglages',
      },
    ],
  },
];

/** The groups this account may open; none for someone who has no place in the administration. */
export function screensFor(account: SignedInAccount): NavGroup[] {
  return GROUPS.map(({ label, emoji, access, screens }) => ({
    label,
    emoji,
    screens: screens
      .filter((screen) => canOpen(account, screen.access ?? access))
      .map(({ href, label: name }) => ({ href, label: name })),
  })).filter(({ screens }) => screens.length > 0);
}
