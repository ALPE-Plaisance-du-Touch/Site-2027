'use server';

import { redirect } from 'next/navigation';
import type { Media, MediaKind } from '@/lib/api-types';
import { callAsAccount } from '@/lib/session';
import {
  MAX_ALT_TEXT_LENGTH,
  MAX_CAPTION_LENGTH,
  MAX_CREDIT_LENGTH,
  MAX_FILES,
  MAX_FILE_BYTES,
  MAX_TRANSCRIPT_LENGTH,
  formatSize,
} from './limits';

const PATH = '/admin/mediatheque';

export interface UploadState {
  /** What went wrong with the whole sending, or with some of the files. */
  error?: string;
  added: string[];
  refused: { fileName: string; reason: string }[];
}

const REASONS: Record<string, string> = {
  unsupported_file: 'ce n’est pas une image, un document ou un enregistrement sonore que le site accepte',
  heic_image: 'le site ne lit pas les photos HEIC\u00a0: convertissez-la en JPEG, ou envoyez-la depuis le téléphone',
  document_with_macros: 'il contient des macros\u00a0: enregistrez-le sans elles (.docx, .xlsx, .pptx) ou en PDF',
  file_too_large: `il dépasse ${formatSize(MAX_FILE_BYTES)}`,
  no_file: 'le fichier est vide',
};

/** Sends the chosen files one by one: one refused leaves the others added. */
export async function uploadFiles(_previous: UploadState | null, form: FormData): Promise<UploadState> {
  // A browser sends an empty file when none was chosen.
  const files = form.getAll('fichiers').filter((file): file is File => file instanceof File && file.size > 0);
  if (files.length === 0) return { error: 'Choisissez au moins un fichier.', added: [], refused: [] };
  if (files.length > MAX_FILES) {
    return { error: `Choisissez ${MAX_FILES} fichiers au plus à la fois.`, added: [], refused: [] };
  }

  const added: Media[] = [];
  const refused: UploadState['refused'] = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      refused.push({ fileName: file.name, reason: REASONS.file_too_large ?? '' });
      continue;
    }
    const body = new FormData();
    body.set('file', file, file.name);
    const result = await callAsAccount<Media>('/api/media', { method: 'POST', body });
    if (result.ok) added.push(result.data);
    else refused.push({ fileName: file.name, reason: REASONS[result.error] ?? 'le site ne l’a pas accepté' });
  }

  const last = added.at(-1);
  if (refused.length === 0 && last) {
    // Back to the list as it was: its tab and its search only, whatever the form says.
    const given = new URLSearchParams(String(form.get('liste') ?? ''));
    const query = new URLSearchParams(
      ['type', 'recherche'].flatMap((name) => (given.get(name) ? [[name, String(given.get(name))]] : [])),
    );
    query.set('fichier', last.id);
    query.set('fait', 'fichiers-ajoutes');
    redirect(`${PATH}?${query}`);
  }
  return {
    error: `${refused.length > 1 ? 'Ces fichiers n’ont pas été ajoutés' : 'Ce fichier n’a pas été ajouté'}\u00a0: ${refused
      .map(({ fileName, reason }) => `${fileName}, ${reason}`)
      .join('\u00a0; ')}.`,
    added: added.map(({ fileName }) => fileName),
    refused,
  };
}

type TextField = 'altText' | 'transcript' | 'caption' | 'credit';

export interface TextsState {
  values: Record<TextField, string> & { peopleConsent: boolean };
  errors: Partial<Record<TextField | 'form', string>>;
}

const LENGTHS: Record<TextField, number> = {
  altText: MAX_ALT_TEXT_LENGTH,
  transcript: MAX_TRANSCRIPT_LENGTH,
  caption: MAX_CAPTION_LENGTH,
  credit: MAX_CREDIT_LENGTH,
};

/** Where to go back after saving: the list as it was, or the page of the file. */
function backTo(id: string, list: string | null): string {
  const key = encodeURIComponent(id);
  if (list === null) return `${PATH}/${key}?fait=fichier-modifie`;
  const query = new URLSearchParams(list);
  query.set('fichier', id);
  query.set('fait', 'fichier-modifie');
  return `${PATH}?${query}`;
}

/**
 * Saves the texts of a file. `list` holds the filters of the list it was opened from, as
 * built by the page: null when it was opened on a page of its own.
 */
export async function updateTexts(
  id: string,
  kind: MediaKind,
  list: string | null,
  _previous: TextsState | null,
  form: FormData,
): Promise<TextsState> {
  // A browser sends the line breaks of a field as two characters, and counts one.
  const read = (name: TextField) => String(form.get(name) ?? '').replace(/\r\n/g, '\n').trim();
  const values = {
    altText: read('altText'),
    transcript: read('transcript'),
    caption: read('caption'),
    credit: read('credit'),
    peopleConsent: form.get('peopleConsent') === 'on',
  };
  const errors: TextsState['errors'] = {};
  for (const field of Object.keys(LENGTHS) as TextField[]) {
    if (values[field].length > LENGTHS[field]) errors[field] = `${LENGTHS[field]} caractères au plus.`;
  }
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Media>(`/api/media/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: {
      // A document has no alt text: its link names it.
      ...(kind === 'IMAGE' && { altText: values.altText || null }),
      ...(kind === 'AUDIO' && { transcript: values.transcript || null }),
      caption: values.caption || null,
      credit: values.credit || null,
      peopleConsent: values.peopleConsent,
    },
  });
  if (result.ok) redirect(backTo(id, list));
  return { values, errors: { form: 'Le site n’a pas accepté ces textes. Vérifiez chaque champ.' } };
}

export async function deleteMedia(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/media/${key}`, { method: 'DELETE' });
  if (result.ok) redirect(`${PATH}?fait=fichier-supprime`);
  redirect(`${PATH}/${key}?erreur=${result.error}`);
}
