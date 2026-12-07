'use client';

import { useSearchParams } from 'next/navigation';
import { Callout } from '@/components/ui/Callout';

const DONE = new Map([
  ['compte-cree', 'Compte créé'],
  ['compte-modifie', 'Compte enregistré'],
  ['compte-desactive', 'Compte désactivé'],
  ['compte-reactive', 'Compte réactivé'],
  ['compte-supprime', 'Compte supprimé'],
  ['jeton-revoque', 'Jeton révoqué'],
]);

const FAILED = new Map([
  [
    'last_administrator',
    {
      title: 'Action impossible : c’est le dernier admin technique actif',
      text: 'Donnez d’abord ce rôle à un autre compte actif. Rien n’a été modifié.',
    },
  ],
  [
    'account_active',
    {
      title: 'Action impossible : ce compte est actif',
      text: 'Désactivez-le avant de le supprimer. Rien n’a été modifié.',
    },
  ],
]);

const UNKNOWN_FAILURE = { title: 'L’action n’a pas abouti', text: 'Rien n’a été modifié.' };

/**
 * The outcome of the last action, given by the address. It belongs to the layout, so that the
 * live region outlives each page: a screen reader announces what is added to it.
 */
export function Notice() {
  const params = useSearchParams();
  const done = DONE.get(params.get('fait') ?? '');
  const code = params.get('erreur');
  const failure = code ? (FAILED.get(code) ?? UNKNOWN_FAILURE) : null;

  return (
    <div role="status" className="empty:hidden">
      {failure ? (
        <Callout tone="danger" title={failure.title}>
          {failure.text}
        </Callout>
      ) : done ? (
        <Callout tone="success" title={done} />
      ) : null}
    </div>
  );
}
