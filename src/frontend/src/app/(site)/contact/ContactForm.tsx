'use client';

import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import Link from 'next/link';
import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Field, controlClasses, describedBy } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import {
  GENERAL_TOPICS,
  MAX_EMAIL_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  type ContactFormState,
} from './fields';

export interface SubjectGroup {
  label: string;
  options: [value: string, label: string][];
}

interface ContactFormProps {
  action: (previous: ContactFormState | null, form: FormData) => Promise<ContactFormState>;
  /** Actions and schools; the general topics come last. */
  groups: SubjectGroup[];
  /** The subject chosen by the button that led here. */
  subject: string;
  /** When the form was shown: a robot sends it sooner than a person could. */
  startedAt: number;
}

const SUBJECT_HINT = 'Choisissez une action pour joindre directement son équipe.';

export function ContactForm({ action, groups, subject, startedAt }: ContactFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? { subject, name: '', email: '', message: '' };
  const errors = state?.errors ?? {};

  return (
    <form ref={form} action={submit} noValidate aria-labelledby="nous-ecrire" className="flex flex-col gap-6">
      <h2 id="nous-ecrire" className="text-2xl sm:text-3xl">
        Nous écrire
      </h2>
      <p className="m-0">Tous les champs sont obligatoires.</p>
      {errors.form ? (
        <div role="alert">
          <Callout tone="danger" title={errors.form} />
        </div>
      ) : null}

      <Field id="subject" label="À qui souhaitez-vous écrire&nbsp;?" hint={SUBJECT_HINT} error={errors.subject}>
        <div className="relative">
          <select
            id="subject"
            name="subject"
            defaultValue={values.subject}
            {...describedBy('subject', { hint: SUBJECT_HINT, error: errors.subject })}
            className={`${controlClasses(Boolean(errors.subject))} cursor-pointer appearance-none pr-10`}
          >
            <option value="">Choisissez un sujet</option>
            {[...groups, { label: 'Un autre sujet', options: [...GENERAL_TOPICS] }].map(({ label, options }) => (
              <optgroup key={label} label={label}>
                {options.map(([value, text]) => (
                  <option key={value} value={value}>
                    {text}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-link">
            <Icon icon={faChevronDown} className="h-3" />
          </span>
        </div>
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Input label="Votre nom" name="name" autoComplete="name" defaultValue={values.name} error={errors.name} maxLength={MAX_NAME_LENGTH} />
        <Input
          label="Votre adresse e-mail"
          name="email"
          type="email"
          autoComplete="email"
          hint="Pour vous répondre."
          defaultValue={values.email}
          error={errors.email}
          maxLength={MAX_EMAIL_LENGTH}
        />
      </div>

      <Textarea
        label="Votre message"
        name="message"
        rows={8}
        defaultValue={values.message}
        error={errors.message}
        maxLength={MAX_MESSAGE_LENGTH}
      />

      {/* Left empty by people, who never see it; filled by the robots that fill every field. */}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="website">Ne pas remplir</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <input type="hidden" name="startedAt" value={startedAt} />

      <p className="m-0 text-sm leading-normal text-muted">
        Votre nom et votre adresse e-mail servent uniquement à vous répondre. Votre message est transmis aux bénévoles
        concernés, puis supprimé 12 mois après son traitement.{' '}
        <Link href="/politique-de-confidentialite" className="underline">
          Politique de confidentialité
        </Link>
      </p>

      <div>
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? 'Envoi…' : 'Envoyer le message'}
        </Button>
      </div>
    </form>
  );
}
