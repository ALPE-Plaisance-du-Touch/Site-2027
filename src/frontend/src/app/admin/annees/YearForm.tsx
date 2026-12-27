'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import type { YearFormState } from './actions';

interface YearFormProps {
  action: (previous: YearFormState | null, form: FormData) => Promise<YearFormState>;
  /** The stored values. Absent at creation, the only moment the year itself is typed. */
  initial?: YearFormState['values'];
  submitLabel: string;
}

export function YearForm({ action, initial, submitLabel }: YearFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        {initial ? null : (
          <Input
            label="Année de la rentrée"
            name="firstYear"
            inputMode="numeric"
            defaultValue={values?.firstYear}
            error={errors.firstYear}
            hint="2027 pour l’année 2027-2028. Elle ne pourra plus être changée."
            autoComplete="off"
            maxLength={4}
            required
          />
        )}
        <Input
          label="Cotisation d’une famille, en euros"
          name="fee"
          inputMode="decimal"
          defaultValue={values?.fee}
          error={errors.fee}
          hint="Exemple&nbsp;: 10 ou 10,50. Laissez vide tant qu’elle n’est pas votée."
          autoComplete="off"
          maxLength={12}
          optional
        />
        <Input
          label="Campagne HelloAsso"
          name="campaign"
          defaultValue={values?.campaign}
          error={errors.campaign}
          hint="La fin de l’adresse du formulaire d’adhésion, ou l’adresse entière. Les paiements y sont rattachés à cette année."
          autoComplete="off"
          maxLength={300}
          optional
        />
      </Fields>
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
