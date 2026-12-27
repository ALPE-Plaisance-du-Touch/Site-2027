'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import type { RedirectFormState } from './actions';

interface RedirectFormProps {
  action: (previous: RedirectFormState | null, form: FormData) => Promise<RedirectFormState>;
  initial: RedirectFormState['values'];
  submitLabel: string;
  /** The confirmation step of an existing redirect. */
  deleteHref?: string;
}

const TYPES = [
  ['true', 'Permanente (301)', 'L’ancienne adresse ne reviendra pas\u00a0: les moteurs de recherche retiennent la nouvelle.'],
  ['false', 'Temporaire (302)', 'Pour un temps seulement\u00a0: les moteurs de recherche gardent l’ancienne.'],
] as const;

export function RedirectForm({ action, initial, submitLabel, deleteHref }: RedirectFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        <Input
          label="Ancienne adresse"
          name="source"
          hint="Le chemin, avec ou sans le nom du site. Exemple&nbsp;: /lassociation/lequipe-alpe/"
          defaultValue={values.source}
          error={errors.source}
          maxLength={2000}
          autoComplete="off"
          spellCheck={false}
          required
        />
        <Input
          label="Destination"
          name="target"
          hint="Un chemin du site, comme /association/equipe, ou une adresse en https://"
          defaultValue={values.target}
          error={errors.target}
          maxLength={2000}
          autoComplete="off"
          spellCheck={false}
          required
        />
      </Fields>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-bold text-strong">Type</legend>
        {TYPES.map(([value, label, hint]) => (
          <div key={value} className="flex items-start gap-3">
            <input
              type="radio"
              id={`permanent-${value}`}
              name="permanent"
              value={value}
              defaultChecked={(values.permanent || 'true') === value}
              aria-describedby={`permanent-${value}-hint`}
              className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-primary"
            />
            <div>
              <label htmlFor={`permanent-${value}`} className="cursor-pointer font-semibold text-strong">
                {label}
              </label>
              <p id={`permanent-${value}-hint`} className="m-0 text-sm text-muted">
                {hint}
              </p>
            </div>
          </div>
        ))}
      </fieldset>
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={isPending}>
          {submitLabel}
        </Button>
        {deleteHref ? (
          <Link href={deleteHref} className={buttonClasses({ variant: 'outline', size: 'lg' })}>
            Supprimer
          </Link>
        ) : null}
      </div>
    </form>
  );
}
