import type { FastifyInstance } from 'fastify';
import { AUDIT_ACTIONS, AUDIT_OBJECT_TYPES } from '../audit/audit.js';
import type { AuditAuthorType, Prisma } from '../generated/prisma/client.js';
import { labelOfMandate } from '../reference/mandates.js';
import { labelOfYear } from '../reference/school-years.js';
import { errorResponseSchema } from './errors.js';
import {
  pageQueryProperties,
  pageResponseSchema,
  pageWindow,
  type PageQuery,
} from './pagination.js';

const MAX_ID_LENGTH = 64;

const actionSchema = { type: 'string', enum: AUDIT_ACTIONS } as const;
const objectTypeSchema = { type: 'string', enum: AUDIT_OBJECT_TYPES } as const;
const authorTypeSchema = { type: 'string', enum: ['ACCOUNT', 'TOKEN', 'SYSTEM'] } as const;
const nameSchema = {
  type: ['string', 'null'],
  description: 'Current name, or null when it no longer exists',
} as const;

const entrySchema = {
  type: 'object',
  required: ['id', 'date', 'author', 'action', 'object', 'summary', 'changes'],
  additionalProperties: false,
  properties: {
    id: { type: 'integer' },
    date: { type: 'string', format: 'date-time' },
    author: {
      type: 'object',
      required: ['type', 'id', 'name'],
      additionalProperties: false,
      properties: { type: authorTypeSchema, id: { type: ['string', 'null'] }, name: nameSchema },
    },
    action: actionSchema,
    object: {
      type: 'object',
      required: ['type', 'id', 'name'],
      additionalProperties: false,
      properties: { type: objectTypeSchema, id: { type: 'string' }, name: nameSchema },
    },
    summary: { type: 'string' },
    changes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['field'],
        additionalProperties: false,
        properties: {
          field: { type: 'string' },
          from: { type: ['string', 'null'] },
          to: { type: ['string', 'null'] },
        },
      },
    },
  },
} as const;

interface AuditQuery extends PageQuery {
  from?: string;
  to?: string;
  authorType?: AuditAuthorType;
  authorId?: string;
  action?: string;
  objectType?: string;
}

/** Read only: no route changes or deletes a line, and the database refuses it too. */
export async function auditLogRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: AuditQuery }>(
    '/',
    {
      config: { access: 'ADMIN', scope: 'audit:read' },
      schema: {
        summary: 'Read the audit log, newest first',
        tags: ['audit'],
        querystring: {
          type: 'object',
          properties: {
            from: { type: 'string', format: 'date-time', description: 'Included' },
            to: { type: 'string', format: 'date-time', description: 'Excluded' },
            authorType: authorTypeSchema,
            authorId: { type: 'string', maxLength: MAX_ID_LENGTH },
            action: actionSchema,
            objectType: objectTypeSchema,
            ...pageQueryProperties,
          },
        },
        response: {
          200: pageResponseSchema(entrySchema),
          400: errorResponseSchema,
          401: errorResponseSchema,
          403: errorResponseSchema,
        },
      },
    },
    async (request) => {
      const { from, to, authorType, authorId, action, objectType, page, pageSize } = request.query;
      const where: Prisma.AuditLogWhereInput = {
        ...((from || to) && {
          createdAt: { ...(from && { gte: new Date(from) }), ...(to && { lt: new Date(to) }) },
        }),
        ...(authorType && { authorType }),
        ...(authorId && { authorId }),
        ...(action && { action }),
        ...(objectType && { objectType }),
      };
      const [entries, total] = await Promise.all([
        app.db.auditLog.findMany({
          where,
          orderBy: { id: 'desc' },
          ...pageWindow({ page, pageSize }),
        }),
        app.db.auditLog.count({ where }),
      ]);

      // Names are looked up at reading time: the log itself never holds them.
      const ids = entries.flatMap(({ authorId, objectId }) =>
        authorId ? [authorId, objectId] : [objectId],
      );
      const [accounts, tokens, schoolYears, schools, mandates, guardians, files, pages, actions, news, events, places, redirects] =
        await Promise.all([
        app.db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
        app.db.apiToken.findMany({
          where: { id: { in: ids } },
          select: { id: true, label: true },
        }),
        app.db.schoolYear.findMany({
          where: { id: { in: ids } },
          select: { id: true, firstYear: true },
        }),
        app.db.school.findMany({
          where: { id: { in: ids } },
          select: { id: true, shortName: true },
        }),
        app.db.mandate.findMany({
          where: { id: { in: ids } },
          select: { id: true, function: true, schoolYear: { select: { firstYear: true } } },
        }),
        // No scope opens guardians, so a token must not learn their names here either.
        request.apiToken
          ? []
          : app.db.guardian.findMany({
              where: { id: { in: ids } },
              select: { id: true, firstName: true, lastName: true },
            }),
        // Nor the media library.
        request.apiToken
          ? []
          : app.db.media.findMany({ where: { id: { in: ids } }, select: { id: true, fileName: true } }),
        app.db.page.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } }),
        app.db.contentAction.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
        app.db.news.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } }),
        app.db.event.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } }),
        app.db.place.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }),
        app.db.redirect.findMany({ where: { id: { in: ids } }, select: { id: true, source: true } }),
      ]);
      const nameById = new Map([
        ...accounts.map(({ id, name }) => [id, name] as const),
        ...tokens.map(({ id, label }) => [id, label] as const),
        ...schoolYears.map(({ id, firstYear }) => [id, labelOfYear(firstYear)] as const),
        ...schools.map(({ id, shortName }) => [id, shortName] as const),
        ...mandates.map((mandate) => [mandate.id, labelOfMandate(mandate)] as const),
        ...guardians.map(({ id, firstName, lastName }) => [id, `${firstName} ${lastName}`] as const),
        ...files.map(({ id, fileName }) => [id, fileName] as const),
        ...[...pages, ...news, ...events].map(({ id, title }) => [id, title] as const),
        ...[...actions, ...places].map(({ id, name }) => [id, name] as const),
        ...redirects.map(({ id, source }) => [id, source] as const),
      ]);

      const items = entries.map((entry) => ({
        id: entry.id,
        date: entry.createdAt.toISOString(),
        author: {
          type: entry.authorType,
          id: entry.authorId,
          name: nameById.get(entry.authorId ?? '') ?? null,
        },
        action: entry.action,
        object: {
          type: entry.objectType,
          id: entry.objectId,
          name: nameById.get(entry.objectId) ?? null,
        },
        summary: entry.summary,
        changes: entry.changes ?? [],
      }));
      return { items, total, page, pageSize };
    },
  );
}
