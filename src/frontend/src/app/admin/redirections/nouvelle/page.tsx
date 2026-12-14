import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireRole } from '@/lib/session';
import { RedirectForm } from '../RedirectForm';
import { createRedirect } from '../actions';

export const metadata: Metadata = { title: 'Nouvelle redirection' };

export default async function NewRedirectPage() {
  await requireRole('ADMIN');
  return (
    <>
      <PageHeader title="Nouvelle redirection" back={{ href: '/admin/redirections', label: 'Redirections' }} />
      <Panel>
        <RedirectForm
          action={createRedirect}
          initial={{ source: '', target: '', permanent: 'true' }}
          submitLabel="Ajouter la redirection"
        />
      </Panel>
    </>
  );
}
