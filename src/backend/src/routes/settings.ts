import type { FastifyInstance } from 'fastify';
import { authorOf } from '../auth/access.js';
import { MAX_KEY_FIGURES } from '../content/actions.js';
import {
  FUNCTIONS_WITH_ROLE_EMAIL,
  readSettings,
  updateSettings,
  type SiteSettings,
} from '../settings/settings.js';
import { keyFigureSchema } from './content-schemas.js';
import { errorResponseSchema } from './errors.js';

const MAX_EMAIL_LENGTH = 254;
const MAX_URL_LENGTH = 300;
const MAX_ORGANIZATION_LENGTH = 120;

// Administrators only, and no program: the settings decide where messages go.
const ADMINS = { access: 'ADMIN' } as const;
const TAGS = ['settings'];

const email = { type: 'string', format: 'email', maxLength: MAX_EMAIL_LENGTH } as const;
const nullableEmail = { ...email, type: ['string', 'null'] } as const;

/** A page of the network itself, never a link elsewhere. */
const pageOn = (host: string) =>
  ({
    type: ['string', 'null'],
    maxLength: MAX_URL_LENGTH,
    pattern: `^https://(www\\.)?${host.replace('.', '\\.')}/\\S+$`,
  }) as const;

const roleEmailsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: Object.fromEntries(FUNCTIONS_WITH_ROLE_EMAIL.map((held) => [held, email])),
  description: 'The association’s address for each function, like the treasurer’s',
} as const;

const settingsProperties = {
  contactEmail: {
    ...nullableEmail,
    description: 'Receives general messages, and a copy of the others',
  },
  roleEmails: roleEmailsSchema,
  keyFigures: {
    type: 'array',
    maxItems: MAX_KEY_FIGURES,
    items: keyFigureSchema,
    description: 'The association in figures, on the home page',
  },
  facebookUrl: pageOn('facebook.com'),
  instagramUrl: pageOn('instagram.com'),
  linkedinUrl: pageOn('linkedin.com'),
  helloAssoOrganization: {
    type: ['string', 'null'],
    maxLength: MAX_ORGANIZATION_LENGTH,
    pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
    description: 'The association at HelloAsso, as in its addresses',
  },
  membersChannelUrl: {
    type: ['string', 'null'],
    maxLength: 300,
    pattern: '^https://',
    description: 'The invitation to the members’ messaging group: shown to member families only',
  },
} as const;

export const settingsSchema = {
  type: 'object',
  required: Object.keys(settingsProperties),
  additionalProperties: false,
  properties: settingsProperties,
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    {
      config: ADMINS,
      schema: {
        summary: 'Read the settings of the site',
        tags: TAGS,
        response: { 200: settingsSchema, ...refusals },
      },
    },
    () => readSettings(app.db),
  );

  app.patch<{ Body: Partial<SiteSettings> }>(
    '/',
    {
      config: ADMINS,
      schema: {
        summary: 'Change the settings of the site',
        tags: TAGS,
        body: {
          type: 'object',
          minProperties: 1,
          additionalProperties: false,
          properties: settingsProperties,
        },
        response: { 200: settingsSchema, 400: errorResponseSchema, ...refusals },
      },
    },
    (request) => updateSettings(app.db, authorOf(request), request.body),
  );
}
