import { statusOf } from '../content/publication.js';
import { MAX_TEXT_LENGTH } from '../content/rich-content.js';
import type { PublicationState } from '../generated/prisma/client.js';
import { errorResponseSchema } from './errors.js';

/** What the content routes share: access, rich content, publication and order. */

export const MAX_ID_LENGTH = 64;

// Editors and technical administrators; programs within their scope.
export const CONTENT_READ = { access: 'EDITOR', scope: 'content:read' } as const;
export const CONTENT_WRITE = { access: 'EDITOR', scope: 'content:write' } as const;

// At least one character that is not a space.
export const requiredText = (maxLength: number) =>
  ({ type: 'string', maxLength, pattern: '\\S' }) as const;
export const optionalText = (maxLength: number) =>
  ({ ...requiredText(maxLength), type: ['string', 'null'] }) as const;

/** A figure of a band: an action's, or the association's on the home page. */
export const keyFigureSchema = {
  type: 'object',
  required: ['value', 'label'],
  additionalProperties: false,
  properties: {
    value: { ...requiredText(20), description: 'Like "1 200"' },
    label: requiredText(60),
    subLabel: optionalText(80),
  },
} as const;

export const slugSchema = {
  type: 'string',
  maxLength: 120,
  pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
  description: 'Last part of the address',
} as const;

export const mediaIdSchema = { type: ['string', 'null'], maxLength: MAX_ID_LENGTH } as const;

/** The editor's JSON, or Markdown as a string. Both are checked against the closed list. */
export const richInputSchema = {
  anyOf: [
    { type: 'object', required: ['type'] },
    { type: 'string', maxLength: 2 * MAX_TEXT_LENGTH },
  ],
  description: 'Tiptap JSON from the closed list of blocks, or Markdown',
} as const;

export const richOutputSchema = {
  type: 'object',
  additionalProperties: true,
  description: 'Tiptap JSON from the closed list of blocks',
} as const;

const dateSchema = { type: 'string', format: 'date-time' } as const;
const personSchema = {
  type: ['object', 'null'],
  required: ['id', 'name'],
  additionalProperties: false,
  properties: { id: { type: 'string' }, name: { type: 'string' } },
} as const;

export const publicationProperties = {
  state: { type: 'string', enum: ['DRAFT', 'PUBLISHED'] },
  status: {
    type: 'string',
    enum: ['DRAFT', 'SCHEDULED', 'PUBLISHED'],
    description: 'SCHEDULED: published with a date still to come',
  },
  publishedAt: { type: ['string', 'null'], format: 'date-time' },
  createdAt: dateSchema,
  updatedAt: dateSchema,
  createdBy: personSchema,
  updatedBy: personSchema,
} as const;

export const statusQuerySchema = {
  type: 'string',
  enum: ['DRAFT', 'SCHEDULED', 'PUBLISHED'],
} as const;

export const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

export const moveBodySchema = {
  type: 'object',
  required: ['direction'],
  additionalProperties: false,
  properties: { direction: { type: 'string', enum: ['up', 'down'] } },
} as const;

export const publishBodySchema = {
  type: ['object', 'null'],
  additionalProperties: false,
  properties: {
    publishedAt: { ...dateSchema, description: 'Now if left out. A later date schedules it' },
  },
} as const;

export const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
export const refusalsOnOne = { ...refusals, 404: errorResponseSchema } as const;
export const refusalsOnWrite = {
  400: errorResponseSchema,
  ...refusalsOnOne,
  409: errorResponseSchema,
} as const;

export type WithId = { Params: { id: string } };

/** The status a reader sees, beside the stored state. */
export function withStatus<Content extends { state: PublicationState; publishedAt: Date | null }>(
  content: Content,
) {
  return { ...content, status: statusOf(content) };
}

/** Trims the texts of a body, leaving rich content and lists alone. */
export function trimTexts<Input extends object>(input: Input): Input {
  return Object.fromEntries(
    Object.entries(input).map(([field, value]) => [
      field,
      typeof value === 'string' && field !== 'body' ? value.trim() : value,
    ]),
  ) as Input;
}
