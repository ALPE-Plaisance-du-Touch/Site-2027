'use client';

import { useActionState } from 'react';
import { Fields, WIDE } from '@/components/admin/Fields';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { BODIES, FUNCTIONS } from '@/lib/labels';
import type { MandateFormState } from './actions';

interface MandateFormProps {
  action: (previous: MandateFormState | null, form: FormData) => Promise<MandateFormState>;
  /** The stored values. Absent at creation, where the person is chosen or created. */
  initial?: MandateFormState['values'];
  /** The people already known, as [id, name]. Only at creation. */
  people?: [string, string][];
  /** Active schools, as [id, name]. */
  schools: [string, string][];
  /** The images of the library, as [id, name]; absent for whoever cannot read the library. */
  images?: [string, string][] | undefined;
  submitLabel: string;
}

const SECTION = 'm-0 flex min-w-0 flex-col gap-5 border-0 p-0';
const LEGEND = 'mb-5 p-0 font-heading text-lg font-bold text-strong';

export function MandateForm({ action, initial, people, schools, images, submitLabel }: MandateFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};
  const text = (name: keyof MandateFormState['values']) => ({
    name,
    defaultValue: values?.[name],
    error: errors[name],
    autoComplete: 'off',
  });

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-8">
      {people ? (
        <fieldset className={SECTION}>
          <legend className={LEGEND}>Personne</legend>
          <Fields>
            <Select
              // React puts a list back to its first value after a submission, unless it is a new one.
              key={`person-${values?.guardianId}`}
              label="Personne déjà connue"
              name="guardianId"
              placeholder="Une nouvelle personne, saisie ci-dessous"
              options={people}
              defaultValue={values?.guardianId ?? ''}
              error={errors.guardianId}
              hint="Choisissez-la si elle a déjà eu un mandat. Sinon, laissez ce choix et saisissez-la."
            />
            <Input
              label="Prénom"
              hint="Pour une nouvelle personne."
              {...text('firstName')}
              maxLength={80}
            />
            <Input
              label="Nom de famille"
              hint="Pour une nouvelle personne."
              {...text('lastName')}
              maxLength={80}
            />
            <Input
              label="Adresse e-mail personnelle"
              type="email"
              hint="Pour une nouvelle personne. Elle n’est jamais publiée."
              {...text('email')}
              maxLength={254}
              optional
            />
          </Fields>
        </fieldset>
      ) : null}

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Mandat</legend>
        <Fields>
          <Select
            key={`function-${values?.function}`}
            label="Fonction"
            name="function"
            placeholder="Choisissez une fonction"
            options={FUNCTIONS}
            defaultValue={values?.function ?? ''}
            error={errors.function}
            required
          />
          <Select
            key={`body-${values?.body}`}
            label="Instance"
            name="body"
            placeholder="Choisissez une instance"
            options={BODIES}
            defaultValue={values?.body ?? ''}
            error={errors.body}
            hint="Un mandat du bureau ouvre les écrans de gestion à la personne, si son compte est lié à sa fiche."
            required
          />
          <Select
            key={`school-${values?.schoolId}`}
            label="Établissement"
            name="schoolId"
            placeholder="Aucun"
            options={schools}
            defaultValue={values?.schoolId ?? ''}
            error={errors.schoolId}
            hint="Pour une vice-présidence seulement."
            optional
          />
          <Input
            label="Adresse de fonction"
            type="email"
            hint="L’adresse de l’association pour cette fonction, pas celle de la personne."
            {...text('functionEmail')}
            maxLength={254}
            optional
          />
          {images ? (
            <Select
              key={`photo-${values?.photoId}`}
              label="Photo"
              name="photoId"
              placeholder="Aucune"
              hint="Une image de la médiathèque. La page «&nbsp;L’équipe&nbsp;» ne la montre qu’avec l’accord ci-dessous&nbsp;; sans photo, elle affiche l’initiale du prénom."
              options={images}
              defaultValue={values?.photoId ?? ''}
              error={errors.photoId}
              optional
            />
          ) : (
            <p className="m-0 text-sm text-muted">
              La photo se choisit dans la médiathèque, ouverte aux éditeurs&nbsp;: demandez-leur de la
              choisir.
            </p>
          )}
          <div className={WIDE}>
            <Checkbox
              key={`consent-${values?.displayConsent}`}
              id="displayConsent"
              name="displayConsent"
              label="La personne accepte que son nom apparaisse sur le site"
              hint="Sans cet accord, elle garde ses droits, mais la page «&nbsp;L’équipe&nbsp;» ne la nomme pas. Il est demandé chaque année."
              defaultChecked={values?.displayConsent === 'on'}
            />
          </div>
          <div className={WIDE}>
            <Textarea
              label="Notes internes"
              hint="Visibles du bureau seulement. N’y écrivez rien que la personne ne pourrait pas lire."
              {...text('notes')}
              maxLength={2000}
              optional
            />
          </div>
        </Fields>
      </fieldset>

      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {submitLabel}
      </Button>
    </form>
  );
}
