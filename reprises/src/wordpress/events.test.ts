import assert from 'node:assert/strict';
import { test } from 'node:test';
import { datesOf, kindOf } from './events.ts';
import { event } from './fixtures/wordpress.ts';

test('takes instants for an event with hours, days for an all-day one', () => {
  assert.deepEqual(datesOf(event()), { allDay: false, startsAt: '2024-04-06T07:00:00.000Z', endsAt: '2024-04-06T15:00:00.000Z' });
  const allDay = { all_day: true, start_date: '2024-04-06 00:00:00' };
  assert.deepEqual(datesOf(event({ ...allDay, end_date: '2024-04-08 23:59:59' })), { allDay: true, startsAt: '2024-04-06', endsAt: '2024-04-08' });
  assert.deepEqual(datesOf(event({ ...allDay, end_date: '2024-04-06 23:59:59' })), { allDay: true, startsAt: '2024-04-06', endsAt: null });
  assert.equal(datesOf(event({ utc_end_date: '2024-04-06 07:00:00' })).endsAt, null);
});

test('finds the type in the category, else in the title', () => {
  const kind = (title: string, ...slugs: string[]) => kindOf({ title, categories: slugs.map((slug) => ({ slug })) });
  assert.deepEqual(kind('Rendez-vous', 'bourse'), { type: 'CLOTHES_SALE', action: 'bourse-aux-vetements' });
  assert.deepEqual(kind('Nocturne des m&eacute;tiers'), { type: 'CAREERS_FORUM', action: 'forum-des-metiers' });
  assert.deepEqual(kind('Assemblée Générale 2024', 'association'), { type: 'GENERAL_MEETING', action: null });
  assert.deepEqual(kind('Réunion de rentrée'), { type: 'MEETING', action: null });
  assert.deepEqual(kind('Vacances', 'calendrier-scolaire'), { type: 'OTHER', action: null });
});
