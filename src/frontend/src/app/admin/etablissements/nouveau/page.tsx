import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { imageChoices, readLibrary } from '@/lib/library';
import { requireRole } from '@/lib/session';
import { SchoolForm } from '../SchoolForm';
import { createSchool } from '../actions';
import { attachmentChoices } from '../read-schools';

export const metadata: Metadata = { title: 'Nouvel établissement' };

export default async function NewSchoolPage() {
  await requireRole('EDITOR');
  const library = await readLibrary();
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
          images={imageChoices(library)}
          library={library}
        />
      </Panel>
    </>
  );
}
