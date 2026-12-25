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

const SCREEN = '/admin/pages';

export type PageField = 'title' | 'lead' | 'slug' | 'parentId' | 'seoDescription' | 'shareImageId';
export type PageFormState = ContentFormState<PageField>;

function readForm(form: FormData): Pick<PageFormState, 'values' | 'errors'> {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values: PageFormState['values'] = {
    title: read('title'),
    lead: read('lead'),
    slug: read('slug').toLowerCase(),
    parentId: read('parentId'),
    seoDescription: read('seoDescription'),
    shareImageId: read('shareImageId'),
    bodyMarkdown: String(form.get('bodyMarkdown') ?? ''),
  };
  // Suggested from the title when left empty.
  values.slug ||= slugOf(values.title);
  const errors: PageFormState['errors'] = {
    title: checkText(values.title, { maxLength: 160, required: true, label: 'le titre' }),
    lead: checkText(values.lead, { maxLength: 600, label: 'le chapeau' }),
    seoDescription: checkText(values.seoDescription, { maxLength: 300, label: 'la description' }),
    slug:
      SLUG.test(values.slug) && values.slug.length <= MAX_SLUG_LENGTH
        ? undefined
        : 'Utilisez des lettres sans accent, des chiffres et des tirets. Exemple\u00a0: informations-pratiques',
  };
  return { values, errors: Object.fromEntries(Object.entries(errors).filter(([, text]) => text)) };
}

function fieldsOf(values: PageFormState['values']) {
  return {
    title: values.title,
    slug: values.slug,
    parentId: values.parentId || null,
    lead: values.lead || null,
    seoDescription: values.seoDescription || null,
    shareImageId: values.shareImageId || null,
  };
}

async function save(method: 'POST' | 'PATCH', api: `/api/${string}`, done: string, form: FormData) {
  const { values, errors } = readForm(form);
  return saveContent<PageField>({
    values,
    errors,
    fields: fieldsOf(values),
    form,
    method,
    api,
    then: (id) => `${SCREEN}/${encodeURIComponent(id)}?fait=${done}`,
  });
}

export async function createPage(_previous: PageFormState | null, form: FormData) {
  return save('POST', '/api/pages', 'page-creee', form);
}

export async function updatePage(id: string, _previous: PageFormState | null, form: FormData) {
  return save('PATCH', `/api/pages/${encodeURIComponent(id)}`, 'page-modifiee', form);
}

export async function publishPage(id: string, form: FormData) {
  return publishContent(SCREEN, 'pages', id, form);
}

export async function unpublishPage(id: string) {
  return unpublishContent(SCREEN, 'pages', id);
}

export async function movePage(id: string, direction: 'up' | 'down') {
  return moveContent(SCREEN, 'pages', id, direction);
}

export async function deletePage(id: string) {
  return deleteContent(SCREEN, 'pages', id);
}
