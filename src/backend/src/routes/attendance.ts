import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { ATTENDANCE_MANAGERS, eventAttendance, internalEvents, setAttendance } from '../management/attendance.js';
import { NEWEST_YEAR, OLDEST_YEAR } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';

const READ = { access: ATTENDANCE_MANAGERS, scope: 'management:read' } as const;
const WRITE = { access: ATTENDANCE_MANAGERS, scope: 'management:write' } as const;
const MAX_ID_LENGTH = 64;
const MAX_PEOPLE = 500;

const objectOf = <Properties extends Record<string, unknown>>(properties: Properties) =>
  ({ type: 'object', required: Object.keys(properties), additionalProperties: false, properties }) as const;

const eventProperties = {
  id: { type: 'string' },
  title: { type: 'string' },
  startsAt: { type: 'string', format: 'date-time' },
  allDay: { type: 'boolean' },
} as const;

const personSchema = objectOf({
  id: { type: 'string' },
  firstName: { type: 'string' },
  lastName: { type: 'string' },
  family: { ...objectOf({ id: { type: 'string' }, name: { type: 'string' } }), type: ['object', 'null'] },
});

const detailSchema = objectOf({ ...eventProperties, attendees: { type: 'array', items: personSchema } });
const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const idParams = objectOf({ id: { type: 'string', maxLength: MAX_ID_LENGTH } });
const ids = { type: 'array', maxItems: MAX_PEOPLE, items: { type: 'string', maxLength: MAX_ID_LENGTH } } as const;

const dated = <Event extends { startsAt: Date }>(event: Event) => ({ ...event, startsAt: event.startsAt.toISOString() });

export async function attendanceRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { year?: number } }>('/events', {
    config: READ,
    schema: {
      summary: 'The internal events of a school year, with their number of attendees',
      tags: ['attendance'],
      querystring: { type: 'object', additionalProperties: false, properties: { year: { type: 'integer', minimum: OLDEST_YEAR, maximum: NEWEST_YEAR } } },
      response: { 200: objectOf({ items: { type: 'array', items: objectOf({ ...eventProperties, attendees: { type: 'integer' } }) } }), 400: errorResponseSchema, ...refusals },
    },
  }, async (request) => ({ items: (await internalEvents(app.db, request.query.year)).map(dated) }));

  app.get<{ Params: { id: string } }>('/events/:id', {
    config: READ,
    schema: { summary: 'Who came to an internal event', tags: ['attendance'], params: idParams, response: { 200: detailSchema, ...refusals, 404: errorResponseSchema } },
  }, async (request) => dated(await eventAttendance(app.db, request.params.id)));

  app.post<{ Params: { id: string }; Body: { present: string[]; absent: string[] } }>('/events/:id', {
    config: WRITE,
    schema: {
      summary: 'Tick who came and untick who did not',
      description: 'A person both present and absent counts as present.',
      tags: ['attendance'],
      params: idParams,
      body: objectOf({ present: ids, absent: ids }),
      response: { 200: detailSchema, 400: errorResponseSchema, ...refusals, 404: errorResponseSchema },
    },
  }, async (request) => {
    await setAttendance(app.db, authorOf(request), request.params.id, request.body);
    return dated(await eventAttendance(app.db, request.params.id));
  });
}
