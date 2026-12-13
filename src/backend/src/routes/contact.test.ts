import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Email, Mailer } from '../mail/mailer.js';
import { currentFirstYear } from '../reference/school-years.js';
import {
  call,
  insertAccount,
  insertBureauMember,
  signIn,
  startEmpty,
  type TestContext,
} from '../testing/callers.js';
import { buildTestApp } from '../testing/test-app.js';
import { MIN_FILLING_MS } from './contact.js';

const GENERAL = 'contact@alpe.example.org';
const PAST = new Date('2020-01-01T00:00:00Z');
const EMPTY = { type: 'doc', content: [] };

interface Summary {
  id: string;
  name: string;
  subject: string;
  state: string;
}

describe('contact form', () => {
  let context: TestContext;

  beforeEach(async () => {
    context = await startEmpty();
    const { db } = context.app;
    await db.contentAction.createMany({
      data: [
        {
          name: 'Bourse aux vêtements',
          slug: 'bourse',
          summary: 'Vendre et acheter.',
          position: 1,
          body: EMPTY,
          contactEmails: ['bourse@alpe.example.org', 'vetements@alpe.example.org'],
          state: 'PUBLISHED',
          publishedAt: PAST,
        },
        { name: 'Forum', slug: 'forum', summary: 'Des métiers.', position: 2, body: EMPTY, state: 'PUBLISHED', publishedAt: PAST },
        { name: 'Brouillon', slug: 'brouillon', summary: 'Pas encore.', position: 3, body: EMPTY },
      ],
    });
    await db.school.create({
      data: { shortName: 'Collège Monestié', fullName: 'Collège Monestié', slug: 'college', type: 'MIDDLE', town: 'Plaisance du Touch' },
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const setGeneral = () => context.app.db.settings.create({ data: { contactEmail: GENERAL } });

  let visitor = 0;
  /** Each call comes from a visitor of its own, unless one is given. */
  const send = (payload: object, remoteAddress = `203.0.113.${++visitor % 250}`) =>
    call(context, null, {
      method: 'POST',
      url: '/api/contact',
      remoteAddress,
      payload: {
        name: 'Camille Martin',
        email: 'camille@example.org',
        topic: 'OTHER',
        message: 'Bonjour,\n\nune question.',
        startedAt: Date.now() - MIN_FILLING_MS - 1000,
        ...payload,
      },
    });

  it('mails a message about an action to its addresses, the general one in copy', async () => {
    await setGeneral();
    const sent = await send({ topic: 'ACTION', action: 'bourse', message: 'Quand a lieu la <b>bourse</b> ?' });
    expect(sent.statusCode).toBe(202);

    const [stored] = await context.app.db.contactMessage.findMany();
    expect(stored).toMatchObject({
      state: 'TO_HANDLE',
      subject: 'Bourse aux vêtements',
      mailedTo: ['bourse@alpe.example.org', 'vetements@alpe.example.org', GENERAL],
    });
    const [email] = context.mailer.sent;
    expect(email).toMatchObject({
      to: ['bourse@alpe.example.org', 'vetements@alpe.example.org'],
      cc: [GENERAL],
      replyTo: { name: 'Camille Martin', address: 'camille@example.org' },
      subject: 'Message du site : Bourse aux vêtements',
    });
    expect(email?.html).toContain('&lt;b&gt;bourse&lt;/b&gt;');
    expect(email?.html).not.toContain('<b>bourse');
    expect(email?.text).toContain(`http://localhost:3000/admin/messages/${stored?.id}`);
  });

  it('mails a message about a school or a general topic to the general address alone', async () => {
    await setGeneral();
    expect((await send({ topic: 'SCHOOL', school: 'college' })).statusCode).toBe(202);
    expect((await send({ topic: 'MEMBERSHIP' })).statusCode).toBe(202);
    expect((await send({ topic: 'ACTION', action: 'forum' })).statusCode).toBe(202);

    expect(context.mailer.sent.map(({ to, cc, subject }) => ({ to, cc, subject }))).toEqual([
      { to: [GENERAL], cc: undefined, subject: 'Message du site : Collège Monestié' },
      { to: [GENERAL], cc: undefined, subject: 'Message du site : L’adhésion' },
      { to: [GENERAL], cc: undefined, subject: 'Message du site : Forum' },
    ]);
  });

  it('mails a message about a school to its list of the year, the general address in copy', async () => {
    await setGeneral();
    const { db } = context.app;
    const school = await db.school.findUniqueOrThrow({ where: { slug: 'college' } });
    const thisYear = await db.schoolYear.create({ data: { firstYear: currentFirstYear() } });
    const lastYear = await db.schoolYear.create({ data: { firstYear: currentFirstYear() - 1 } });
    await db.electoralList.create({ data: { schoolId: school.id, schoolYearId: lastYear.id, contactEmails: ['ancienne@alpe.example.org'] } });
    await db.electoralList.create({ data: { schoolId: school.id, schoolYearId: thisYear.id, contactEmails: ['liste.college@alpe.example.org'] } });

    expect((await send({ topic: 'SCHOOL', school: 'college' })).statusCode).toBe(202);
    expect(context.mailer.sent.map(({ to, cc }) => ({ to, cc }))).toEqual([{ to: ['liste.college@alpe.example.org'], cc: [GENERAL] }]);
  });

  it('keeps a message that nobody could be mailed', async () => {
    expect((await send({ topic: 'ASSOCIATION' })).statusCode).toBe(202);
    expect(context.mailer.sent).toHaveLength(0);
    const [stored] = await context.app.db.contactMessage.findMany();
    expect(stored).toMatchObject({ subject: 'L’association', mailedTo: [] });
  });

  it('keeps a message whose delivery failed', async () => {
    await context.app.close();
    const failing: Mailer = {
      send: (_email: Email) => Promise.reject(Object.assign(new Error('refused for camille@example.org'), { responseCode: 550 })),
    };
    // The same database, its action and school included.
    context = { app: await buildTestApp({}, { mailer: failing }), mailer: context.mailer };
    await setGeneral();

    expect((await send({})).statusCode).toBe(202);
    const [stored] = await context.app.db.contactMessage.findMany();
    expect(stored?.mailedTo).toEqual([]);
  });

  it('refuses a subject the site does not show', async () => {
    for (const payload of [
      { topic: 'ACTION', action: 'brouillon' },
      { topic: 'ACTION' },
      { topic: 'SCHOOL', school: 'inconnu' },
      { topic: 'OTHER', action: 'bourse' },
    ]) {
      const refused = await send(payload);
      expect(refused.statusCode, JSON.stringify(payload)).toBe(400);
      expect(refused.json()).toMatchObject({ error: 'unknown_subject' });
    }
    expect(await context.app.db.contactMessage.count()).toBe(0);
  });

  it('refuses robots: the hidden field filled, or the form sent too fast', async () => {
    await setGeneral();
    const filled = await send({ website: 'https://spam.example.org' });
    const fast = await send({ startedAt: Date.now() - 500 });
    const future = await send({ startedAt: Date.now() + 60_000 });
    for (const refused of [filled, fast, future]) {
      expect(refused.statusCode).toBe(400);
      expect(refused.json()).toMatchObject({ error: 'refused' });
    }
    expect(await context.app.db.contactMessage.count()).toBe(0);
    expect(context.mailer.sent).toHaveLength(0);
  });

  it('refuses a sixth message from one address within 15 minutes', async () => {
    await setGeneral();
    for (let count = 0; count < 5; count += 1) {
      expect((await send({ email: count % 2 ? 'Camille@Example.org' : 'camille@example.org' })).statusCode).toBe(202);
    }
    const refused = await send({});
    expect(refused.statusCode).toBe(429);
    expect(refused.headers['retry-after']).toBeDefined();
    expect(await context.app.db.contactMessage.count()).toBe(5);
    expect(context.mailer.sent).toHaveLength(5);
    expect((await send({ email: 'dominique@example.org' })).statusCode).toBe(202);
  });

  it('refuses a twenty-first message from one visitor within 15 minutes', async () => {
    for (let count = 0; count < 20; count += 1) {
      expect((await send({ email: `parent${count}@example.org` }, '198.51.100.7')).statusCode).toBe(202);
    }
    expect((await send({ email: 'autre@example.org' }, '198.51.100.7')).statusCode).toBe(429);
    expect(await context.app.db.contactMessage.count()).toBe(20);
  });

  it('refuses a message sent from another site', async () => {
    const refused = await context.app.inject({
      method: 'POST',
      url: '/api/contact',
      headers: { origin: 'https://evil.example.org' },
      payload: { name: 'X', email: 'x@example.org', topic: 'OTHER', message: 'X', startedAt: 0 },
    });
    expect(refused.statusCode).toBe(403);
  });
});

describe('contact inbox', () => {
  let context: TestContext;
  let editor: string;
  let bureau: string;

  beforeEach(async () => {
    context = await startEmpty();
    await insertAccount(context, 'editor', 'EDITOR');
    await insertBureauMember(context, 'bureau');
    editor = await signIn(context, 'editor@example.org');
    bureau = await signIn(context, 'bureau@example.org');
    await context.app.db.contactMessage.createMany({
      data: [
        { id: 'first', name: 'Camille', email: 'camille@example.org', topic: 'OTHER', subject: 'Autre sujet', message: 'Un', receivedAt: new Date('2026-12-01T10:00:00Z') },
        { id: 'second', name: 'Dominique', email: 'dominique@example.org', topic: 'MEMBERSHIP', subject: 'L’adhésion', message: 'Deux', receivedAt: new Date('2026-12-02T10:00:00Z') },
      ],
    });
  });

  afterEach(async () => {
    await context.app.close();
  });

  const list = (cookie: string, query = '') => call(context, cookie, { url: `/api/contact-messages${query}` });

  it('lists the messages to handle, newest first, with their count', async () => {
    const listed = await list(editor);
    expect(listed.json()).toMatchObject({ total: 2, toHandle: 2, page: 1 });
    expect(listed.json<{ items: Summary[] }>().items.map(({ id }) => id)).toEqual(['second', 'first']);

    const filtered = await list(editor, '?topic=MEMBERSHIP');
    expect(filtered.json<{ items: Summary[] }>().items.map(({ id }) => id)).toEqual(['second']);
  });

  it('moves a handled message to « Traités », with who handled it and when', async () => {
    const handled = await call(context, bureau, { method: 'POST', url: '/api/contact-messages/first/handle' });
    expect(handled.statusCode).toBe(200);
    expect(handled.json()).toMatchObject({
      state: 'HANDLED',
      handledBy: { id: 'bureau', name: 'Personne bureau' },
      message: 'Un',
      mailedTo: [],
    });
    expect(handled.json<{ handledAt: string }>().handledAt).toEqual(expect.any(String));

    expect((await list(editor)).json()).toMatchObject({ total: 1, toHandle: 1 });
    const done = await list(editor, '?state=HANDLED');
    expect(done.json<{ items: Summary[] }>().items.map(({ id }) => id)).toEqual(['first']);

    // Twice changes nothing, and the log says it once, with no name nor address.
    await call(context, editor, { method: 'POST', url: '/api/contact-messages/first/handle' });
    const lines = await context.app.db.auditLog.findMany({ where: { objectType: 'CONTACT_MESSAGE' } });
    expect(lines).toEqual([expect.objectContaining({ authorId: 'bureau', objectId: 'first', summary: 'Message de contact traité' })]);
    expect((await call(context, editor, { url: '/api/contact-messages/first' })).json()).toMatchObject({
      handledBy: { id: 'bureau' },
    });
  });

  it('are deleted by an administrator only, with a line in the log', async () => {
    await insertAccount(context, 'admin', 'ADMIN');
    const admin = await signIn(context, 'admin@example.org');
    expect((await call(context, editor, { method: 'DELETE', url: '/api/contact-messages/first' })).statusCode).toBe(403);
    expect((await call(context, admin, { method: 'DELETE', url: '/api/contact-messages/first' })).statusCode).toBe(204);
    expect((await list(editor)).json()).toMatchObject({ total: 1 });
    const line = await context.app.db.auditLog.findFirst({ where: { objectType: 'CONTACT_MESSAGE', action: 'DELETE' } });
    expect(line).toMatchObject({ objectId: 'first', summary: 'Message de contact supprimé' });
  });
});
