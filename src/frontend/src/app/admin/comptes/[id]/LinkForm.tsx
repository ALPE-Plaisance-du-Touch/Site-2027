'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import type { LinkFormState } from '../actions';

interface LinkFormProps {
  action: (previous: LinkFormState | null, form: FormData) => Promise<LinkFormState>;
  guardianId: string;
  /** The people known to the association, as [id, name]. */
  people: [string, string][];
}

export function LinkForm({ action, guardianId, people }: LinkFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const chosen = state?.guardianId ?? guardianId;

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Select
        key={chosen}
        label="Personne liée"
        name="guardianId"
        placeholder="Aucune"
        options={people}
        defaultValue={chosen}
        error={state?.error}
        hint="Si cette personne a un mandat du bureau en cours, le compte ouvre les écrans de gestion (années scolaires, équipe et mandats), quel que soit son rôle. Le changement vaut dès la page suivante."
        optional
      />
      <Button type="submit" variant="outline" size="lg" disabled={isPending} className="self-start">
        Enregistrer le lien
      </Button>
    </form>
  );
}
