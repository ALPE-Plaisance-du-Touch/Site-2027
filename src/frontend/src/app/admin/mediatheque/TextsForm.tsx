'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import type { TextsState } from './actions';
import { MAX_ALT_TEXT_LENGTH, MAX_CAPTION_LENGTH, MAX_CREDIT_LENGTH } from './limits';

interface TextsFormProps {
  action: (previous: TextsState | null, form: FormData) => Promise<TextsState>;
  initial: TextsState['values'];
  isImage: boolean;
}

/** Alt text, caption, credit and consent of one file. */
export function TextsForm({ action, initial, isImage }: TextsFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      {isImage ? (
        <Textarea
          label="Texte alternatif"
          name="altText"
          hint="Ce que montre l’image, pour qui ne la voit pas. Requis pour publier un contenu qui la montre, sauf si elle y est décorative."
          defaultValue={values.altText}
          error={errors.altText}
          maxLength={MAX_ALT_TEXT_LENGTH}
          rows={2}
        />
      ) : null}
      <Textarea
        label="Légende"
        name="caption"
        defaultValue={values.caption}
        error={errors.caption}
        maxLength={MAX_CAPTION_LENGTH}
        rows={2}
        optional
      />
      <Input
        label="Crédit"
        name="credit"
        hint="Qui a pris la photo ou fait le document."
        defaultValue={values.credit}
        error={errors.credit}
        maxLength={MAX_CREDIT_LENGTH}
        autoComplete="off"
        optional
      />
      <Checkbox
        id="peopleConsent"
        name="peopleConsent"
        label="Les personnes reconnaissables ont donné leur accord"
        hint="À cocher aussi quand personne n’est reconnaissable."
        defaultChecked={values.peopleConsent}
      />
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer
      </Button>
    </form>
  );
}
