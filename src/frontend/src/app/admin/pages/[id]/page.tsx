import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationPanel } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import { imageChoices, readLibrary } from '@/lib/library';
import { idsParam } from '@/lib/query';
import { mediaIdsOf, toMarkdown } from '@/lib/rich-content';
import { PageForm } from '../PageForm';
import { publishPage, unpublishPage, updatePage } from '../actions';
import { SCREEN, bodyOf, formValuesOf, parentChoices, readPage, readTree } from '../read';

type Props = PageProps<'/admin/pages/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readPage((await params).id)).title };
}

export default async function EditPagePage({ params, searchParams }: Props) {
  const page = await readPage((await params).id);
  const body = bodyOf(page);
  const [tree, library] = await Promise.all([
    readTree(),
    readLibrary([page.shareImageId, ...mediaIdsOf(body)]),
  ]);
  const key = encodeURIComponent(page.id);

  return (
    <>
      <PageHeader title={page.title} back={{ href: SCREEN, label: 'Pages' }} summary={`Adresse\u00a0: ${page.path}`} />
      <PageForm
        // A new form after each change by hand, so that it starts from what is stored.
        key={page.updatedAt}
        action={updatePage.bind(null, page.id)}
        initial={formValuesOf(page)}
        body={body}
        markdown={toMarkdown(body)}
        library={library}
        parents={parentChoices(tree, page.id)}
        images={imageChoices(library)}
        autosave={page.status === 'DRAFT'}
        submitLabel="Enregistrer"
        publication={
          <PublicationPanel
            status={page.status}
            publishedAt={page.publishedAt}
            publish={publishPage.bind(null, page.id)}
            unpublish={unpublishPage.bind(null, page.id)}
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
        <p className="m-0">Une page qui a des sous-pages ne peut pas être supprimée&nbsp;: déplacez-les ou supprimez-les d’abord.</p>
        <Link href={`${SCREEN}/${key}/supprimer`} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
          Supprimer la page
        </Link>
      </section>
    </>
  );
}
