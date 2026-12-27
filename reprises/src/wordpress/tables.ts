/** What no program can guess: where each content of the WordPress goes. Reviewed with the code. */

export interface ActionRow {
  path: string;
  slug: string;
  name: string;
  /** For its card; written only when the site does not have the action yet. */
  summary: string;
  categories: string[];
  eventCategories: string[];
}

export const ACTIONS: readonly ActionRow[] = [
  {
    path: '/nos-actions/representation-des-parents/',
    slug: 'representation-des-parents',
    name: 'Représentation des parents',
    summary: 'Des parents élus portent la voix des familles aux conseils d’école et d’administration.',
    categories: [],
    eventCategories: ['elections'],
  },
  {
    path: '/nos-actions/actions-eco-citoyennes/',
    slug: 'actions-eco-citoyennes',
    name: 'Actions éco-citoyennes',
    summary: 'Collectes, ateliers et petits gestes pour des écoles plus sobres.',
    categories: ['actions-eco-citoyennes'],
    eventCategories: [],
  },
  {
    path: '/nos-actions/bourse-aux-vetements/',
    slug: 'bourse-aux-vetements',
    name: 'Bourse aux vêtements',
    summary: 'Deux fois par an, des vêtements d’enfants à petits prix, vendus par des familles.',
    categories: ['bourse-aux-vetements'],
    eventCategories: ['bourse'],
  },
  {
    path: '/nos-actions/forum-des-metiers-et-des-formations/',
    slug: 'forum-des-metiers',
    name: 'Forum des métiers et des formations',
    summary: 'Des professionnels présentent leur métier aux collégiens.',
    categories: ['forum-des-metiers'],
    eventCategories: ['nocturne-des-metiers'],
  },
  {
    path: '/nos-actions/commission-cantine/',
    slug: 'commission-cantine',
    name: 'Commission cantine',
    summary: 'Des parents suivent les menus et la qualité des repas avec la commune.',
    categories: ['commission-cantine'],
    eventCategories: [],
  },
];

export interface SchoolRow {
  slug: string;
  shortName: string;
  fullName: string;
  type: 'NURSERY' | 'ELEMENTARY' | 'PRIMARY' | 'MIDDLE' | 'HIGH';
  town: string;
  /** Slugs on the WordPress; the details of the first one win. */
  former: string[];
  categories: string[];
}

const PLAISANCE = 'Plaisance du Touch';

export const SCHOOLS: readonly SchoolRow[] = [
  {
    slug: 'le-ble-en-herbe',
    shortName: 'Le Blé en Herbe',
    fullName: 'École maternelle Le Blé en Herbe',
    type: 'NURSERY',
    town: PLAISANCE,
    former: ['le-ble-en-herbe'],
    categories: ['ble-en-herbe'],
  },
  {
    slug: 'pauline-kergomard',
    shortName: 'Pauline Kergomard',
    fullName: 'École maternelle Pauline Kergomard',
    type: 'NURSERY',
    town: PLAISANCE,
    former: ['pauline-kergomard'],
    categories: ['kergomard'],
  },
  {
    slug: 'trois-pommes',
    shortName: 'Trois Pommes',
    fullName: 'École maternelle Trois Pommes',
    type: 'NURSERY',
    town: PLAISANCE,
    former: ['trois-pommes'],
    categories: ['3-pommes'],
  },
  {
    slug: 'alphonse-daudet',
    shortName: 'Alphonse Daudet',
    fullName: 'École élémentaire Alphonse Daudet',
    type: 'ELEMENTARY',
    town: PLAISANCE,
    former: ['alphonse-daudet'],
    categories: ['alphonse-daudet'],
  },
  {
    slug: 'jacques-prevert',
    shortName: 'Jacques Prévert',
    fullName: 'École élémentaire Jacques Prévert',
    type: 'ELEMENTARY',
    town: PLAISANCE,
    former: ['elementaire-jacques-prevert'],
    categories: ['jacques-prevert'],
  },
  {
    slug: 'la-riviere',
    shortName: 'La Rivière',
    fullName: 'École primaire La Rivière',
    type: 'PRIMARY',
    town: PLAISANCE,
    former: ['la-riviere-elem', 'la-riviere-mater'],
    categories: ['la-riviere-e', 'la-riviere-m'],
  },
  {
    slug: 'marcel-pagnol',
    shortName: 'Marcel Pagnol',
    fullName: 'École primaire Marcel Pagnol',
    type: 'PRIMARY',
    town: PLAISANCE,
    former: ['marcel-pagnol-elem', 'marcel-pagnol-mater'],
    categories: ['marcel-pagnol-p', 'marcel-pagnol-m'],
  },
  {
    slug: 'galilee',
    shortName: 'Galilée',
    fullName: 'Collège Galilée',
    type: 'MIDDLE',
    town: 'La Salvetat-Saint-Gilles',
    former: ['galilee'],
    categories: ['galilee'],
  },
  {
    slug: 'jules-verne',
    shortName: 'Jules Verne',
    fullName: 'Collège Jules Verne',
    type: 'MIDDLE',
    town: PLAISANCE,
    former: ['college-jules-verne'],
    categories: ['jules-verne'],
  },
  {
    slug: 'dissard-francoise',
    shortName: 'Dissard-Françoise',
    fullName: 'Lycée Polyvalent Marie-Louise Dissard-Françoise',
    type: 'HIGH',
    town: 'Tournefeuille',
    former: ['lycee-francoise'],
    categories: ['francoise'],
  },
];

export interface PageRow {
  /** Former addresses; the content comes from the first one when `page` is set. */
  paths: string[];
  target: string;
  needs?: string;
  meanwhile?: string;
  /** A background page of the new site, made from the former one. */
  page?: { slug: string; title: string; parentSlug?: string; publish: boolean };
}

/** The pages of the WordPress, but for the five actions above and the home page. */
export const PAGES: readonly PageRow[] = [
  {
    paths: ['/lassociation/'],
    target: '/association',
    needs: 'page:/association',
    meanwhile: '/',
    page: { slug: 'association', title: 'L’association', publish: true },
  },
  {
    paths: ['/lassociation/informations-pratiques/'],
    target: '/association/informations-pratiques',
    needs: 'page:/association/informations-pratiques',
    meanwhile: '/contact',
    page: { slug: 'informations-pratiques', title: 'Informations pratiques', parentSlug: 'association', publish: true },
  },
  // In no menu of the WordPress: Julien decides whether it is published.
  {
    paths: ['/infos-tetes-de-listes/'],
    target: '/infos-tetes-de-liste',
    needs: 'page:/infos-tetes-de-liste',
    meanwhile: '/etablissements',
    page: { slug: 'infos-tetes-de-liste', title: 'Infos têtes de liste', publish: false },
  },
  { paths: ['/lassociation/lequipe-alpe/'], target: '/association/equipe' },
  { paths: ['/lassociation/contact/'], target: '/contact' },
  { paths: ['/nos-actions/'], target: '/actions' },
  { paths: ['/les-etablissements/'], target: '/etablissements' },
  { paths: ['/actualites/'], target: '/actualites' },
  {
    paths: ['/adhesion/', '/adhesion/ajouter-un-enfant/', '/adhesion/ajouter-un-parent/', '/adhesion/formulaire-dadhesion/'],
    target: '/adhesion',
  },
  {
    // « /mon-compte/ » itself is a page of the new site.
    paths: [
      '/mon-compte/modifier-mon-foyer/',
      '/mon-compte/ajouter-un-parent-a-un-foyer/',
      '/mon-compte/ajouter-un-enfant-a-un-foyer/',
      '/se-connecter/',
      '/se-connecter/inscription/',
      '/se-connecter/mot-de-passe-perdu/',
    ],
    target: '/connexion',
  },
];
