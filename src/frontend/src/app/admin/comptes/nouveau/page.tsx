import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireRole } from '@/lib/session';
import { AccountForm } from '../AccountForm';
import { createAccount } from '../actions';

export const metadata: Metadata = { title: 'Nouveau compte' };

export default async function NewAccountPage() {
  await requireRole('ADMIN');
  return (
    <>
      <PageHeader title="Nouveau compte" back={{ href: '/admin/comptes', label: 'Comptes' }} />
      <Panel>
        <AccountForm action={createAccount} submitLabel="Créer le compte" />
      </Panel>
    </>
  );
}
