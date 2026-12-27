'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { FieldError } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { formatDay } from '@/lib/dates';
import { SCOPES } from '@/lib/labels';
import { createToken } from '../actions';
import { LIFETIMES } from '../lifetimes';
import { CopyButton } from './CopyButton';

export function TokenForm() {
  const [state, submit, isPending] = useActionState(createToken, null);
  const form = useFocusOnError(state);

  if (state?.created) {
    return (
      <div className="flex flex-col gap-5">
        <Callout tone="success" title={`Jeton «\u00a0${state.label}\u00a0» créé`}>
          Copiez-le maintenant&nbsp;: il ne sera plus jamais affiché. Il fonctionne jusqu’au{' '}
          {formatDay(state.expiresAt)}.
        </Callout>
        <Input
          label="Jeton créé"
          name="secret"
          value={state.secret}
          readOnly
          // The form is gone: the focus moves to what replaced it, and the hint is read out.
          autoFocus
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          hint="Copiez-le maintenant, puis gardez-le comme un mot de passe&nbsp;: il donne accès au site."
        />
        <div className="flex flex-wrap gap-3">
          <CopyButton text={state.secret} />
          <Link href="/admin/jetons" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
            Revenir à la liste
          </Link>
        </div>
      </div>
    );
  }

  const values = state?.values;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <Fields>
        <Input
          label="Nom du jeton"
          name="label"
          defaultValue={values?.label}
          error={errors.label}
          hint="Dites à quoi il sert, sans nom de personne."
          autoComplete="off"
          maxLength={80}
          required
        />
      </Fields>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
        <legend className="pb-2 text-sm font-bold text-strong">Ce que le jeton peut faire</legend>
        <div className="grid gap-3 @fields-2:grid-cols-2 @fields-3:grid-cols-3">
          {Array.from(SCOPES, ([scope, label]) => (
            <Checkbox
              key={scope}
              id={`scope-${scope.replace(':', '-')}`}
              name="scopes"
              value={scope}
              label={label}
              defaultChecked={values?.scopes.includes(scope)}
              aria-invalid={errors.scopes ? true : undefined}
              aria-describedby={errors.scopes ? 'scopes-error' : undefined}
            />
          ))}
        </div>
        {errors.scopes ? <FieldError id="scopes">{errors.scopes}</FieldError> : null}
      </fieldset>
      <Fields>
        <Select
          key={values?.lifetime}
          label="Durée"
          name="lifetime"
          placeholder="Choisissez une durée"
          options={LIFETIMES}
          defaultValue={values?.lifetime ?? ''}
          error={errors.lifetime}
          hint="Choisissez la plus courte qui convient."
          required
        />
      </Fields>
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Créer le jeton
      </Button>
    </form>
  );
}
