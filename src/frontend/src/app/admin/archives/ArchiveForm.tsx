'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import type { ArchiveFormState } from './actions';

type Action = (previous: ArchiveFormState | null, form: FormData) => Promise<ArchiveFormState>;

export function ArchiveForm({ action, initial, breakdowns }: { action: Action; initial: Record<string, string>; breakdowns: { name: string; title: string }[] }) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      {errors.form ? (
        <div role="alert">
          <Callout tone="danger" title={errors.form} />
        </div>
      ) : null}
      <Fields>
        <Input label="Familles adhérentes" name="memberFamilies" inputMode="numeric" defaultValue={values.memberFamilies} error={errors.memberFamilies} autoComplete="off" maxLength={6} />
        <Input label="Cotisations, en euros" name="fees" inputMode="decimal" defaultValue={values.fees} error={errors.fees} autoComplete="off" maxLength={12} />
        <Input label="Dons, en euros" name="donations" inputMode="decimal" defaultValue={values.donations} error={errors.donations} autoComplete="off" maxLength={12} optional />
      </Fields>
      <Fields>
        {breakdowns.map(({ name, title }) => (
          <Textarea
            key={name}
            label={title}
            name={name}
            hint="Une ligne par valeur&nbsp;: «&nbsp;Libellé&nbsp;: nombre&nbsp;». Moins de 5&nbsp;: regroupé dans «&nbsp;Autres&nbsp;»."
            defaultValue={values[name]}
            error={errors[name]}
            rows={4}
            optional
          />
        ))}
      </Fields>
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer l’archive
      </Button>
    </form>
  );
}
