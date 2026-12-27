'use client';

import { useActionState } from 'react';
import { PersonBubble } from '@/components/site/PersonBubble';
import { Button } from '@/components/ui/Button';
import { Field, describedBy } from '@/components/ui/Field';
import type { PublicFile } from '@/lib/public-types';
import { ACCEPTED_IMAGES, type PhotoFormState } from './photo-form';
import { useFocusOnError } from './useFocusOnError';

const ID = 'photo';
const HINT = 'Une image JPEG, PNG, WebP, GIF, AVIF ou TIFF, de 10\u00a0Mo au plus. Le site la recadre en carré et retire ses métadonnées (lieu, appareil).';

interface PhotoFormProps {
  name: string;
  photo: PublicFile | null;
  save: (previous: PhotoFormState | null, form: FormData) => Promise<PhotoFormState>;
  remove: () => Promise<void>;
}

/** The photo of a person on « L’équipe »: seen, replaced or removed. Works without JavaScript. */
export function PhotoForm({ name, photo, save, remove }: PhotoFormProps) {
  const [state, submit, isPending] = useActionState(save, null);
  const form = useFocusOnError(state);
  const error = state?.error;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        <PersonBubble name={name} photo={photo} />
        {photo ? (
          <form action={remove}>
            <Button type="submit" variant="outline" size="lg">
              Retirer la photo
            </Button>
          </form>
        ) : (
          <p className="m-0">Pas de photo&nbsp;: la page affiche l’initiale du prénom.</p>
        )}
      </div>
      <form ref={form} action={submit} className="flex flex-col gap-4">
        <Field id={ID} label={photo ? 'Remplacer la photo' : 'Choisir une photo'} hint={HINT} error={error}>
          <input
            id={ID}
            name={ID}
            type="file"
            accept={ACCEPTED_IMAGES}
            {...describedBy(ID, { hint: HINT, error })}
            className="w-full max-w-full text-base text-body file:mr-4 file:min-h-control-md file:cursor-pointer file:rounded-pill file:border-2 file:border-primary file:bg-white file:px-6 file:font-bold file:text-link"
          />
        </Field>
        <Button type="submit" size="lg" disabled={isPending} className="self-start">
          {isPending ? 'Envoi en cours…' : 'Enregistrer la photo'}
        </Button>
      </form>
    </div>
  );
}
