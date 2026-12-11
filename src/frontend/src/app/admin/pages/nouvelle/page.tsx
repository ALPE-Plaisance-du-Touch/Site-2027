import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { imageChoices, readLibrary } from '@/lib/library';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { PageForm } from '../PageForm';
import { createPage } from '../actions';
import { SCREEN, formValuesOf, parentChoices, readTree } from '../read';

export const metadata: Metadata = { title: 'Nouvelle page' };

export default async function NewPagePage() {
  const [tree, library] = await Promise.all([readTree(), readLibrary()]);
  return (
    <>
      <PageHeader title="Nouvelle page" back={{ href: SCREEN, label: 'Pages' }} summary="Elle reste un brouillon jusqu’à sa publication." />
      <PageForm
        action={createPage}
        initial={formValuesOf()}
        body={EMPTY_CONTENT}
        markdown=""
        library={library}
        parents={parentChoices(tree)}
        images={imageChoices(library)}
        autosave={false}
        submitLabel="Créer la page"
      />
    </>
  );
}
