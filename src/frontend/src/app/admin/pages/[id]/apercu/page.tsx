import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { RichContent } from '@/components/content/RichContent';
import { Figure } from '@/components/content/blocks/Figure';
import { Callout } from '@/components/ui/Callout';
import { filesOfContent } from '@/lib/library';
import { SCREEN, bodyOf, readPage } from '../../read';

type Props = PageProps<'/admin/pages/[id]/apercu'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Aperçu\u00a0: ${(await readPage((await params).id)).title}` };
}

/** The page as it was last saved, rendered by the components of the public site. */
export default async function PagePreviewPage({ params }: Props) {
  const page = await readPage((await params).id);
  const body = bodyOf(page);
  const files = await filesOfContent(body, [page.shareImageId]);
  const share = page.shareImageId ? files[page.shareImageId] : undefined;

  return (
    <>
      <Link href={`${SCREEN}/${encodeURIComponent(page.id)}`} className="self-start py-2 font-bold">
        ← Retour à la page
      </Link>
      <Callout tone="info" title="Aperçu de la dernière version enregistrée">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <PublicationBadge status={page.status} /> Adresse sur le site&nbsp;: {page.path}
        </p>
      </Callout>
      <article className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-10">
        <h1 className="text-3xl wrap-anywhere md:text-4xl">{page.title}</h1>
        {page.lead ? <p className="m-0 max-w-narrow text-lg">{page.lead}</p> : null}
        <RichContent content={body} files={files} />
      </article>
      {share ? (
        <section aria-labelledby="share-title" className="flex max-w-form flex-col gap-2">
          <h2 id="share-title" className="text-xl">
            Image de partage
          </h2>
          <Figure media={share} caption={null} decorative={false} />
        </section>
      ) : null}
    </>
  );
}
