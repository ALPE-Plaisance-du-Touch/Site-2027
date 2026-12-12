import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { cache } from 'react';
import { RichContent } from '@/components/content/RichContent';
import { PageHero } from '@/components/site/PageHero';
import { MISSING_PATH, readPublic } from '@/lib/public-api';
import type { PublicPage } from '@/lib/public-types';
import { publicMetadata, shareImageOf } from '@/lib/seo';

type Props = PageProps<'/[...chemin]'>;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Any published page, at the address its place in the tree gives it. */
const readPage = cache(async (segments: string[]): Promise<PublicPage> => {
  if (!segments.every((segment) => SLUG.test(segment))) redirect(MISSING_PATH);
  const path = `/${segments.join('/')}`;
  return readPublic<PublicPage>(`/api/public/pages?path=${encodeURIComponent(path)}`);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await readPage((await params).chemin);
  return publicMetadata({
    title: page.title,
    description: page.seoDescription ?? page.lead,
    path: page.path,
    image: shareImageOf(page.shareImageId ? page.files[page.shareImageId] : null),
  });
}

export default async function BackgroundPage({ params }: Props) {
  const page = await readPage((await params).chemin);
  return (
    <>
      <PageHero
        title={page.title}
        trail={page.breadcrumb.map(({ title, path }) => ({ label: title, href: path }))}
        lead={page.lead}
      />
      <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-gutter py-12 lg:flex-row lg:items-start">
        {page.children.length > 0 ? (
          <nav aria-label="Dans cette rubrique" className="rounded-lg bg-page-muted p-5 lg:order-2 lg:w-sidebar lg:shrink-0">
            <h2 className="mb-2 text-xs tracking-caps text-strong uppercase">Dans cette rubrique</h2>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {page.children.map(({ title, path }) => (
                <li key={path}>
                  <Link href={path} className="block rounded-md px-3 py-3 font-bold">
                    {title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <article className="min-w-0 flex-1">
          <RichContent content={page.body} files={page.files} />
        </article>
      </div>
    </>
  );
}
