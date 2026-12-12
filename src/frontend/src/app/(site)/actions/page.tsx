import type { Metadata } from 'next';
import Link from 'next/link';
import { cardClasses } from '@/components/site/Card';
import { LibraryImage } from '@/components/site/LibraryImage';
import { PageHero } from '@/components/site/PageHero';
import { readPublic } from '@/lib/public-api';
import type { ActionSummary, PublicList } from '@/lib/public-types';

const LEAD = 'Ce que nous organisons tout au long de l’année, avec les familles et les établissements.';

export const metadata: Metadata = { title: 'Nos actions', description: LEAD, alternates: { canonical: '/actions' } };

export default async function ActionsPage() {
  const { items, files } = await readPublic<PublicList<ActionSummary>>('/api/public/actions');
  return (
    <>
      <PageHero title="Nos actions" trail={[]} lead={LEAD} />
      <div className="mx-auto w-full max-w-page px-gutter py-12">
        <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ id, name, slug, summary, imageId }) => {
            const image = imageId ? files[imageId] : undefined;
            return (
              <li key={id} className={`${cardClasses({ interactive: true })} flex flex-col gap-3 p-5`}>
                {image ? (
                  <div className="aspect-video overflow-hidden rounded-md [&_img]:h-full [&_img]:object-cover">
                    <LibraryImage file={image} sizes="(min-width: 64rem) 380px, (min-width: 40rem) 50vw, 100vw" decorative />
                  </div>
                ) : null}
                <h2 className="text-xl wrap-anywhere">{name}</h2>
                <p className="m-0 leading-normal">{summary}</p>
                <Link href={`/actions/${slug}`} className="mt-auto inline-block py-2 font-bold">
                  Découvrir l’action<span className="sr-only"> : {name}</span> →
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
