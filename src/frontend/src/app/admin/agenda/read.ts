import { cache } from 'react';
import type { AgendaEvent, Place } from '@/lib/api-types';
import { parisLocal } from '@/lib/dates';
import { EMPTY_CONTENT } from '@/lib/rich-content';
import { readAsAccount, requireRole } from '@/lib/session';
import type { EventFormState } from './actions';

export const SCREEN = '/admin/agenda';
export const PLACES = '/admin/agenda/lieux';

/** The event of the address, for the pages of its folder and their titles. */
export const readEvent = cache(async (segment: string): Promise<AgendaEvent> => {
  await requireRole('EDITOR');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<AgendaEvent>(`/api/events/${segment}`);
});

export const readPlaces = cache(async (): Promise<Place[]> => {
  await requireRole('EDITOR');
  return (await readAsAccount<{ items: Place[] }>('/api/places')).items;
});

/** A place of the address, from the list: the API has no route for one place alone. */
export async function readPlace(segment: string): Promise<Place | undefined> {
  const id = decodeURIComponent(segment);
  return (await readPlaces()).find((place) => place.id === id);
}

/** Days and times as the fields show them, in Paris. */
function fieldsOfDate(allDay: boolean, value: string | null): [day: string, time: string] {
  if (!value) return ['', ''];
  if (allDay) return [value, ''];
  const [day = '', time = ''] = parisLocal(value).split('T');
  return [day, time];
}

export function formValuesOf(event?: AgendaEvent): EventFormState['values'] {
  const allDay = event?.allDay ?? false;
  const [startDate, startTime] = fieldsOfDate(allDay, event?.startsAt ?? null);
  const [endDate, endTime] = fieldsOfDate(allDay, event?.endsAt ?? null);
  return {
    title: event?.title ?? '',
    slug: event?.slug ?? '',
    type: event?.type ?? '',
    allDay: allDay ? 'on' : '',
    startDate,
    startTime,
    // An all-day event of one day shows no last day.
    endDate: allDay && endDate === startDate ? '' : endDate,
    endTime,
    placeId: event?.place?.id ?? '',
    newPlaceName: '',
    newPlaceAddress: '',
    actionId: event?.action?.id ?? '',
    visibility: event?.visibility ?? 'PUBLIC',
    statusNote: event?.statusNote ?? '',
    externalUrl: event?.externalUrl ?? '',
    imageId: event?.imageId ?? '',
    bodyMarkdown: '',
  };
}

export const bodyOf = (event?: AgendaEvent) => event?.body ?? EMPTY_CONTENT;
