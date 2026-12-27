import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationPanel } from '@/components/admin/PublicationPanel';
import { buttonClasses } from '@/components/ui/Button';
import { imageChoices, readLibrary } from '@/lib/library';
import { idsParam } from '@/lib/query';
import { mediaIdsOf, toMarkdown } from '@/lib/rich-content';
import { NewsForm } from '../NewsForm';
import { publishNews, unpublishNews, updateNews } from '../actions';
import { SCREEN, bodyOf, categoryChoices, formValuesOf, readNews, schoolChoices } from '../read';

type Props = PageProps<'/admin/actualites/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readNews((await params).id)).title };
}

export default async function EditNewsPage({ params, searchParams }: Props) {
  const news = await readNews((await params).id);
  const body = bodyOf(news);
  const [library, categories, schools] = await Promise.all([
    readLibrary([news.coverImageId, ...mediaIdsOf(body)]),
    categoryChoices(),
    schoolChoices(),
  ]);
  const key = encodeURIComponent(news.id);

  return (
    <>
      <PageHeader title={news.title} back={{ href: SCREEN, label: 'Actualités' }} summary={`Adresse\u00a0: /actualites/${news.slug}`} />
      <NewsForm
        // A new form after each change by hand, so that it starts from what is stored.
        key={news.updatedAt}
        action={updateNews.bind(null, news.id)}
        initial={formValuesOf(news)}
        body={body}
        markdown={toMarkdown(body)}
        library={library}
        images={imageChoices(library)}
        categories={categories}
        schools={schools}
        autosave={news.status === 'DRAFT'}
        submitLabel="Enregistrer"
        publication={
          <PublicationPanel
            status={news.status}
            publishedAt={news.publishedAt}
            publish={publishNews.bind(null, news.id)}
            unpublish={unpublishNews.bind(null, news.id)}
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
        <Link href={`${SCREEN}/${key}/supprimer`} className={`${buttonClasses({ variant: 'outline', size: 'lg' })} self-start`}>
          Supprimer l’actualité
        </Link>
      </section>
    </>
  );
}
