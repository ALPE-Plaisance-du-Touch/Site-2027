import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { RedirectForm } from '../RedirectForm';
import { updateRedirect } from '../actions';
import { SCREEN, readRedirect } from '../read';

type Props = PageProps<'/admin/redirections/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Redirection de ${(await readRedirect((await params).id)).source}` };
}

export default async function RedirectPage({ params }: Props) {
  const redirect = await readRedirect((await params).id);
  return (
    <>
      <PageHeader
        title="Redirection"
        back={{ href: SCREEN, label: 'Redirections' }}
        summary={`De ${redirect.source} vers ${redirect.target}.`}
      />
      <Panel>
        <RedirectForm
          key={redirect.updatedAt}
          action={updateRedirect.bind(null, redirect.id)}
          initial={{ source: redirect.source, target: redirect.target, permanent: String(redirect.permanent) }}
          submitLabel="Enregistrer"
          deleteHref={`${SCREEN}/${encodeURIComponent(redirect.id)}/supprimer`}
        />
      </Panel>
    </>
  );
}
