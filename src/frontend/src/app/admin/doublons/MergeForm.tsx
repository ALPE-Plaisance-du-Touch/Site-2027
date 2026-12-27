'use client';

import { useActionState, useSyncExternalStore, type ReactNode } from 'react';
import { Fields } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { CAREERS_FORUM, labelOf } from '@/lib/labels';
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH, MAX_PHONE_LENGTH, MAX_TEXT_LENGTH } from '../familles/fields';
import type { MergeField, MergeFormState } from './fields';

const neverChanges = () => () => {};

/** The values of the records when they differ. Without JavaScript, they are there to copy. */
function Choices({ field, values, labels }: { field: MergeField; values: string[] | undefined; labels?: Map<string, string> }) {
  const canFill = useSyncExternalStore(neverChanges, () => true, () => false);
  if (!values || values.length < 2) return null;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="m-0 font-semibold text-strong">Les fiches diffèrent&nbsp;:</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {values.map((value) => {
          const label = labels ? labelOf(labels, value) : value;
          return (
            <li key={value} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 wrap-anywhere">{label}</span>
              {canFill ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={({ currentTarget }) => {
                    const control = currentTarget.form?.elements.namedItem(field);
                    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) return;
                    control.value = value;
                    control.focus();
                  }}
                >
                  Utiliser<span className="sr-only"> {label}</span>
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const GROUP = 'm-0 flex min-w-0 flex-col gap-5 border-0 p-0';
const LEGEND = 'mb-5 p-0 font-heading text-lg font-bold text-strong';
const FIELD = 'flex min-w-0 flex-col gap-2';

/** The final record, open to corrections. What follows it (children, memberships) comes as children. */
export function MergeForm({
  action,
  initial,
  choices,
  hasFamily,
  isIdentityLocked,
  children,
}: {
  action: (previous: MergeFormState | null, form: FormData) => Promise<MergeFormState>;
  initial: MergeFormState['values'];
  choices: Partial<Record<MergeField, string[]>>;
  hasFamily: boolean;
  isIdentityLocked: boolean;
  children: ReactNode;
}) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const text = (name: MergeField) => ({ name, defaultValue: values[name], error: errors[name], autoComplete: 'off' });
  const identity = (name: MergeField) => ({ ...text(name), readOnly: isIdentityLocked });
  const identityChoices = (name: MergeField) => (isIdentityLocked ? null : <Choices field={name} values={choices[name]} />);

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-8">
      {errors.form ? (
        <div role="alert">
          <Callout tone="danger" title={errors.form} />
        </div>
      ) : null}
      <fieldset className={GROUP}>
        <legend className={LEGEND}>Personne</legend>
        {isIdentityLocked ? (
          <Callout tone="info" title="Cette personne est liée à un compte">
            Seul un admin technique peut corriger son nom ou son adresse e-mail.
          </Callout>
        ) : null}
        <Fields>
          <div className={FIELD}>
            <Input label="Prénom" {...identity('firstName')} maxLength={MAX_NAME_LENGTH} />
            {identityChoices('firstName')}
          </div>
          <div className={FIELD}>
            <Input label="Nom de famille" {...identity('lastName')} maxLength={MAX_NAME_LENGTH} />
            {identityChoices('lastName')}
          </div>
          <div className={FIELD}>
            <Input label="Adresse e-mail" type="email" {...identity('email')} maxLength={MAX_EMAIL_LENGTH} optional />
            {identityChoices('email')}
          </div>
          <div className={FIELD}>
            <Input label="Téléphone" type="tel" {...text('phone')} maxLength={MAX_PHONE_LENGTH} optional />
            <Choices field="phone" values={choices.phone} />
          </div>
          <div className={FIELD}>
            <Input label="Métier" {...text('occupation')} maxLength={MAX_TEXT_LENGTH} optional />
            <Choices field="occupation" values={choices.occupation} />
          </div>
          <div className={FIELD}>
            <Select
              label="Forum des métiers"
              name="careersForum"
              placeholder="Pas de suivi"
              options={CAREERS_FORUM}
              defaultValue={values.careersForum}
              error={errors.careersForum}
              optional
            />
            <Choices field="careersForum" values={choices.careersForum} labels={CAREERS_FORUM} />
          </div>
        </Fields>
      </fieldset>
      {hasFamily ? (
        <fieldset className={GROUP}>
          <legend className={LEGEND}>Famille</legend>
          <div className={FIELD}>
            <Input label="Nom du foyer" {...text('familyName')} maxLength={MAX_NAME_LENGTH} />
            <Choices field="familyName" values={choices.familyName} />
          </div>
          <Textarea
            label="Notes internes"
            {...text('familyNotes')}
            hint="Jamais montrées à la famille. Celles des familles réunies sont mises à la suite."
            rows={4}
            maxLength={MAX_NOTES_LENGTH}
            optional
          />
        </fieldset>
      ) : null}
      {children}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Fusionner les fiches
      </Button>
    </form>
  );
}
