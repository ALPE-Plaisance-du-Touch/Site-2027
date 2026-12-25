import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Button } from '@/components/ui/Button';
import { screensFor } from '@/components/admin/screens';
import { requireAccount } from '@/lib/session';
import { signOut } from '../actions';

export const metadata: Metadata = { title: 'Accès refusé' };

export default async function RefusedPage() {
  const account = await requireAccount();
  if (screensFor(account).length > 0) {
    return (
      <>
        <PageHeader
          title="Accès refusé"
          back={{ href: '/admin', label: 'Accueil de l’administration' }}
        />
        <p className="text-md">
          Votre rôle ne permet pas d’ouvrir cet écran. Un admin technique peut le modifier.
        </p>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Votre compte n’a pas accès à l’administration" />
      <p className="m-0 text-md wrap-anywhere">
        Adresse utilisée&nbsp;: <strong>{account.email}</strong>. Si vous participez à la gestion du
        site, demandez un rôle à un admin technique.
      </p>
      <form action={signOut}>
        <Button type="submit" size="lg">
          Se déconnecter
        </Button>
      </form>
    </>
  );
}
