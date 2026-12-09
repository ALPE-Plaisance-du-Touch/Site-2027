'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { SCHOOL_TYPES } from '@/lib/labels';
import type { SchoolFormState } from './actions';

interface SchoolFormProps {
  action: (previous: SchoolFormState | null, form: FormData) => Promise<SchoolFormState>;
  /** The stored values. Absent at creation, where the type must remain a choice. */
  initial?: SchoolFormState['values'];
  /** The middle and high schools one may be attached to, as [id, label]. */
  attachments: [string, string][];
  submitLabel: string;
}

const SECTION = 'flex flex-col gap-5 border-0 p-0 m-0 min-w-0';
const LEGEND = 'mb-5 p-0 font-heading text-lg font-bold text-strong';

export function SchoolForm({ action, initial, attachments, submitLabel }: SchoolFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  // Every field but the type and the attachment is plain text.
  const text = (name: keyof SchoolFormState['values']) => ({
    name,
    defaultValue: values?.[name],
    error: errors[name],
    autoComplete: 'off',
  });

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-8">
      <fieldset className={SECTION}>
        <legend className={LEGEND}>Identité</legend>
        <Input
          label="Nom court"
          hint="Pour les menus et les listes."
          {...text('shortName')}
          maxLength={160}
          required
        />
        <Input
          label="Nom complet"
          hint="Le titre de sa page publique."
          {...text('fullName')}
          maxLength={160}
          required
        />
        <Input
          label="Adresse de la page"
          hint="La fin de l’adresse de sa page publique. Laissez vide pour la déduire du nom court. La changer casse les liens déjà partagés."
          {...text('slug')}
          maxLength={160}
          optional
        />
        <Select
          // React puts a list back to its first value after a submission, unless it is a new one.
          key={`type-${values?.type}`}
          label="Type"
          name="type"
          placeholder="Choisissez un type"
          options={SCHOOL_TYPES}
          defaultValue={values?.type ?? ''}
          error={errors.type}
          hint="Une école primaire regroupe maternelle et élémentaire."
          required
        />
        <Input label="Commune" {...text('town')} maxLength={200} required />
        <Select
          key={`attachment-${values?.attachedToId}`}
          label="Établissement de rattachement"
          name="attachedToId"
          placeholder="Aucun"
          options={attachments}
          defaultValue={values?.attachedToId ?? ''}
          error={errors.attachedToId}
          hint="Le collège d’une école, ou le lycée d’un collège."
          optional
        />
        <Input
          label="Libellé HelloAsso"
          hint="La réponse exacte des familles dans le formulaire d’adhésion. Les adhésions sont rattachées à l’établissement par ce texte : le changer arrête ce rapprochement."
          {...text('helloAssoLabel')}
          maxLength={200}
          optional
        />
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Informations publiques</legend>
        <p className="m-0 text-sm text-muted">
          Elles seront affichées sur la page publique de l’établissement.
        </p>
        <Input
          label="Direction"
          hint="Nom de la directrice, du directeur ou du principal."
          {...text('headName')}
          maxLength={200}
          optional
        />
        <Textarea label="Adresse postale" {...text('postalAddress')} maxLength={500} optional />
        <Input label="Téléphone" type="tel" {...text('phone')} maxLength={30} optional />
        <Input label="Adresse e-mail" type="email" {...text('email')} maxLength={254} optional />
        <Input label="Site web" type="url" {...text('website')} maxLength={200} optional />
        <Textarea label="Horaires" {...text('hours')} maxLength={500} optional />
        <Input
          label="Effectifs"
          hint="Exemple : 5 classes, 120 élèves."
          {...text('size')}
          maxLength={200}
          optional
        />
      </fieldset>

      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
