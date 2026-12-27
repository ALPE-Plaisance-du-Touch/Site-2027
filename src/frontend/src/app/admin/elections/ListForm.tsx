'use client';

import { useActionState } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { CANDIDATE_ROLES, ELECTION_RESULTS, NAME_FORMATS, REPRESENTATIVES_SHOWN } from '@/lib/labels';
import {
  COUNT_FIELDS,
  COUNT_LABELS,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  type CandidateFormState,
  type PublicationFormState,
  type ResultsFormState,
} from './fields';

type Action<State> = (previous: State | null, form: FormData) => Promise<State>;

function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <div role="alert">
      <Callout tone="danger" title={message} />
    </div>
  ) : null;
}

export function ResultsForm({ action, initial }: { action: Action<ResultsFormState>; initial: ResultsFormState['values'] }) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <Fields>
        {COUNT_FIELDS.map((field) => (
          <Input
            key={field}
            label={COUNT_LABELS[field]}
            name={field}
            inputMode="numeric"
            defaultValue={values[field]}
            error={errors[field]}
            autoComplete="off"
            maxLength={6}
            optional
          />
        ))}
        <Input
          label="Participation, en pourcentage"
          name="turnoutPercent"
          inputMode="decimal"
          hint="Seulement si les inscrits et les votants ne sont pas connus&nbsp;: sinon le site la calcule."
          defaultValue={values.turnoutPercent}
          error={errors.turnoutPercent}
          autoComplete="off"
          maxLength={6}
          optional
        />
      </Fields>
      <Textarea label="Notes" name="notes" defaultValue={values.notes} error={errors.notes} rows={3} maxLength={MAX_NOTES_LENGTH} optional />
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer les résultats
      </Button>
    </form>
  );
}

export function PublicationForm({ action, initial }: { action: Action<PublicationFormState>; initial: PublicationFormState['values'] }) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <Fields>
        <Select
          label="Ce que montre la page de l’établissement"
          name="shown"
          options={REPRESENTATIVES_SHOWN}
          defaultValue={values.shown}
          error={errors.shown}
          hint="Les résultats ne sont pas publiés sur la page&nbsp;: annoncez-les par une actualité."
        />
        <Select label="Format des noms" name="nameFormat" options={NAME_FORMATS} defaultValue={values.nameFormat} error={errors.nameFormat} />
        <Textarea
          label="Adresses de contact de la liste"
          name="contactEmails"
          hint="Elles reçoivent les messages du formulaire de contact sur l’établissement, l’adresse générale en copie. Séparées par des points-virgules."
          defaultValue={values.contactEmails}
          error={errors.contactEmails}
          rows={2}
          optional
        />
      </Fields>
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer la publication
      </Button>
    </form>
  );
}

export function CandidateForm({
  action,
  initial,
  submitLabel,
  idPrefix,
  people,
  mayAppointHead = false,
}: {
  action: Action<CandidateFormState>;
  initial: CandidateFormState['values'];
  submitLabel: string;
  /** Several forms share the page: their fields need ids of their own. */
  idPrefix: string;
  /** The people the candidate may be, for the bureau; absent, the link is left as it is. */
  people?: [string, string][];
  /** The bureau only names a head of list: that right opens the school's messages. */
  mayAppointHead?: boolean;
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const id = (name: string) => `${idPrefix}-${name}`;
  const roles = mayAppointHead || initial.role === 'HEAD_OF_LIST' ? CANDIDATE_ROLES : [...CANDIDATE_ROLES].filter(([role]) => role !== 'HEAD_OF_LIST');
  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      <FormError message={errors.form} />
      <Fields>
        <Input label="Prénom" id={id('firstName')} name="firstName" defaultValue={values.firstName} error={errors.firstName} autoComplete="off" maxLength={MAX_NAME_LENGTH} />
        <Input label="Nom" id={id('lastName')} name="lastName" defaultValue={values.lastName} error={errors.lastName} autoComplete="off" maxLength={MAX_NAME_LENGTH} />
        <Select label="Rôle" id={id('role')} name="role" options={roles} defaultValue={values.role} error={errors.role} />
        <Select
          label="Résultat"
          id={id('result')}
          name="result"
          placeholder="Pas encore connu"
          options={ELECTION_RESULTS}
          defaultValue={values.result}
          error={errors.result}
          optional
        />
        {people ? (
          <Select
            label="Personne de la gestion"
            id={id('guardianId')}
            name="guardianId"
            placeholder="Aucune"
            hint="Les fiches de même nom. Liée, la cotisation de sa famille se lit ici&nbsp;; tête de liste, elle ouvre cette liste à son compte."
            options={people}
            defaultValue={values.guardianId}
            error={errors.guardianId}
            optional
          />
        ) : null}
      </Fields>
      <Textarea label="Notes" id={id('notes')} name="notes" defaultValue={values.notes} error={errors.notes} rows={2} maxLength={MAX_NOTES_LENGTH} optional />
      <Button type="submit" variant="outline" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
