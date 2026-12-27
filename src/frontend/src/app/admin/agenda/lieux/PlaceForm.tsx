'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import type { PlaceFormState } from '../actions';

interface PlaceFormProps {
  action: (previous: PlaceFormState | null, form: FormData) => Promise<PlaceFormState>;
  initial: PlaceFormState['values'];
  submitLabel: string;
}

export function PlaceForm({ action, initial, submitLabel }: PlaceFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        <Input label="Nom" name="name" hint="Exemple&nbsp;: Espace Monestié" defaultValue={values.name} error={errors.name} maxLength={120} autoComplete="off" required />
        <Textarea label="Adresse" name="postalAddress" defaultValue={values.postalAddress} error={errors.postalAddress} maxLength={300} rows={2} required />
      </Fields>
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
