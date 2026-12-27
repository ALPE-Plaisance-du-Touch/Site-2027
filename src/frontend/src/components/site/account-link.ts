import 'server-only';
import { screensFor } from '@/components/admin/screens';
import { currentAccount } from '@/lib/session';
import type { MenuLink } from './menu';

/**
 * The way in, as the visitor needs it: the administration for whoever has a screen there, their
 * own account for a parent, the sign-in page for anyone else.
 */
export async function accountLink(): Promise<MenuLink> {
  const account = await currentAccount();
  if (!account) return { label: 'Connexion', href: '/connexion' };
  return screensFor(account).length > 0
    ? { label: 'Administration', href: '/admin' }
    : { label: 'Mon compte', href: '/mon-compte' };
}
