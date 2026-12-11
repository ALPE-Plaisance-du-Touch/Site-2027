import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { imageChoices, readLibrary } from '@/lib/library';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { requireRole } from '@/lib/session';
import { ActionForm } from '../ActionForm';
import { createAction } from '../actions';
import { SCREEN, formValuesOf } from '../read';

export const metadata: Metadata = { title: 'Nouvelle action' };

export default async function NewActionPage() {
  await requireRole('EDITOR');
  const library = await readLibrary();
  return (
    <>
      <PageHeader title="Nouvelle action" back={{ href: SCREEN, label: 'Actions' }} summary="Elle reste un brouillon jusqu’à sa publication." />
      <ActionForm
        action={createAction}
        initial={formValuesOf()}
        body={EMPTY_CONTENT}
        markdown=""
        library={library}
        images={imageChoices(library)}
        autosave={false}
        submitLabel="Créer l’action"
      />
    </>
  );
}
