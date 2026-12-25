'use server';

import { redirect } from 'next/navigation';
import type { Place } from '@/lib/api-types';
import { type ContentFormState } from '@/lib/content-form';
import {
  checkText,
  deleteContent,
  publishContent,
  saveContent,
  unpublishContent,
} from '@/lib/content-actions';
import { parisInstant } from '@/lib/dates';
import { EVENT_TYPES } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';
import { MAX_SLUG_LENGTH, SLUG, slugOf } from '@/lib/slug';

const SCREEN = '/admin/agenda';
const PLACES = '/admin/agenda/lieux';

export type EventField =
  | 'title'
  | 'slug'
  | 'type'
  | 'allDay'
  | 'startDate'
  | 'startTime'
  | 'endDate'
  | 'endTime'
  | 'placeId'
  | 'newPlaceName'
  | 'newPlaceAddress'
  | 'actionId'
  | 'visibility'
  | 'statusNote'
  | 'externalUrl'
  | 'imageId';
export type EventFormState = ContentFormState<EventField>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** The dates as the API takes them: days for an all-day event, instants otherwise. */
function datesOf(values: EventFormState['values'], errors: EventFormState['errors']) {
  const { startDate, startTime, endTime } = values;
  const endDate = values.endDate || (endTime ? startDate : '');
  if (!DAY.test(startDate)) errors.startDate = 'Choisissez le jour où il commence.';
  if (endDate && !DAY.test(endDate)) errors.endDate = 'Choisissez un jour valide, ou laissez vide.';
  if (values.allDay) {
    if (endDate && DAY.test(startDate) && endDate < startDate) {
      errors.endDate = 'Le dernier jour vient après le premier, ou le même jour.';
    }
    return { startsAt: startDate, endsAt: endDate || null };
  }
  if (!TIME.test(startTime)) errors.startTime = 'Indiquez l’heure de début, ou cochez «\u00a0Journée entière\u00a0».';
  if (endDate && !TIME.test(endTime)) errors.endTime = 'Indiquez l’heure de fin, ou laissez la fin vide.';
  const startsAt = parisInstant(`${startDate}T${startTime}`);
  const endsAt = endDate ? parisInstant(`${endDate}T${endTime}`) : null;
  if (startsAt && endsAt && endsAt <= startsAt) errors.endDate = 'La fin vient après le début.';
  return { startsAt: startsAt ?? '', endsAt };
}

function readForm(form: FormData): Pick<EventFormState, 'values' | 'errors'> {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values: EventFormState['values'] = {
    title: read('title'),
    slug: read('slug').toLowerCase(),
    type: read('type'),
    allDay: form.get('allDay') ? 'on' : '',
    startDate: read('startDate'),
    startTime: read('startTime'),
    endDate: read('endDate'),
    endTime: read('endTime'),
    placeId: read('placeId'),
    newPlaceName: read('newPlaceName'),
    newPlaceAddress: read('newPlaceAddress'),
    actionId: read('actionId'),
    visibility: read('visibility') === 'INTERNAL' ? 'INTERNAL' : 'PUBLIC',
    statusNote: read('statusNote'),
    externalUrl: read('externalUrl'),
    imageId: read('imageId'),
    bodyMarkdown: String(form.get('bodyMarkdown') ?? ''),
  };
  values.slug ||= slugOf(`${values.title} ${values.startDate}`);
  const errors: EventFormState['errors'] = {};
  const check = (field: EventField, message: string | undefined) => {
    if (message) errors[field] = message;
  };
  check('title', checkText(values.title, { maxLength: 200, required: true, label: 'le titre' }));
  check('type', EVENT_TYPES.has(values.type) ? undefined : 'Choisissez un type.');
  check('statusNote', checkText(values.statusNote, { maxLength: 120, label: 'la mention' }));
  check(
    'slug',
    SLUG.test(values.slug) && values.slug.length <= MAX_SLUG_LENGTH
      ? undefined
      : 'Utilisez des lettres sans accent, des chiffres et des tirets. Exemple\u00a0: bourse-de-printemps',
  );
  if (values.externalUrl && (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(values.externalUrl) || values.externalUrl.length > 500)) {
    errors.externalUrl = 'Saisissez l’adresse complète, qui commence par https://. Exemple\u00a0: https://www.helloasso.com/…';
  }
  if (values.newPlaceName || values.newPlaceAddress) {
    check('newPlaceName', checkText(values.newPlaceName, { maxLength: 120, required: true, label: 'le nom du lieu' }));
    check('newPlaceAddress', checkText(values.newPlaceAddress, { maxLength: 300, required: true, label: 'l’adresse du lieu' }));
  }
  return { values, errors };
}

/** The new place typed in the form, created before the event that takes place there. */
async function newPlaceOf(values: EventFormState['values']): Promise<string | null> {
  const result = await callAsAccount<Place>('/api/places', {
    method: 'POST',
    body: { name: values.newPlaceName, postalAddress: values.newPlaceAddress },
  });
  return result.ok ? result.data.id : null;
}

async function save(method: 'POST' | 'PATCH', api: `/api/${string}`, done: string, form: FormData) {
  const { values, errors } = readForm(form);
  const dates = datesOf(values, errors);
  const isAutosave = form.get('autosave') === '1';
  // Only by hand: an autosave would create the place again at each change.
  let placeId = values.placeId || null;
  if (values.newPlaceName && !isAutosave && Object.keys(errors).length === 0) {
    placeId = await newPlaceOf(values);
    if (!placeId) errors.newPlaceName = 'Ce lieu n’a pas pu être créé. Vérifiez son nom et son adresse.';
    else values.placeId = placeId;
  }
  return saveContent<EventField>({
    values,
    errors,
    fields: {
      title: values.title,
      slug: values.slug,
      type: values.type,
      allDay: Boolean(values.allDay),
      ...dates,
      placeId,
      actionId: values.actionId || null,
      visibility: values.visibility,
      statusNote: values.statusNote || null,
      externalUrl: values.externalUrl || null,
      imageId: values.imageId || null,
    },
    form,
    method,
    api,
    then: (id) => `${SCREEN}/${encodeURIComponent(id)}?fait=${done}`,
  });
}

export async function createEvent(_previous: EventFormState | null, form: FormData) {
  return save('POST', '/api/events', 'evenement-cree', form);
}

export async function updateEvent(id: string, _previous: EventFormState | null, form: FormData) {
  return save('PATCH', `/api/events/${encodeURIComponent(id)}`, 'evenement-modifie', form);
}

export async function publishEvent(id: string, form: FormData) {
  return publishContent(SCREEN, 'events', id, form);
}

export async function unpublishEvent(id: string) {
  return unpublishContent(SCREEN, 'events', id);
}

export async function deleteEvent(id: string) {
  return deleteContent(SCREEN, 'events', id);
}

// ---------------------------------------------------------------------------------------------
// Places.
// ---------------------------------------------------------------------------------------------

export interface PlaceFormState {
  values: { name: string; postalAddress: string };
  errors: Partial<Record<'name' | 'postalAddress' | 'form', string>>;
}

async function savePlace(method: 'POST' | 'PATCH', api: `/api/${string}`, done: string, form: FormData) {
  const values = {
    name: String(form.get('name') ?? '').trim(),
    postalAddress: String(form.get('postalAddress') ?? '').trim(),
  };
  const errors: PlaceFormState['errors'] = {};
  const name = checkText(values.name, { maxLength: 120, required: true, label: 'le nom. Exemple\u00a0: Espace Monestié' });
  const address = checkText(values.postalAddress, { maxLength: 300, required: true, label: 'l’adresse' });
  if (name) errors.name = name;
  if (address) errors.postalAddress = address;
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Place>(api, { method, body: values });
  if (result.ok) redirect(`${PLACES}?fait=${done}`);
  return { values, errors: { form: 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.' } };
}

export async function createPlace(_previous: PlaceFormState | null, form: FormData) {
  return savePlace('POST', '/api/places', 'lieu-cree', form);
}

export async function updatePlace(id: string, _previous: PlaceFormState | null, form: FormData) {
  return savePlace('PATCH', `/api/places/${encodeURIComponent(id)}`, 'lieu-modifie', form);
}

export async function deletePlace(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/places/${key}`, { method: 'DELETE' });
  if (result.ok) redirect(`${PLACES}?fait=lieu-supprime`);
  redirect(`${PLACES}/${key}?erreur=${result.error}`);
}
