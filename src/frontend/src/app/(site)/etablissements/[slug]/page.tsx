import type { Metadata } from 'next';
import Link from 'next/link';
import { cache, type ReactNode } from 'react';
import { RichContent } from '@/components/content/RichContent';
import { cardClasses } from '@/components/site/Card';
import { LibraryImage } from '@/components/site/LibraryImage';
import { PageHero } from '@/components/site/PageHero';
import { SchoolLevel } from '@/components/site/SchoolChip';
import { NewsCards } from '@/components/site/summaries';
import { buttonClasses } from '@/components/ui/Button';
import { readPublic } from '@/lib/public-api';
import type { PublicSchool } from '@/lib/public-types';
import { publicMetadata, shareImageOf } from '@/lib/seo';

type Props = PageProps<'/etablissements/[slug]'>;

const readSchool = cache((slug: string) =>
  readPublic<PublicSchool>(`/api/public/schools/${encodeURIComponent(slug)}`),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const school = await readSchool((await params).slug);
  return publicMetadata({
    title: school.fullName,
    description: `${school.fullName}, ${school.town}\u00a0: coordonnées, informations et actualités.`,
    path: `/etablissements/${school.slug}`,
    image: shareImageOf(school.photoId ? school.files[school.photoId] : null),
  });
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-bold text-strong">{term}</dt>
      <dd className="m-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

const schoolLink = ({ shortName, slug }: { shortName: string; slug: string }) => (
  <Link key={slug} href={`/etablissements/${slug}`}>
    {shortName}
  </Link>
);

export default async function SchoolPage({ params }: Props) {
  const school = await readSchool((await params).slug);
  const photo = school.photoId ? school.files[school.photoId] : undefined;
  const hasDetails = [school.headName, school.postalAddress, school.phone, school.email, school.hours, school.size].some(Boolean);

  return (
    <>
      <PageHero title={school.fullName} trail={[{ label: 'Les établissements', href: '/etablissements' }]} lead={school.town}>
        <SchoolLevel type={school.type} />
      </PageHero>

      <div className="mx-auto flex w-full max-w-page flex-col gap-10 px-gutter py-12 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-10">
          {photo ? (
            <LibraryImage file={photo} sizes="(min-width: 64rem) 800px, 100vw" priority className="rounded-xl" />
          ) : null}

          <section aria-labelledby="ecrire" className="flex flex-col items-start gap-4">
            <h2 id="ecrire" className="text-2xl sm:text-3xl">
              Une question sur l’établissement&nbsp;?
            </h2>
            <p className="m-0 max-w-narrow text-md">
              Les parents de l’association présents dans l’établissement portent vos questions et vous rendent compte
              des décisions.
            </p>
            <Link href={`/contact?etablissement=${encodeURIComponent(school.slug)}`} className={buttonClasses({ size: 'lg' })}>
              Contacter l’association
            </Link>
          </section>

          {school.representatives.length > 0 ? (
            <section aria-labelledby="representants" className="flex flex-col gap-4">
              <h2 id="representants" className="text-2xl sm:text-3xl">
                Vos représentants ALPE
              </h2>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-md">
                {school.representatives.map(({ name, isHeadOfList, result }) => (
                  <li key={name}>
                    <strong>{name}</strong>
                    {[isHeadOfList ? 'tête de liste' : null, result === 'TITULAR' ? 'titulaire' : result === 'SUBSTITUTE' ? 'suppléant' : null]
                      .filter(Boolean)
                      .map((label) => `, ${label}`)
                      .join('')}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {school.information ? (
            <section aria-labelledby="informations" className="flex flex-col gap-4">
              <h2 id="informations" className="text-2xl sm:text-3xl">
                Informations complémentaires
              </h2>
              <RichContent content={school.information} files={school.files} />
            </section>
          ) : null}

          {school.latestNews.length > 0 ? (
            <section aria-labelledby="actualites" className="flex flex-col gap-6">
              <h2 id="actualites" className="text-2xl sm:text-3xl">
                Dernières actualités
              </h2>
              <NewsCards about={school.slug} items={school.latestNews} files={school.files} />
              <Link href={`/actualites?etablissement=${encodeURIComponent(school.slug)}`} className="self-start py-2 font-bold">
                Toutes les actualités de l’établissement&nbsp;→
              </Link>
            </section>
          ) : null}
        </div>

        {hasDetails || school.website || school.attachedTo || school.attached.length > 0 ? (
          <aside aria-labelledby="en-pratique" className={`${cardClasses()} flex flex-col gap-5 p-6 lg:w-sidebar lg:shrink-0`}>
            <h2 id="en-pratique" className="text-xl">
              En pratique
            </h2>
            <dl className="m-0 flex flex-col gap-4 leading-normal">
              {school.headName ? <Detail term="Direction">{school.headName}</Detail> : null}
              {school.postalAddress ? (
                <Detail term="Adresse">
                  <span className="whitespace-pre-line">{school.postalAddress}</span>
                </Detail>
              ) : null}
              {school.phone ? (
                <Detail term="Téléphone">
                  <a href={`tel:${school.phone.replace(/[^\d+]/g, '')}`}>{school.phone}</a>
                </Detail>
              ) : null}
              {school.email ? (
                <Detail term="E-mail">
                  <a href={`mailto:${school.email}`}>{school.email}</a>
                </Detail>
              ) : null}
              {school.hours ? (
                <Detail term="Horaires">
                  <span className="whitespace-pre-line">{school.hours}</span>
                </Detail>
              ) : null}
              {school.size ? <Detail term="Effectifs">{school.size}</Detail> : null}
              {school.attachedTo ? <Detail term="Rattachée à">{schoolLink(school.attachedTo)}</Detail> : null}
              {school.attached.length > 0 ? (
                <Detail term="Établissements rattachés">
                  <span className="flex flex-wrap gap-x-3">{school.attached.map(schoolLink)}</span>
                </Detail>
              ) : null}
            </dl>
            {school.website ? (
              <a href={school.website} className="inline-block py-2 font-bold">
                Site web de l’établissement&nbsp;→
              </a>
            ) : null}
          </aside>
        ) : null}
      </div>
    </>
  );
}
