import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireAccess } from '@/lib/session';
import { YearForm } from '../YearForm';
import { createYear } from '../actions';

export const metadata: Metadata = { title: 'Nouvelle année scolaire' };

export default async function NewSchoolYearPage() {
  await requireAccess('BUREAU');
  return (
    <>
      <PageHeader
        title="Nouvelle année scolaire"
        back={{ href: '/admin/annees', label: 'Années scolaires' }}
      />
      <Panel>
        <p className="m-0">Une année va du 1er septembre au 31 août suivant.</p>
        <YearForm action={createYear} submitLabel="Créer l’année" />
      </Panel>
    </>
  );
}
