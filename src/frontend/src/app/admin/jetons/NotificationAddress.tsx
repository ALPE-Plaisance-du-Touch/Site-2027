'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { renewNotificationAddress, type AddressState } from './actions';
import { CopyButton } from './nouveau/CopyButton';

/** Makes the address HelloAsso calls: shown once, the previous one stopping at once. */
export function NotificationAddress({ hasAddress }: { hasAddress: boolean }) {
  const [state, submit, isPending] = useActionState<AddressState | null>(renewNotificationAddress, null);

  if (state && 'url' in state) {
    return (
      <div className="flex flex-col gap-5">
        <Callout tone="success" title="Nouvelle adresse créée">
          Collez-la maintenant dans HelloAsso, rubrique «&nbsp;Intégrations et API&nbsp;», comme adresse de notification&nbsp;: elle ne
          sera plus jamais affichée, et l’ancienne ne fonctionne plus.
        </Callout>
        <Input
          label="Adresse de notification"
          name="url"
          value={state.url}
          readOnly
          // The form is gone: the focus moves to what replaced it.
          autoFocus
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
        />
        <CopyButton text={state.url} />
      </div>
    );
  }

  return (
    <form action={submit} className="flex flex-col gap-5">
      {state && 'error' in state ? (
        <div role="alert">
          <Callout tone="danger" title={state.error} />
        </div>
      ) : null}
      <Button type="submit" variant={hasAddress ? 'outline' : 'primary'} size="lg" disabled={isPending} className="self-start">
        {hasAddress ? 'Remplacer l’adresse' : 'Créer l’adresse'}
      </Button>
    </form>
  );
}
