'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import type { PersonFormState } from '../actions';

interface PersonFormProps {
  action: (previous: PersonFormState | null, form: FormData) => Promise<PersonFormState>;
  initial: PersonFormState['values'];
}

export function PersonForm({ action, initial }: PersonFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        <Input
          label="Prénom"
          name="firstName"
          defaultValue={values.firstName}
          error={errors.firstName}
          autoComplete="off"
          maxLength={80}
          required
        />
        <Input
          label="Nom de famille"
          name="lastName"
          defaultValue={values.lastName}
          error={errors.lastName}
          autoComplete="off"
          maxLength={80}
          required
        />
        <Input
          label="Adresse e-mail personnelle"
          name="email"
          type="email"
          defaultValue={values.email}
          error={errors.email}
          hint="Jamais publiée."
          autoComplete="off"
          maxLength={254}
          optional
        />
      </Fields>
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer
      </Button>
    </form>
  );
}
