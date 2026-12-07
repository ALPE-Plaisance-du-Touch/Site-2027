import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireRole } from '@/lib/session';
import { TokenForm } from './TokenForm';

export const metadata: Metadata = { title: 'Nouveau jeton d’API' };

export default async function NewTokenPage() {
  await requireRole('ADMIN');
  return (
    <>
      <PageHeader
        title="Nouveau jeton d’API"
        back={{ href: '/admin/jetons', label: 'Jetons d’API' }}
      />
      <Panel>
        <TokenForm />
      </Panel>
    </>
  );
}
