'use server';

import type { ContentFormState } from '@/lib/content-form';
import {
  checkText,
  deleteContent,
  publishContent,
  saveContent,
  unpublishContent,
} from '@/lib/content-actions';
import { MAX_SLUG_LENGTH, SLUG, slugOf } from '@/lib/slug';

const SCREEN = '/admin/actualites';

export type NewsField = 'title' | 'lead' | 'slug' | 'coverImageId' | 'actionIds' | 'schoolIds';
export type NewsFormState = ContentFormState<NewsField>;

/** The boxes checked, kept as one text in the state of the form. */
const listOf = (form: FormData, name: string) =>
  form
    .getAll(name)
    .map(String)
    .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id))
    .join(',');

function readForm(form: FormData): Pick<NewsFormState, 'values' | 'errors'> {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values: NewsFormState['values'] = {
    title: read('title'),
    lead: read('lead'),
    slug: read('slug').toLowerCase(),
    coverImageId: read('coverImageId'),
    actionIds: listOf(form, 'actionIds'),
    schoolIds: listOf(form, 'schoolIds'),
    bodyMarkdown: String(form.get('bodyMarkdown') ?? ''),
  };
  values.slug ||= slugOf(values.title);
  const errors: NewsFormState['errors'] = {
    title: checkText(values.title, { maxLength: 200, required: true, label: 'le titre' }),
    lead: checkText(values.lead, { maxLength: 500, label: 'le chapeau' }),
    slug:
      SLUG.test(values.slug) && values.slug.length <= MAX_SLUG_LENGTH
        ? undefined
        : 'Utilisez des lettres sans accent, des chiffres et des tirets. Exemple\u00a0: bourse-de-printemps',
  };
  return { values, errors: Object.fromEntries(Object.entries(errors).filter(([, text]) => text)) };
}

const idsOf = (list: string) => (list ? list.split(',') : []);

async function save(method: 'POST' | 'PATCH', api: `/api/${string}`, done: string, form: FormData) {
  const { values, errors } = readForm(form);
  return saveContent<NewsField>({
    values,
    errors,
    fields: {
      title: values.title,
      slug: values.slug,
      lead: values.lead || null,
      coverImageId: values.coverImageId || null,
      actionIds: idsOf(values.actionIds),
      schoolIds: idsOf(values.schoolIds),
    },
    form,
    method,
    api,
    then: (id) => `${SCREEN}/${encodeURIComponent(id)}?fait=${done}`,
  });
}

export async function createNews(_previous: NewsFormState | null, form: FormData) {
  return save('POST', '/api/news', 'actualite-creee', form);
}

export async function updateNews(id: string, _previous: NewsFormState | null, form: FormData) {
  return save('PATCH', `/api/news/${encodeURIComponent(id)}`, 'actualite-modifiee', form);
}

export async function publishNews(id: string, form: FormData) {
  return publishContent(SCREEN, 'news', id, form);
}

export async function unpublishNews(id: string) {
  return unpublishContent(SCREEN, 'news', id);
}

export async function deleteNews(id: string) {
  return deleteContent(SCREEN, 'news', id);
}
