'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { CAREERS_FORUM, SCHOOL_LEVELS } from '@/lib/labels';
import {
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_TEXT_LENGTH,
  type ChildFormState,
  type FamilyFormState,
  type NewFamilyFormState,
  type ParentFormState,
} from './fields';

type Action<State> = (previous: State | null, form: FormData) => Promise<State>;

function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <div role="alert">
      <Callout tone="danger" title={message} />
    </div>
  ) : null;
}

function FamilyFields({ values, errors }: Pick<FamilyFormState, 'values' | 'errors'>) {
  return (
    <>
      <Input
        label="Nom du foyer"
        name="name"
        hint="En général le nom du parent 1."
        defaultValue={values.name}
        error={errors.name}
        autoComplete="off"
        maxLength={MAX_NAME_LENGTH}
      />
      <Textarea
        label="Notes internes"
        name="notes"
        hint="Jamais montrées à la famille."
        defaultValue={values.notes}
        error={errors.notes}
        rows={3}
        maxLength={MAX_NOTES_LENGTH}
        optional
      />
    </>
  );
}

function ParentFields({ values, errors, idPrefix }: Pick<ParentFormState, 'values' | 'errors'> & { idPrefix: string }) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Prénom" id={id('firstName')} name="firstName" defaultValue={values.firstName} error={errors.firstName} autoComplete="off" maxLength={MAX_NAME_LENGTH} />
        <Input label="Nom de famille" id={id('lastName')} name="lastName" defaultValue={values.lastName} error={errors.lastName} autoComplete="off" maxLength={MAX_NAME_LENGTH} />
      </div>
      <Input
        label="Adresse e-mail"
        id={id('email')} name="email"
        type="email"
        defaultValue={values.email}
        error={errors.email}
        autoComplete="off"
        maxLength={MAX_EMAIL_LENGTH}
        optional
      />
      <Input
        label="Téléphone"
        id={id('phone')} name="phone"
        type="tel"
        hint="Sert aux groupes WhatsApp de l’association. Exemple&nbsp;: 06 12 34 56 78"
        defaultValue={values.phone}
        error={errors.phone}
        autoComplete="off"
        maxLength={MAX_PHONE_LENGTH}
        optional
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Métier"
          id={id('occupation')} name="occupation"
          hint="Pour le forum des métiers."
          defaultValue={values.occupation}
          error={errors.occupation}
          autoComplete="off"
          maxLength={MAX_TEXT_LENGTH}
          optional
        />
        <Select
          label="Forum des métiers"
          id={id('careersForum')} name="careersForum"
          placeholder="Pas de suivi"
          options={CAREERS_FORUM}
          defaultValue={values.careersForum}
          error={errors.careersForum}
          optional
        />
      </div>
    </>
  );
}

export function NewFamilyForm({ action, initial }: { action: Action<NewFamilyFormState>; initial: NewFamilyFormState['values'] }) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
        <legend className="mb-5 p-0 font-heading text-lg font-bold text-strong">Parent 1</legend>
        <ParentFields values={values} errors={errors} idPrefix="parent" />
      </fieldset>
      <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
        <legend className="mb-5 p-0 font-heading text-lg font-bold text-strong">Foyer</legend>
        <FamilyFields values={values} errors={errors} />
      </fieldset>
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Créer la famille
      </Button>
    </form>
  );
}

export function FamilyForm({ action, initial }: { action: Action<FamilyFormState>; initial: FamilyFormState['values'] }) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={state?.errors.form} />
      <FamilyFields values={state?.values ?? initial} errors={state?.errors ?? {}} />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer la famille
      </Button>
    </form>
  );
}

export function ParentForm({
  action,
  initial,
  submitLabel,
  idPrefix,
}: {
  action: Action<ParentFormState>;
  initial: ParentFormState['values'];
  submitLabel: string;
  /** Several forms share the page: their fields need ids of their own. */
  idPrefix: string;
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={state?.errors.form} />
      <ParentFields values={state?.values ?? initial} errors={state?.errors ?? {}} idPrefix={idPrefix} />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}

export function ChildForm({
  action,
  initial,
  schools,
  otherValue,
  submitLabel,
  idPrefix,
}: {
  action: Action<ChildFormState>;
  initial: ChildFormState['values'];
  schools: [string, string][];
  otherValue: string;
  submitLabel: string;
  /** Several forms share the page: their fields need ids of their own. */
  idPrefix: string;
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          id={`${idPrefix}-school`}
          label="Établissement"
          name="school"
          placeholder="Choisissez"
          options={[...schools, [otherValue, 'Autre établissement']]}
          defaultValue={values.school}
          error={errors.school}
        />
        <Select
          id={`${idPrefix}-level`}
          label="Niveau"
          name="level"
          placeholder="Non précisé"
          options={SCHOOL_LEVELS}
          defaultValue={values.level}
          error={errors.level}
          optional
        />
      </div>
      <Input
        id={`${idPrefix}-other`}
        label="Autre établissement"
        name="otherSchool"
        hint="Seulement s’il n’est pas dans la liste&nbsp;: son nom et sa commune."
        defaultValue={values.otherSchool}
        error={errors.otherSchool}
        autoComplete="off"
        maxLength={MAX_TEXT_LENGTH}
        optional
      />
      <Button type="submit" variant="outline" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
