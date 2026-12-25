import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { RichContent } from '@/components/content/RichContent';
import { Figure } from '@/components/content/blocks/Figure';
import { Callout } from '@/components/ui/Callout';
import { filesOfContent } from '@/lib/library';
import { SCREEN, bodyOf, readAction } from '../../read';

type Props = PageProps<'/admin/actions/[id]/apercu'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Aperçu\u00a0: ${(await readAction((await params).id)).name}` };
}

/** The action as it was last saved, rendered by the components of the public site. */
export default async function ActionPreviewPage({ params }: Props) {
  const action = await readAction((await params).id);
  const body = bodyOf(action);
  const files = await filesOfContent(body, [action.imageId]);
  const image = action.imageId ? files[action.imageId] : undefined;
  const figures = action.keyFigures ?? [];

  return (
    <>
      <Link href={`${SCREEN}/${encodeURIComponent(action.id)}`} className="self-start py-2 font-bold">
        ← Retour à l’action
      </Link>
      <Callout tone="info" title="Aperçu de la dernière version enregistrée">
        <p className="m-0 flex flex-wrap items-center gap-2">
          <PublicationBadge status={action.status} /> Adresse sur le site&nbsp;: /actions/{action.slug}
        </p>
      </Callout>
      <article className="flex flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-10">
        <h1 className="text-3xl wrap-anywhere md:text-4xl">{action.name}</h1>
        <p className="m-0 max-w-narrow text-lg">{action.summary}</p>
        {image ? (
          <div className="max-w-narrow">
            <Figure media={image} caption={null} decorative={false} />
          </div>
        ) : null}
        {figures.length > 0 ? (
          <ul className="m-0 grid list-none gap-4 rounded-lg bg-brand-soft p-5 sm:grid-cols-2 md:grid-cols-4">
            {figures.map((figure, index) => (
              <li key={index} className="flex flex-col">
                <span className="font-display text-3xl font-bold text-strong">{figure.value}</span>
                <span className="font-bold">{figure.label}</span>
                {figure.subLabel ? <span className="text-sm text-muted">{figure.subLabel}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <RichContent content={body} files={files} />
        {action.contactEmails && action.contactEmails.length > 0 ? (
          <p className="m-0 text-sm text-muted">
            Les messages du formulaire de contact iront à&nbsp;: {action.contactEmails.join(', ')}.
          </p>
        ) : null}
      </article>
    </>
  );
}
