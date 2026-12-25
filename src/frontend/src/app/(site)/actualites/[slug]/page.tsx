import type { Metadata } from 'next';
import { cache } from 'react';
import { RichContent } from '@/components/content/RichContent';
import { JsonLd } from '@/components/site/JsonLd';
import { LibraryImage } from '@/components/site/LibraryImage';
import { PageHero } from '@/components/site/PageHero';
import { Tag } from '@/components/site/Tag';
import { formatLongDay } from '@/lib/dates';
import { readPublic } from '@/lib/public-api';
import type { NewsSummary, PublicFiles } from '@/lib/public-types';
import type { RichContent as Content } from '@/lib/rich-content';
import { absolute, publicMetadata, shareImageOf } from '@/lib/seo';
import { SITE_NAME } from '@/lib/site';

type Props = PageProps<'/actualites/[slug]'>;

type PublicNews = NewsSummary & { body: Content; files: PublicFiles };

const readNews = cache((slug: string) => readPublic<PublicNews>(`/api/public/news/${encodeURIComponent(slug)}`));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const news = await readNews((await params).slug);
  return publicMetadata({
    title: news.title,
    description: news.lead,
    path: `/actualites/${news.slug}`,
    image: shareImageOf(news.coverImageId ? news.files[news.coverImageId] : null),
    article: { publishedTime: news.publishedAt },
  });
}

export default async function ArticlePage({ params }: Props) {
  const news = await readNews((await params).slug);
  const cover = news.coverImageId ? news.files[news.coverImageId] : undefined;
  const categories = [
    ...news.actions.map(({ name, slug }) => ({ label: name, href: `/actualites?action=${slug}` })),
    ...news.schools.map(({ shortName, slug }) => ({ label: shortName, href: `/actualites?etablissement=${slug}` })),
  ];
  const image = shareImageOf(cover);
  return (
    <>
      <JsonLd
        data={{
          '@type': 'Article',
          headline: news.title,
          ...(news.lead && { description: news.lead }),
          datePublished: news.publishedAt,
          url: absolute(`/actualites/${news.slug}`),
          ...(image && { image: absolute(image.url) }),
          author: { '@type': 'Organization', name: SITE_NAME, url: absolute('/') },
          publisher: { '@type': 'Organization', name: SITE_NAME, logo: absolute('/partage.png') },
        }}
      />
      <PageHero title={news.title} trail={[{ label: 'Actualités', href: '/actualites' }]} lead={news.lead}>
        <p className="m-0 text-sm font-bold text-muted">
          Publié le <time dateTime={news.publishedAt}>{formatLongDay(news.publishedAt)}</time>
        </p>
        {categories.length > 0 ? (
          <ul aria-label="Catégories" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {categories.map(({ label, href }) => (
              <li key={href}>
                <Tag href={href}>{label}</Tag>
              </li>
            ))}
          </ul>
        ) : null}
      </PageHero>
      <article className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12 [&>*]:max-w-narrow">
        {cover ? <LibraryImage file={cover} sizes="(min-width: 48rem) 760px, 100vw" priority className="rounded-lg" /> : null}
        <RichContent content={news.body} files={news.files} />
      </article>
    </>
  );
}
