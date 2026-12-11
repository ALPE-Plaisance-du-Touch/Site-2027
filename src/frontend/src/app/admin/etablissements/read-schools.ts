import { cache } from 'react';
import type { Page, School } from '@/lib/api-types';
import { SCHOOL_TYPES, labelOf } from '@/lib/labels';
import { readAsAccount, requireRole } from '@/lib/session';
import type { SchoolFormState } from './actions';

/** The school of the address, for the pages of its folder and their titles. */
export const readSchool = cache(async (segment: string): Promise<School> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<School>(`/api/schools/${segment}`);
});

/** The middle and high schools a school may be attached to, as [id, label]. */
export async function attachmentChoices(exceptId?: string): Promise<[string, string][]> {
  const lists = await Promise.all(
    (['MIDDLE', 'HIGH'] as const).map((type) =>
      readAsAccount<Page<School>>(`/api/schools?type=${type}&pageSize=100`),
    ),
  );
  return lists
    .flatMap(({ items }) => items)
    .filter(({ id }) => id !== exceptId)
    .map(({ id, shortName, type, active }) => [
      id,
      `${shortName} (${labelOf(SCHOOL_TYPES, type).toLowerCase()}${active ? '' : ', inactif'})`,
    ]);
}

/** The values a form starts from, with an empty text for what is not filled in. */
export function formValuesOf(school: School): SchoolFormState['values'] {
  const text = (value: string | null) => value ?? '';
  return {
    shortName: school.shortName,
    fullName: school.fullName,
    slug: school.slug,
    type: school.type,
    town: school.town,
    attachedToId: school.attachedTo?.id ?? '',
    helloAssoLabel: text(school.helloAssoLabel),
    headName: text(school.headName),
    postalAddress: text(school.postalAddress),
    phone: text(school.phone),
    email: text(school.email),
    website: text(school.website),
    hours: text(school.hours),
    size: text(school.size),
    photoId: text(school.photoId),
    bodyMarkdown: '',
  };
}
