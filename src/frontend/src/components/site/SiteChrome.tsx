import type { ReactNode } from 'react';
import { Main } from '@/components/Main';
import { readPublic } from '@/lib/public-api';
import type { PublicSettings } from '@/lib/public-types';
import { hasSessionCookie } from '@/lib/session';
import { accountLink } from './account-link';
import { MAIN_MENU, menuFor, type MenuEntry, type MenuLink } from './menu';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

const NETWORKS = [
  ['facebookUrl', 'Facebook'],
  ['instagramUrl', 'Instagram'],
  ['linkedinUrl', 'LinkedIn'],
] as const;

/**
 * The networks set in the settings. Without the API, none: the chrome still shows, and the page
 * says what failed.
 */
async function socialLinks(): Promise<MenuLink[]> {
  try {
    const settings = await readPublic<PublicSettings>('/api/public/settings');
    return NETWORKS.flatMap(([field, label]) => {
      const href = settings[field];
      return href ? [{ label, href }] : [];
    });
  } catch {
    return [];
  }
}

/** Without the API, the whole menu: a link too many rather than a page nobody finds. */
async function menuEntries(): Promise<MenuEntry[]> {
  try {
    const { items } = await readPublic<{ items: { path: string }[] }>('/api/public/pages/tree');
    return menuFor(new Set(items.map(({ path }) => path)));
  } catch {
    return MAIN_MENU;
  }
}

/** Header, main area and footer of every public page. */
export async function SiteChrome({ children }: { children: ReactNode }) {
  const [social, menu, account] = await Promise.all([socialLinks(), menuEntries(), accountLink()]);
  // The cookie alone: « Ma famille » says who is who when it opens.
  const isSignedIn = await hasSessionCookie();
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader menu={menu} social={social} isSignedIn={isSignedIn} />
      <Main className="flex flex-1 flex-col">{children}</Main>
      <SiteFooter menu={menu} social={social} account={account} />
    </div>
  );
}
