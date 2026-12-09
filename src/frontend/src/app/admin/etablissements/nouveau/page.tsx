import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireRole } from '@/lib/session';
import { SchoolForm } from '../SchoolForm';
import { createSchool } from '../actions';
import { attachmentChoices } from '../read-schools';

export const metadata: Metadata = { title: 'Nouvel établissement' };

export default async function NewSchoolPage() {
  await requireRole('EDITOR');
  return (
    <>
      <PageHeader
        title="Nouvel établissement"
        back={{ href: '/admin/etablissements', label: 'Établissements' }}
      />
      <Panel>
        <SchoolForm
          action={createSchool}
          attachments={await attachmentChoices()}
          submitLabel="Créer l’établissement"
        />
      </Panel>
    </>
  );
}
