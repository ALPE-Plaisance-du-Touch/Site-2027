/** The menu of the public site, as `docs/arborescence-ecrans.md` sets it: fixed in the code. */

export interface MenuLink {
  label: string;
  href: string;
}

export interface MenuEntry extends MenuLink {
  /** Shown under their entry in the phone menu only. */
  children?: MenuLink[];
}

export const MAIN_MENU: MenuEntry[] = [
  {
    label: 'L’association',
    href: '/association',
    children: [
      { label: 'L’équipe', href: '/association/equipe' },
      { label: 'Informations pratiques', href: '/association/informations-pratiques' },
    ],
  },
  { label: 'Les établissements', href: '/etablissements' },
  { label: 'Nos actions', href: '/actions' },
  { label: 'Actualités', href: '/actualites' },
  { label: 'Agenda', href: '/agenda' },
];

export const MEMBERSHIP_LINK: MenuLink = { label: 'Adhérer', href: '/adhesion' };

export const CONTACT_LINK: MenuLink = { label: 'Contact', href: '/contact' };

export const LEGAL_LINKS: MenuLink[] = [
  { label: 'Mentions légales', href: '/mentions-legales' },
  { label: 'Politique de confidentialité', href: '/politique-de-confidentialite' },
  { label: 'Accessibilité', href: '/accessibilite' },
];

/** "page" on the entry itself, "true" on a page below it. */
export function currentOf(pathname: string, href: string): 'page' | 'true' | undefined {
  if (pathname === href) return 'page';
  return pathname.startsWith(`${href}/`) ? 'true' : undefined;
}

/** Shown once signed in: a parent's own family. */
export const MY_FAMILY_LINK: MenuLink = { label: 'Ma famille', href: '/ma-famille' };
