import { cache } from 'react';
import type { ContentAction } from '@/lib/api-types';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { readAsAccount, requireRole } from '@/lib/session';
import type { ActionFormState } from './actions';
import { FIGURES } from './figures';

export const SCREEN = '/admin/actions';

/** The action of the address, for the pages of its folder and their titles. */
export const readAction = cache(async (segment: string): Promise<ContentAction> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<ContentAction>(`/api/actions/${segment}`);
});

export function formValuesOf(action?: ContentAction): ActionFormState['values'] {
  const figures = action?.keyFigures ?? [];
  return {
    name: action?.name ?? '',
    summary: action?.summary ?? '',
    slug: action?.slug ?? '',
    imageId: action?.imageId ?? '',
    contactEmails: (action?.contactEmails ?? []).join('; '),
    ...(Object.fromEntries(
      FIGURES.flatMap((n) => {
        const figure = figures[n - 1];
        return [
          [`figure${n}Value`, figure?.value ?? ''],
          [`figure${n}Label`, figure?.label ?? ''],
          [`figure${n}SubLabel`, figure?.subLabel ?? ''],
        ];
      }),
    ) as Record<`figure${(typeof FIGURES)[number]}${'Value' | 'Label' | 'SubLabel'}`, string>),
    bodyMarkdown: '',
  };
}

export const bodyOf = (action?: ContentAction) => action?.body ?? EMPTY_CONTENT;
