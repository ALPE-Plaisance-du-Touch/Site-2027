import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Main } from '@/components/Main';
import { readPublic } from '@/lib/public-api';
import type { PublicSettings } from '@/lib/public-types';
import type { MenuLink } from './menu';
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

/** Header, main area and footer of every public page. */
export async function SiteChrome({ children }: { children: ReactNode }) {
  const social = await socialLinks();
  // The cookie alone, never a call: « Ma famille » says who is who when it opens.
  const isSignedIn = (await cookies()).getAll().some(({ name }) => name.endsWith('better-auth.session_token'));
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader social={social} isSignedIn={isSignedIn} />
      <Main className="flex flex-1 flex-col">{children}</Main>
      <SiteFooter social={social} />
    </div>
  );
}
