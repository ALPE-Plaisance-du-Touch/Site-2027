import { cache } from 'react';
import type { ContentAction, News, Page, School } from '@/lib/api-types';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { readAsAccount, requireRole } from '@/lib/session';
import type { NewsFormState } from './actions';

export const SCREEN = '/admin/actualites';

/** The news item of the address, for the pages of its folder and their titles. */
export const readNews = cache(async (segment: string): Promise<News> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<News>(`/api/news/${segment}`);
});

/** The actions, which are the categories, as [id, name], in their order. */
export const categoryChoices = cache(async (): Promise<[string, string][]> => {
  const { items } = await readAsAccount<{ items: ContentAction[] }>('/api/actions');
  return items.map(({ id, name }) => [id, name]);
});

/** The active schools, as [id, short name]. */
export const schoolChoices = cache(async (): Promise<[string, string][]> => {
  const { items } = await readAsAccount<Page<School>>('/api/schools?active=true&pageSize=100');
  return items.map(({ id, shortName }) => [id, shortName]);
});

export function formValuesOf(news?: News): NewsFormState['values'] {
  return {
    title: news?.title ?? '',
    lead: news?.lead ?? '',
    slug: news?.slug ?? '',
    coverImageId: news?.coverImageId ?? '',
    actionIds: (news?.actions ?? []).map(({ id }) => id).join(','),
    schoolIds: (news?.schools ?? []).map(({ id }) => id).join(','),
    bodyMarkdown: '',
  };
}

export const bodyOf = (news?: News) => news?.body ?? EMPTY_CONTENT;
