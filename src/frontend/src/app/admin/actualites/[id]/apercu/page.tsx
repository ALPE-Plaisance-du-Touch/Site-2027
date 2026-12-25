import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { RichContent } from '@/components/content/RichContent';
import { Figure } from '@/components/content/blocks/Figure';
import { Callout } from '@/components/ui/Callout';
import { formatDay } from '@/lib/dates';
import { filesOfContent } from '@/lib/library';
import { SCREEN, bodyOf, readNews } from '../../read';

type Props = PageProps<'/admin/actualites/[id]/apercu'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Aperçu\u00a0: ${(await readNews((await params).id)).title}` };
}

/** The news item as it was last saved, rendered by the components of the public site. */
export default async function NewsPreviewPage({ params }: Props) {
  const news = await readNews((await params).id);
  const body = bodyOf(news);
  const files = await filesOfContent(body, [news.coverImageId]);
  const cover = news.coverImageId ? files[news.coverImageId] : undefined;
  const tags = [...news.actions.map(({ name }) => name), ...news.schools.map(({ shortName }) => shortName)];

  return (
    <>
      <Link href={`${SCREEN}/${encodeURIComponent(news.id)}`} className="self-start py-2 font-bold">
        ← Retour à l’actualité
      </Link>
      <Callout tone="info" title="Aperçu de la dernière version enregistrée">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <PublicationBadge status={news.status} /> Adresse sur le site&nbsp;: /actualites/{news.slug}
        </p>
      </Callout>
      <article className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-10">
        {tags.length > 0 ? <p className="m-0 text-sm font-bold text-accent">{tags.join(' · ')}</p> : null}
        <h1 className="text-3xl wrap-anywhere md:text-4xl">{news.title}</h1>
        {news.publishedAt ? <p className="m-0 text-sm text-muted">Publiée le {formatDay(news.publishedAt)}</p> : null}
        {news.lead ? <p className="m-0 max-w-narrow text-lg">{news.lead}</p> : null}
        {cover ? (
          <div className="max-w-narrow">
            <Figure media={cover} caption={null} decorative={false} />
          </div>
        ) : null}
        <RichContent content={body} files={files} />
      </article>
    </>
  );
}
