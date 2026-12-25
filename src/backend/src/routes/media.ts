import multipart from '@fastify/multipart';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { authorOf } from '../auth/access.js';
import {
  MAX_FILE_BYTES,
  MEDIA_FIELDS,
  VERSION_WIDTHS,
  cleanFile,
  cleanFileName,
  deleteFile,
  storeFile,
  updateTexts,
  type MediaRecord,
  type MediaTexts,
} from '../content/media.js';
import type { Database } from '../db.js';
import { ApiError } from '../errors.js';
import { labelOfMandate } from '../reference/mandates.js';
import type { ContentKind, MediaKind, Prisma } from '../generated/prisma/client.js';
import { errorResponseSchema } from './errors.js';
import { pageQueryProperties, pageWindow, type PageQuery } from './pagination.js';

const MAX_ID_LENGTH = 64;
const MAX_SEARCH_LENGTH = 200;
const MAX_ALT_TEXT_LENGTH = 300;
const MAX_CAPTION_LENGTH = 500;
const MAX_CREDIT_LENGTH = 200;
// The boundaries and headers of the form, around the file.
const FORM_OVERHEAD_BYTES = 64 * 1024;
// A file never changes once stored: a new one gets a new identifier.
const FOREVER = 'public, max-age=31536000, immutable';

// Reading and deleting stay with the back-office; a program may send and describe a file.
const EDITORS = { access: 'EDITOR' } as const;
const SENDERS = { access: 'EDITOR', scope: 'media:write' } as const;
const EVERYONE = { access: 'public' } as const;

const kindSchema = { type: 'string', enum: ['IMAGE', 'DOCUMENT'] } as const;

const mediaProperties = {
  id: { type: 'string' },
  kind: kindSchema,
  fileName: { type: 'string' },
  contentType: { type: 'string' },
  size: { type: 'integer', description: 'In bytes' },
  width: { type: ['integer', 'null'] },
  height: { type: ['integer', 'null'] },
  altText: { type: ['string', 'null'] },
  caption: { type: ['string', 'null'] },
  credit: { type: ['string', 'null'] },
  peopleConsent: { type: 'boolean', description: 'The people who can be recognised agreed' },
  uploadedBy: {
    type: ['object', 'null'],
    required: ['id', 'name'],
    additionalProperties: false,
    properties: { id: { type: 'string' }, name: { type: 'string' } },
  },
  createdAt: { type: 'string', format: 'date-time' },
  updatedAt: { type: 'string', format: 'date-time' },
  versions: {
    type: 'array',
    description: 'Smaller WebP copies, at /api/media/{id}/{width}',
    items: {
      type: 'object',
      required: ['width', 'height'],
      additionalProperties: false,
      properties: { width: { type: 'integer' }, height: { type: 'integer' } },
    },
  },
} as const;

const mediaSchema = {
  type: 'object',
  required: Object.keys(mediaProperties),
  additionalProperties: false,
  properties: mediaProperties,
} as const;

const detailSchema = {
  type: 'object',
  required: [...Object.keys(mediaProperties), 'uses'],
  additionalProperties: false,
  properties: {
    ...mediaProperties,
    uses: {
      type: 'array',
      description: 'The contents that show or offer this file',
      items: {
        type: 'object',
        required: ['kind', 'id', 'title'],
        additionalProperties: false,
        properties: {
          kind: { type: 'string', enum: ['PAGE', 'ACTION', 'NEWS', 'EVENT', 'SCHOOL', 'MANDATE'] },
          id: { type: 'string' },
          title: { type: ['string', 'null'], description: 'Null if it no longer exists' },
        },
      },
    },
  },
} as const;

// At least one character that is not a space, or nothing.
const optionalText = (maxLength: number) =>
  ({ type: ['string', 'null'], maxLength, pattern: '\\S' }) as const;

const textsSchema = {
  type: 'object',
  minProperties: 1,
  additionalProperties: false,
  properties: {
    altText: optionalText(MAX_ALT_TEXT_LENGTH),
    caption: optionalText(MAX_CAPTION_LENGTH),
    credit: optionalText(MAX_CREDIT_LENGTH),
    peopleConsent: { type: 'boolean' },
  },
} as const;

const idParamsSchema = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', maxLength: MAX_ID_LENGTH } },
} as const;

const refusals = { 401: errorResponseSchema, 403: errorResponseSchema } as const;
const fileAnswer = { 200: { description: 'The file' }, 404: errorResponseSchema } as const;

type WithId = { Params: { id: string } };

interface ListQuery extends PageQuery {
  search?: string;
  kind?: MediaKind;
  withoutAltText?: boolean;
}

const MISSING_ALT_TEXT: Prisma.MediaWhereInput = { kind: 'IMAGE', altText: null };

function trimTexts(input: Partial<MediaTexts>): Partial<MediaTexts> {
  return Object.fromEntries(
    Object.entries(input).map(([field, value]) => [
      field,
      typeof value === 'string' ? value.trim() : value,
    ]),
  );
}

function sendFile(
  reply: FastifyReply,
  file: { data: Uint8Array; contentType: string },
  download?: string,
) {
  void reply.header('cache-control', FOREVER).header('content-type', file.contentType);
  if (download) {
    // A document is saved, never opened inside the site's origin.
    void reply.header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(download)}`);
  }
  return reply.send(Buffer.from(file.data));
}

/** The title of each content that uses a file, as its editors know it. */
async function titlesOf(
  db: Database,
  uses: { contentKind: ContentKind; contentId: string }[],
): Promise<Map<string, string>> {
  const idsOf = (kind: ContentKind) =>
    uses.filter(({ contentKind }) => contentKind === kind).map(({ contentId }) => contentId);
  const where = (kind: ContentKind) => ({ where: { id: { in: idsOf(kind) } } });
  const [pages, actions, news, events, schools, mandates] = await Promise.all([
    db.page.findMany({ ...where('PAGE'), select: { id: true, title: true } }),
    db.contentAction.findMany({ ...where('ACTION'), select: { id: true, name: true } }),
    db.news.findMany({ ...where('NEWS'), select: { id: true, title: true } }),
    db.event.findMany({ ...where('EVENT'), select: { id: true, title: true } }),
    db.school.findMany({ ...where('SCHOOL'), select: { id: true, shortName: true } }),
    // The function and the year, never the person.
    db.mandate.findMany({
      ...where('MANDATE'),
      select: { id: true, function: true, schoolYear: { select: { firstYear: true } } },
    }),
  ]);
  return new Map([
    ...pages.map(({ id, title }) => [`PAGE:${id}`, title] as const),
    ...actions.map(({ id, name }) => [`ACTION:${id}`, name] as const),
    ...news.map(({ id, title }) => [`NEWS:${id}`, title] as const),
    ...events.map(({ id, title }) => [`EVENT:${id}`, title] as const),
    ...schools.map(({ id, shortName }) => [`SCHOOL:${id}`, shortName] as const),
    ...mandates.map((mandate) => [`MANDATE:${mandate.id}`, labelOfMandate(mandate)] as const),
  ]);
}

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  // Here only: no other route reads a form.
  await app.register(multipart, {
    limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 0, parts: 1 },
  });

  app.get<{ Querystring: ListQuery }>(
    '/',
    {
      config: EDITORS,
      schema: {
        summary: 'List the files of the library, newest first',
        tags: ['media'],
        querystring: {
          type: 'object',
          properties: {
            search: {
              type: 'string',
              maxLength: MAX_SEARCH_LENGTH,
              description: 'File name, caption or alt text',
            },
            kind: kindSchema,
            withoutAltText: { type: 'boolean', description: 'Images without alt text only' },
            ...pageQueryProperties,
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['items', 'total', 'page', 'pageSize', 'imagesWithoutAltText'],
            additionalProperties: false,
            properties: {
              items: { type: 'array', items: mediaSchema },
              total: { type: 'integer' },
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
              imagesWithoutAltText: { type: 'integer', description: 'In the whole library' },
            },
          },
          ...refusals,
        },
      },
    },
    async (request) => {
      const { search, kind, withoutAltText, page, pageSize } = request.query;
      const term = search?.trim();
      const matches = { contains: term ?? '', mode: 'insensitive' } as const;
      const where: Prisma.MediaWhereInput = {
        ...(kind && { kind }),
        ...(withoutAltText && MISSING_ALT_TEXT),
        ...(term && {
          OR: [{ fileName: matches }, { caption: matches }, { altText: matches }],
        }),
      };
      const [items, total, imagesWithoutAltText] = await Promise.all([
        app.db.media.findMany({
          where,
          select: MEDIA_FIELDS,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          ...pageWindow({ page, pageSize }),
        }),
        app.db.media.count({ where }),
        app.db.media.count({ where: MISSING_ALT_TEXT }),
      ]);
      return { items, total, page, pageSize, imagesWithoutAltText };
    },
  );

  app.get<WithId>(
    '/:id',
    {
      config: EDITORS,
      schema: {
        summary: 'Read a file of the library, and where it is used',
        tags: ['media'],
        params: idParamsSchema,
        response: { 200: detailSchema, ...refusals, 404: errorResponseSchema },
      },
    },
    async (request) => {
      const media = await app.db.media.findUnique({
        where: { id: request.params.id },
        select: {
          ...MEDIA_FIELDS,
          uses: { select: { contentKind: true, contentId: true }, orderBy: { contentKind: 'asc' } },
        },
      });
      if (!media) throw new ApiError(404, 'not_found', 'File not found');
      const { uses, ...fields } = media;
      const titles = await titlesOf(app.db, uses);
      return {
        ...fields,
        uses: uses.map(({ contentKind, contentId }) => ({
          kind: contentKind,
          id: contentId,
          title: titles.get(`${contentKind}:${contentId}`) ?? null,
        })),
      };
    },
  );

  app.post(
    '/',
    {
      config: SENDERS,
      bodyLimit: MAX_FILE_BYTES + FORM_OVERHEAD_BYTES,
      schema: {
        summary: 'Add a file to the library',
        description:
          'A multipart form with one file: a JPEG, PNG or WebP image, re-encoded without its metadata, or a PDF document, kept as sent. 10 MB at most.',
        tags: ['media'],
        consumes: ['multipart/form-data'],
        response: {
          201: mediaSchema,
          400: errorResponseSchema,
          ...refusals,
          413: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      if (!request.isMultipart()) {
        throw new ApiError(400, 'not_multipart', 'Send the file in a multipart form');
      }
      let data: Buffer;
      let fileName: string;
      try {
        const part = await request.file();
        if (!part) throw new ApiError(400, 'no_file', 'The form holds no file');
        fileName = cleanFileName(part.filename);
        data = await part.toBuffer();
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          throw new ApiError(413, 'file_too_large', 'A file may weigh 10 MB at most');
        }
        if (error instanceof ApiError) throw error;
        throw new ApiError(400, 'invalid_form', 'The form could not be read');
      }
      const media: MediaRecord = await storeFile(
        app.db,
        authorOf(request),
        fileName,
        await cleanFile(data),
      );
      return reply.code(201).send(media);
    },
  );

  app.patch<WithId & { Body: Partial<MediaTexts> }>(
    '/:id',
    {
      config: SENDERS,
      schema: {
        summary: 'Change the alt text, caption, credit or consent of a file',
        tags: ['media'],
        params: idParamsSchema,
        body: textsSchema,
        response: {
          200: mediaSchema,
          400: errorResponseSchema,
          ...refusals,
          404: errorResponseSchema,
        },
      },
    },
    (request) =>
      updateTexts(app.db, authorOf(request), request.params.id, trimTexts(request.body)),
  );

  app.delete<WithId>(
    '/:id',
    {
      config: EDITORS,
      schema: {
        summary: 'Delete a file that no content uses',
        tags: ['media'],
        params: idParamsSchema,
        response: {
          204: { type: 'null', description: 'Deleted' },
          ...refusals,
          404: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      await deleteFile(app.db, authorOf(request), request.params.id);
      return reply.code(204).send();
    },
  );

  app.get<WithId>(
    '/:id/file',
    {
      config: { ...EVERYONE, isFile: true },
      schema: {
        summary: 'Download a file as stored',
        description: 'Images are served as they are shown; documents as an attachment.',
        tags: ['media'],
        params: idParamsSchema,
        response: fileAnswer,
      },
    },
    async (request, reply) => {
      const media = await app.db.media.findUnique({
        where: { id: request.params.id },
        select: { kind: true, contentType: true, fileName: true, data: true },
      });
      if (!media) throw new ApiError(404, 'not_found', 'File not found');
      return sendFile(reply, media, media.kind === 'DOCUMENT' ? media.fileName : undefined);
    },
  );

  app.get<{ Params: { id: string; width: number } }>(
    '/:id/:width',
    {
      config: { ...EVERYONE, isFile: true },
      schema: {
        summary: 'Download a smaller WebP copy of an image',
        tags: ['media'],
        params: {
          type: 'object',
          required: ['id', 'width'],
          properties: {
            id: { type: 'string', maxLength: MAX_ID_LENGTH },
            width: { type: 'integer', enum: [...VERSION_WIDTHS] },
          },
        },
        response: { ...fileAnswer, 400: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const version = await app.db.mediaVersion.findUnique({
        where: { mediaId_width: { mediaId: request.params.id, width: request.params.width } },
        select: { data: true },
      });
      if (!version) throw new ApiError(404, 'not_found', 'No copy of this width');
      return sendFile(reply, { data: version.data, contentType: 'image/webp' });
    },
  );
}
