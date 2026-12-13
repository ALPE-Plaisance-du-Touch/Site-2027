import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { requireAccess } from '@/lib/session';
import { createFamily } from '../actions';
import { EMPTY_PARENT } from '../fields';
import { NewFamilyForm } from '../FamilyForm';
import { MANAGERS, PATH } from '../read';

export const metadata: Metadata = { title: 'Nouvelle famille' };

export default async function NewFamilyPage() {
  await requireAccess(MANAGERS);
  return (
    <>
      <PageHeader
        title="Nouvelle famille"
        back={{ href: PATH, label: 'Familles' }}
        summary="Le second parent et les enfants s’ajoutent ensuite, depuis la fiche de la famille."
      />
      <Panel>
        <NewFamilyForm action={createFamily} initial={{ name: '', notes: '', ...EMPTY_PARENT }} />
      </Panel>
    </>
  );
}
