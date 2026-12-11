import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { imageChoices, readLibrary } from '@/lib/library';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { requireRole } from '@/lib/session';
import { NewsForm } from '../NewsForm';
import { createNews } from '../actions';
import { SCREEN, categoryChoices, formValuesOf, schoolChoices } from '../read';

export const metadata: Metadata = { title: 'Nouvelle actualité' };

export default async function NewNewsPage() {
  await requireRole('EDITOR');
  const [library, categories, schools] = await Promise.all([readLibrary(), categoryChoices(), schoolChoices()]);
  return (
    <>
      <PageHeader title="Nouvelle actualité" back={{ href: SCREEN, label: 'Actualités' }} summary="Elle reste un brouillon jusqu’à sa publication." />
      <NewsForm
        action={createNews}
        initial={formValuesOf()}
        body={EMPTY_CONTENT}
        markdown=""
        library={library}
        images={imageChoices(library)}
        categories={categories}
        schools={schools}
        autosave={false}
        submitLabel="Créer l’actualité"
      />
    </>
  );
}
