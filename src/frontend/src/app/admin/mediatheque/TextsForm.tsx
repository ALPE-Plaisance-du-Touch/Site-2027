'use client';

import { useActionState } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import type { MediaKind } from '@/lib/api-types';
import type { TextsState } from './actions';
import { MAX_ALT_TEXT_LENGTH, MAX_CAPTION_LENGTH, MAX_CREDIT_LENGTH, MAX_TRANSCRIPT_LENGTH } from './limits';

interface TextsFormProps {
  action: (previous: TextsState | null, form: FormData) => Promise<TextsState>;
  initial: TextsState['values'];
  kind: MediaKind;
}

/** Alt text or transcript, caption, credit and consent of one file. */
export function TextsForm({ action, initial, kind }: TextsFormProps) {
  const [state, submit, isPending] = useActionState(action, null);
  const form = useFocusOnError(state);
  const values = state?.values ?? initial;
  const errors = state?.errors ?? {};

  return (
    <form ref={form} action={submit} noValidate className="flex flex-col gap-5">
      {kind === 'IMAGE' ? (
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
      {kind === 'AUDIO' ? (
        <Textarea
          label="Transcription"
          name="transcript"
          hint="Ce qui est dit, et par qui, pour qui ne peut pas l’entendre&nbsp;; pour une musique, sa description. Requise pour publier un contenu qui propose l’enregistrement."
          defaultValue={values.transcript}
          error={errors.transcript}
          maxLength={MAX_TRANSCRIPT_LENGTH}
          rows={8}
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
        hint="Qui a pris la photo, fait le document ou l’enregistrement."
        defaultValue={values.credit}
        error={errors.credit}
        maxLength={MAX_CREDIT_LENGTH}
        autoComplete="off"
        optional
      />
      <Checkbox
        id="peopleConsent"
        name="peopleConsent"
        label={kind === 'AUDIO' ? 'Les personnes que l’on entend ont donné leur accord' : 'Les personnes reconnaissables ont donné leur accord'}
        hint={kind === 'AUDIO' ? 'À cocher aussi quand personne ne parle.' : 'À cocher aussi quand personne n’est reconnaissable.'}
        defaultChecked={values.peopleConsent}
      />
      {errors.form ? <Callout tone="danger" title={errors.form} /> : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        Enregistrer
      </Button>
    </form>
  );
}
