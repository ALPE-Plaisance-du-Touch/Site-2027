import { canOpen, type Access } from '@/lib/access';
import type { SignedInAccount } from '@/lib/api-types';

interface Screen {
  href: string;
  label: string;
  description: string;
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
const GROUPS: { label: string; emoji: string; access: Access; screens: (Screen & { access?: readonly Access[] })[] }[] = [
  {
    label: 'Contenu',
    emoji: '📝',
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
        description: 'Écrire et publier les pages de fond\u00a0: présentation, informations pratiques.',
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
      {
        href: '/admin/messages',
        label: 'Messages',
        description: 'Lire les messages du formulaire de contact et noter ceux qui sont traités.',
        access: ['EDITOR', 'BUREAU', 'HEAD_OF_LIST'],
      },
    ],
  },
  {
    label: 'Gestion',
    emoji: '🗂️',
    access: 'BUREAU',
    screens: [
      {
        href: '/admin/adhesions',
        label: 'Adhésions de l’année',
        description: 'Suivre les adhésions, recevoir les chèques et traiter les doubles.',
        access: ['BUREAU', 'TREASURY'],
      },
      {
        href: '/admin/familles',
        label: 'Familles',
        description: 'Retrouver une famille, ses parents, ses enfants et ses adhésions.',
        access: ['BUREAU', 'TREASURY'],
      },
      {
        href: '/admin/modifications',
        label: 'Modifications proposées',
        description: 'Accepter ou refuser ce qu’une adhésion change sur la fiche d’un parent.',
        access: ['BUREAU', 'TREASURY'],
      },
      {
        href: '/admin/elections',
        label: 'Élections',
        description: 'Les listes ALPE de chaque établissement\u00a0: résultats, candidats, ce que montre le site.',
        access: ['BUREAU', 'HEAD_OF_LIST'],
      },
      {
        href: '/admin/presences',
        label: 'Présences',
        description: 'Noter qui est venu aux réunions internes de l’association.',
      },
      {
        href: '/admin/archives',
        label: 'Archive annuelle',
        description: 'Les chiffres de chaque année, sans personne\u00a0: consulter, générer, saisir une année passée.',
      },
      {
        href: '/admin/doublons',
        label: 'Doublons',
        description: 'Fusionner les fiches qui désignent la même personne, ou les écarter.',
        access: ['BUREAU', 'TREASURY'],
      },
      {
        href: '/admin/helloasso',
        label: 'HelloAsso',
        description: 'Les notifications reçues de HelloAsso et leur résultat\u00a0; rejouer une erreur.',
        access: ['BUREAU', 'TREASURY'],
      },
      {
        href: '/admin/relances',
        label: 'Relances',
        description: 'Les familles de l’an dernier qui n’ont pas encore réadhéré.',
        access: ['BUREAU', 'TREASURY'],
      },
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
    emoji: '🛠️',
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
      {
        href: '/admin/redirections',
        label: 'Redirections',
        description: 'Mener les anciennes adresses du site vers leurs nouvelles pages.',
      },
      {
        href: '/admin/reglages',
        label: 'Réglages',
        description: 'Choisir où vont les messages, les chiffres de l’accueil et les réseaux sociaux.',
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
      .map(({ href, label: name, description }) => ({ href, label: name, description })),
  })).filter(({ screens }) => screens.length > 0);
}
