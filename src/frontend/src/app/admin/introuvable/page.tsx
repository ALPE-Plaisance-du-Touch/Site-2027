import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { requireAccount } from '@/lib/session';

export const metadata: Metadata = { title: 'Page introuvable' };

export default async function NotFoundPage() {
  await requireAccount();
  return (
    <>
      <PageHeader
        title="Page introuvable"
        back={{ href: '/admin', label: 'Accueil de l’administration' }}
      />
      <p className="text-md">Cet élément n’existe pas, ou a été supprimé.</p>
    </>
  );
}
