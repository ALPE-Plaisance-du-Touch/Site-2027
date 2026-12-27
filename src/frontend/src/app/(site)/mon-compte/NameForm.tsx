'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { renameMyself } from './actions';

export function NameForm({ name }: { name: string }) {
  const [state, submit, isPending] = useActionState(renameMyself, null);
  const form = useFocusOnError(state);
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Input
        label="Nom affiché"
        name="name"
        defaultValue={state?.name ?? name}
        error={state?.error}
        hint="Celui que voient les autres personnes qui gèrent le site."
        autoComplete="name"
        maxLength={120}
        required
      />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer mon nom
      </Button>
    </form>
  );
}
