'use server';

import type { ContentFormState } from '@/lib/content-form';
import {
  checkText,
  deleteContent,
  moveContent,
  publishContent,
  saveContent,
  unpublishContent,
} from '@/lib/content-actions';
import { MAX_SLUG_LENGTH, SLUG, slugOf } from '@/lib/slug';
import { FIGURES } from './figures';

const SCREEN = '/admin/actions';

type FigureField = `figure${(typeof FIGURES)[number]}${'Value' | 'Label' | 'SubLabel'}`;

export type ActionField = 'name' | 'summary' | 'slug' | 'imageId' | 'contactEmails' | FigureField;
export type ActionFormState = ContentFormState<ActionField>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CONTACTS = 10;

/** One address per line, or separated by semicolons or commas, as people copy them. */
const emailsOf = (text: string) =>
  text
    .split(/[;,\s]+/)
    .map((email) => email.trim())
    .filter(Boolean);

function readForm(form: FormData): Pick<ActionFormState, 'values' | 'errors'> {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values = Object.fromEntries(
    ['name', 'summary', 'slug', 'imageId', 'contactEmails', ...FIGURES.flatMap((n) => [`figure${n}Value`, `figure${n}Label`, `figure${n}SubLabel`])].map(
      (field) => [field, read(field)],
    ),
  ) as ActionFormState['values'];
  values.bodyMarkdown = String(form.get('bodyMarkdown') ?? '');
  values.slug = values.slug.toLowerCase() || slugOf(values.name);

  const errors: ActionFormState['errors'] = {
    name: checkText(values.name, { maxLength: 120, required: true, label: 'le nom' }),
    summary: checkText(values.summary, { maxLength: 300, required: true, label: 'le résumé, en une phrase' }),
    slug:
      SLUG.test(values.slug) && values.slug.length <= MAX_SLUG_LENGTH
        ? undefined
        : 'Utilisez des lettres sans accent, des chiffres et des tirets. Exemple\u00a0: bourse-aux-vetements',
  };
  const emails = emailsOf(values.contactEmails);
  if (emails.some((email) => !EMAIL.test(email) || email.length > 254)) {
    errors.contactEmails = 'Une adresse n’est pas valide. Séparez-les par des points-virgules. Exemple\u00a0: bourse@exemple.fr';
  } else if (emails.length > MAX_CONTACTS) {
    errors.contactEmails = `${MAX_CONTACTS} adresses au plus.`;
  }
  for (const n of FIGURES) {
    const value = values[`figure${n}Value`];
    const label = values[`figure${n}Label`];
    const subLabel = values[`figure${n}SubLabel`];
    if (!value && !label && !subLabel) continue;
    errors[`figure${n}Value`] = checkText(value, { maxLength: 20, required: true, label: 'la valeur, comme «\u00a01 200\u00a0»' });
    errors[`figure${n}Label`] = checkText(label, { maxLength: 60, required: true, label: 'le libellé, comme «\u00a0articles vendus\u00a0»' });
    errors[`figure${n}SubLabel`] = checkText(subLabel, { maxLength: 80, label: 'le sous-libellé' });
  }
  return { values, errors: Object.fromEntries(Object.entries(errors).filter(([, text]) => text)) };
}

function fieldsOf(values: ActionFormState['values']) {
  return {
    name: values.name,
    slug: values.slug,
    summary: values.summary,
    imageId: values.imageId || null,
    contactEmails: emailsOf(values.contactEmails),
    keyFigures: FIGURES.filter((n) => values[`figure${n}Value`]).map((n) => ({
      value: values[`figure${n}Value`],
      label: values[`figure${n}Label`],
      subLabel: values[`figure${n}SubLabel`] || null,
    })),
  };
}

async function save(method: 'POST' | 'PATCH', api: `/api/${string}`, done: string, form: FormData) {
  const { values, errors } = readForm(form);
  return saveContent<ActionField>({
    values,
    errors,
    fields: fieldsOf(values),
    form,
    method,
    api,
    then: (id) => `${SCREEN}/${encodeURIComponent(id)}?fait=${done}`,
  });
}

export async function createAction(_previous: ActionFormState | null, form: FormData) {
  return save('POST', '/api/actions', 'action-creee', form);
}

export async function updateAction(id: string, _previous: ActionFormState | null, form: FormData) {
  return save('PATCH', `/api/actions/${encodeURIComponent(id)}`, 'action-modifiee', form);
}

export async function publishAction(id: string, form: FormData) {
  return publishContent(SCREEN, 'actions', id, form);
}

export async function unpublishAction(id: string) {
  return unpublishContent(SCREEN, 'actions', id);
}

export async function moveAction(id: string, direction: 'up' | 'down') {
  return moveContent(SCREEN, 'actions', id, direction);
}

export async function deleteAction(id: string) {
  return deleteContent(SCREEN, 'actions', id);
}
