import { canOpen, type Access } from '@/lib/access';
import type { SignedInAccount } from '@/lib/api-types';

export interface NavGroup {
  label: string;
  screens: { href: string; label: string; description: string }[];
}

/** Every screen of the administration, with what opens it. Pages check it again. */
const GROUPS: (NavGroup & { access: Access })[] = [
  {
    label: 'Contenu',
    access: 'EDITOR',
    screens: [
      {
        href: '/admin/actualites',
        label: 'Actualités',
        description: 'Écrire, programmer et publier les actualités de l’association.',
      },
      {
        href: '/admin/agenda',
        label: 'Agenda',
        description: 'Annoncer les événements publics et noter les réunions internes.',
      },
      {
        href: '/admin/pages',
        label: 'Pages',
        description: 'Écrire et publier les pages de fond : présentation, informations pratiques.',
      },
      {
        href: '/admin/actions',
        label: 'Actions',
        description: 'Présenter chaque action de l’association, ses chiffres clés et ses contacts.',
      },
      {
        href: '/admin/etablissements',
        label: 'Établissements',
        description: 'Tenir à jour les écoles, collèges et lycées et leurs coordonnées.',
      },
      {
        href: '/admin/mediatheque',
        label: 'Médiathèque',
        description: 'Ajouter les images et les documents, et décrire chaque image.',
      },
    ],
  },
  {
    label: 'Gestion',
    access: 'BUREAU',
    screens: [
      {
        href: '/admin/annees',
        label: 'Années scolaires',
        description: 'Fixer la cotisation et la campagne HelloAsso de chaque année.',
      },
      {
        href: '/admin/mandats',
        label: 'Équipe et mandats',
        description: 'Saisir le bureau et le conseil d’administration de chaque année.',
      },
    ],
  },
  {
    label: 'Technique',
    access: 'ADMIN',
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

/** The groups this account may open; none for someone who has no place in the administration. */
export function screensFor(account: SignedInAccount): NavGroup[] {
  return GROUPS.filter(({ access }) => canOpen(account, access));
}
