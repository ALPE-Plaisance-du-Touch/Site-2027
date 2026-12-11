import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { createPlace, deletePlace, updatePlace, type PlaceInput } from '../content/places.js';
import {
  CONTENT_READ,
  CONTENT_WRITE,
  idParamsSchema,
  refusals,
  refusalsOnWrite,
  requiredText,
  trimTexts,
  type WithId,
} from './content-schemas.js';

const inputProperties = {
  name: { ...requiredText(120), description: 'Like « Espace Monestié »' },
  postalAddress: requiredText(300),
} as const;

const placeSchema = {
  type: 'object',
  required: ['id', 'name', 'postalAddress', 'events'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    postalAddress: { type: 'string' },
    events: { type: 'integer', description: 'Events there, past ones included' },
  },
} as const;

const withEvents = { _count: { select: { events: true } } } as const;
const present = ({ _count, ...place }: { id: string; name: string; postalAddress: string; _count: { events: number } }) => ({
  ...place,
  events: _count.events,
});

export async function placeRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    {
      config: CONTENT_READ,
      schema: {
        summary: 'List the places of events, by name',
        tags: ['events'],
        response: {
          200: {
            type: 'object',
            required: ['items'],
            additionalProperties: false,
            properties: { items: { type: 'array', items: placeSchema } },
          },
          ...refusals,
        },
      },
    },
    async () => {
      const places = await app.db.place.findMany({
        select: { id: true, name: true, postalAddress: true, ...withEvents },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      return { items: places.map(present) };
    },
  );

  const read = async (id: string) =>
    present(
      await app.db.place.findUniqueOrThrow({
        where: { id },
        select: { id: true, name: true, postalAddress: true, ...withEvents },
      }),
    );

  app.post<{ Body: PlaceInput }>(
    '/',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Create a place',
        tags: ['events'],
        body: {
          type: 'object',
          required: ['name', 'postalAddress'],
          additionalProperties: false,
          properties: inputProperties,
        },
        response: { 201: placeSchema, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      const place = await createPlace(app.db, authorOf(request), trimTexts(request.body));
      return reply.code(201).send(await read(place.id));
    },
  );

  app.patch<WithId & { Body: Partial<PlaceInput> }>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Change a place',
        tags: ['events'],
        params: idParamsSchema,
        body: { type: 'object', minProperties: 1, additionalProperties: false, properties: inputProperties },
        response: { 200: placeSchema, ...refusalsOnWrite },
      },
    },
    async (request) => {
      const place = await updatePlace(app.db, authorOf(request), request.params.id, trimTexts(request.body));
      return read(place.id);
    },
  );

  app.delete<WithId>(
    '/:id',
    {
      config: CONTENT_WRITE,
      schema: {
        summary: 'Delete a place where no event takes place',
        description: 'Refused with place_in_use while an event, even past, takes place there',
        tags: ['events'],
        params: idParamsSchema,
        response: { 204: { type: 'null', description: 'Deleted' }, ...refusalsOnWrite },
      },
    },
    async (request, reply) => {
      await deletePlace(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );
}
