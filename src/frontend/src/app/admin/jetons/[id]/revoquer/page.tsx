import type { Metadata } from 'next';
import { ConfirmStep } from '@/components/admin/ConfirmStep';
import type { ApiToken } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';
import { revokeToken } from '../../actions';

export const metadata: Metadata = { title: 'Révoquer un jeton d’API' };

export default async function RevokeTokenPage({
  params,
}: PageProps<'/admin/jetons/[id]/revoquer'>) {
  await requireRole('ADMIN');
  // Next.js hands the segment over still encoded, as the API expects it.
  const token = await readAsAccount<ApiToken>(`/api/api-tokens/${(await params).id}`);

  return (
    <ConfirmStep
      title={`Révoquer le jeton «\u00a0${token.label}\u00a0»\u00a0?`}
      action={revokeToken.bind(null, token.id)}
      actionLabel="Révoquer définitivement"
      cancelHref="/admin/jetons"
    >
      <p className="m-0">
        Le programme qui utilise le jeton <code className="font-mono">{token.prefix}…</code> perdra
        aussitôt son accès. Pour le rétablir, il faudra créer un nouveau jeton.
      </p>
    </ConfirmStep>
  );
}
