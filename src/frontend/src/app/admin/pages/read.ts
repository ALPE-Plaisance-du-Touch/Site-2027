import { cache } from 'react';
import type { ContentPage } from '@/lib/api-types';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { readAsAccount, requireRole } from '@/lib/session';
import type { PageFormState } from './actions';

export const SCREEN = '/admin/pages';

/** The page of the address, for the pages of its folder and their titles. */
export const readPage = cache(async (segment: string): Promise<ContentPage> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<ContentPage>(`/api/pages/${segment}`);
});

/** Every page in the order of the tree, with its depth. */
export const readTree = cache(async (): Promise<ContentPage[]> => {
  await requireRole('EDITOR');
  return (await readAsAccount<{ items: ContentPage[] }>('/api/pages')).items;
});

/** The pages a page may hang under, as [id, label]: neither itself nor one of its own. */
export function parentChoices(tree: ContentPage[], exceptId?: string): [string, string][] {
  const excluded = new Set(exceptId ? [exceptId] : []);
  for (const page of tree) {
    if (page.parentId && excluded.has(page.parentId)) excluded.add(page.id);
  }
  return tree
    .filter(({ id }) => !excluded.has(id))
    .map(({ id, title, depth = 0 }) => [id, `${'— '.repeat(depth)}${title}`]);
}

export function formValuesOf(page?: ContentPage): PageFormState['values'] {
  return {
    title: page?.title ?? '',
    lead: page?.lead ?? '',
    slug: page?.slug ?? '',
    parentId: page?.parentId ?? '',
    seoDescription: page?.seoDescription ?? '',
    shareImageId: page?.shareImageId ?? '',
    bodyMarkdown: '',
  };
}

export const bodyOf = (page?: ContentPage) => page?.body ?? EMPTY_CONTENT;
