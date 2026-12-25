import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { RichContent } from '@/components/content/RichContent';
import { cardClasses } from '@/components/site/Card';
import { KeyFigures } from '@/components/site/KeyFigures';
import { PageHero } from '@/components/site/PageHero';
import { EventCards, NewsCards } from '@/components/site/summaries';
import { buttonClasses } from '@/components/ui/Button';
import { readPublic } from '@/lib/public-api';
import { isEmptyContent } from '@/lib/rich-content';
import { publicMetadata, shareImageOf } from '@/lib/seo';
import type { PublicAction } from '@/lib/public-types';

type Props = PageProps<'/actions/[slug]'>;

const readAction = cache((slug: string) =>
  readPublic<PublicAction>(`/api/public/actions/${encodeURIComponent(slug)}`),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const action = await readAction((await params).slug);
  return publicMetadata({
    title: action.name,
    description: action.summary,
    path: `/actions/${action.slug}`,
    image: shareImageOf(action.imageId ? action.files[action.imageId] : null),
  });
}

export default async function ActionPage({ params }: Props) {
  const action = await readAction((await params).slug);
  const contact = `/contact?action=${encodeURIComponent(action.slug)}`;
  const hasBody = !isEmptyContent(action.body);
  return (
    <>
      <PageHero title={action.name} trail={[{ label: 'Nos actions', href: '/actions' }]} lead={action.summary} />
      <KeyFigures figures={action.keyFigures} label={`${action.name} en chiffres`} />

      <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-gutter py-12 lg:flex-row lg:items-start">
        {hasBody ? (
          <article className="min-w-0 flex-1">
            <RichContent content={action.body} files={action.files} />
          </article>
        ) : null}
        <aside
          aria-labelledby="contacter"
          className={`${cardClasses()} flex flex-col items-start gap-4 p-6 ${hasBody ? 'lg:w-sidebar lg:shrink-0' : 'w-full'}`}
        >
          <h2 id="contacter" className="text-xl">
            Une question&nbsp;?
          </h2>
          <p className="m-0 leading-normal">Écrivez aux parents qui organisent cette action&nbsp;: votre message leur parvient directement.</p>
          <Link href={contact} className={buttonClasses({ size: 'lg', fullWidth: hasBody })}>
            Écrire à l’équipe
          </Link>
        </aside>
      </div>

      {action.nextEvents.length > 0 ? (
        <section aria-labelledby="rendez-vous" className="bg-page-muted py-12">
          <div className="mx-auto flex max-w-page flex-col gap-6 px-gutter">
            <h2 id="rendez-vous" className="text-2xl sm:text-3xl">
              Prochains rendez-vous
            </h2>
            <EventCards items={action.nextEvents} />
            <Link href={`/agenda?action=${encodeURIComponent(action.slug)}`} className="self-start py-2 font-bold">
              Tout l’agenda de l’action&nbsp;→
            </Link>
          </div>
        </section>
      ) : null}

      {action.latestNews.length > 0 ? (
        <section aria-labelledby="actualites" className="py-12">
          <div className="mx-auto flex max-w-page flex-col gap-6 px-gutter">
            <h2 id="actualites" className="text-2xl sm:text-3xl">
              Dernières actualités
            </h2>
            <NewsCards about={action.slug} items={action.latestNews} files={action.files} />
            <Link href={`/actualites?action=${encodeURIComponent(action.slug)}`} className="self-start py-2 font-bold">
              Toutes les actualités de l’action&nbsp;→
            </Link>
          </div>
        </section>
      ) : null}
    </>
  );
}
