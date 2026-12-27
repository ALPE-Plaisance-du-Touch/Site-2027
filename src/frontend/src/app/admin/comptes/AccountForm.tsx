'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { ROLES } from '@/lib/labels';
import type { AccountFormState } from './actions';

interface AccountFormProps {
  action: (previous: AccountFormState | null, form: FormData) => Promise<AccountFormState>;
  /** The stored values. Absent at creation, where the role must remain a choice. */
  initial?: AccountFormState['values'];
  submitLabel: string;
}

export function AccountForm({ action, initial, submitLabel }: AccountFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};

  return (
    // The server checks everything and explains it in French, next to the field.
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        <Input
          label="Nom"
          name="name"
          defaultValue={values?.name}
          error={errors.name}
          autoComplete="off"
          maxLength={120}
          required
        />
        <Input
          label="Adresse e-mail"
          name="email"
          type="email"
          defaultValue={values?.email}
          error={errors.email}
          hint={
            initial
              ? 'Changer l’adresse déconnecte la personne, délie son compte Google et révoque ses jetons d’API.'
              : 'La personne se connectera avec cette adresse, sans mot de passe.'
          }
          autoComplete="off"
          maxLength={254}
          required
        />
        <Select
          // React puts a list back to its first value after a submission, unless it is a new one.
          key={values?.role}
          label="Rôle"
          name="role"
          placeholder="Choisissez un rôle"
          options={ROLES}
          defaultValue={values?.role ?? ''}
          error={errors.role}
          hint="Lecteur&nbsp;: aucun accès à l’administration. Éditeur&nbsp;: le contenu du site. Admin technique&nbsp;: tout, dont les comptes."
          required
        />
      </Fields>
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
