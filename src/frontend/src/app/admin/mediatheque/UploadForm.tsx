'use client';

import { useActionState, useState, type FormEvent } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Field, describedBy } from '@/components/ui/Field';
import { uploadFiles, type UploadState } from './actions';
import { ACCEPTED_TYPES, MAX_FILES, MAX_FILE_BYTES, MAX_SEND_BYTES, formatSize } from './limits';

const ID = 'fichiers';
const HINT = `Images (JPEG, PNG, WebP, GIF, AVIF, TIFF), documents (PDF, Word, Excel, PowerPoint, LibreOffice) et enregistrements sonores (MP3, M4A, Ogg, WAV)\u00a0: ${formatSize(MAX_FILE_BYTES)} au plus chacun, ${MAX_FILES} fichiers et ${formatSize(MAX_SEND_BYTES)} au plus par envoi. Les images perdent leurs métadonnées (lieu, appareil), et une image animée son mouvement\u00a0; les documents et les enregistrements gardent les leurs, comme leur auteur.`;

/** A form of its own, which works without JavaScript. Each file is added or refused on its own. */
/** `list` holds the filters of the list, to come back to once the files are added. */
export function UploadForm({ list }: { list: string }) {
  const [state, submit, isPending] = useActionState<UploadState | null, FormData>(uploadFiles, null);
  // Said before sending: beyond its limit, the site refuses the whole sending at once.
  const [tooMuch, setTooMuch] = useState<string | null>(null);
  const error = tooMuch ?? state?.error;
  const form = useFocusOnError(error ? { error } : null);

  function check(event: FormEvent<HTMLFormElement>) {
    const files = [...((event.currentTarget.elements.namedItem(ID) as HTMLInputElement).files ?? [])];
    const total = files.reduce((sum, { size }) => sum + size, 0);
    const problem =
      files.length > MAX_FILES
        ? `Choisissez ${MAX_FILES} fichiers au plus à la fois.`
        : total > MAX_SEND_BYTES
          ? `Ces fichiers pèsent ${formatSize(total)} ensemble\u00a0: envoyez-les en plusieurs fois.`
          : null;
    setTooMuch(problem);
    if (problem) event.preventDefault();
  }

  return (
    <form ref={form} action={submit} onSubmit={check} className="flex flex-col gap-4">
      <input type="hidden" name="liste" value={list} />
      <Field id={ID} label="Fichiers à ajouter" hint={HINT} error={error}>
        <input
          id={ID}
          name={ID}
          type="file"
          multiple
          accept={ACCEPTED_TYPES}
          {...describedBy(ID, { hint: HINT, error })}
          className="w-full max-w-full text-base text-body file:mr-4 file:min-h-control-md file:cursor-pointer file:rounded-pill file:border-2 file:border-primary file:bg-white file:px-6 file:font-bold file:text-link"
        />
      </Field>
      {state && state.added.length > 0 ? (
        <Callout tone="success" title={`${state.added.length > 1 ? 'Fichiers ajoutés' : 'Fichier ajouté'}\u00a0: ${state.added.join(', ')}`} />
      ) : null}
      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {isPending ? 'Envoi en cours…' : 'Ajouter les fichiers'}
      </Button>
    </form>
  );
}
