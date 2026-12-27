import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationPanel } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import { imageChoices, readLibrary } from '@/lib/library';
import { idsParam } from '@/lib/query';
import { mediaIdsOf, toMarkdown } from '@/lib/rich-content';
import { ActionForm } from '../ActionForm';
import { publishAction, unpublishAction, updateAction } from '../actions';
import { SCREEN, bodyOf, formValuesOf, readAction } from '../read';

type Props = PageProps<'/admin/actions/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readAction((await params).id)).name };
}

export default async function EditActionPage({ params, searchParams }: Props) {
  const action = await readAction((await params).id);
  const body = bodyOf(action);
  const library = await readLibrary([action.imageId, ...mediaIdsOf(body)]);
  const key = encodeURIComponent(action.id);

  return (
    <>
      <PageHeader title={action.name} back={{ href: SCREEN, label: 'Actions' }} summary={`Adresse\u00a0: /actions/${action.slug}`} />
      <ActionForm
        // A new form after each change by hand, so that it starts from what is stored.
        key={action.updatedAt}
        action={updateAction.bind(null, action.id)}
        initial={formValuesOf(action)}
        body={body}
        markdown={toMarkdown(body)}
        library={library}
        images={imageChoices(library)}
        autosave={action.status === 'DRAFT'}
        submitLabel="Enregistrer"
        publication={
          <PublicationPanel
            status={action.status}
            publishedAt={action.publishedAt}
            publish={publishAction.bind(null, action.id)}
            unpublish={unpublishAction.bind(null, action.id)}
            previewHref={`${SCREEN}/${key}/apercu`}
            missingAltText={idsParam(await searchParams, 'fichiers')}
            missingTranscript={idsParam(await searchParams, 'enregistrements')}
          />
        }
      />
      <section aria-labelledby="delete-title" className="flex max-w-narrow flex-col gap-3">
        <h2 id="delete-title" className="text-xl">
          Supprimer
        </h2>
        <p className="m-0">
          Ses actualités et ses événements perdent cette catégorie, sans être supprimés.
        </p>
        <Link href={`${SCREEN}/${key}/supprimer`} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
          Supprimer l’action
        </Link>
      </section>
    </>
  );
}
