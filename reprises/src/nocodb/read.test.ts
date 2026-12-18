import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extracts, fakeNocoDb } from './fixtures/nocodb.ts';
import { cents, email, instant, link, links, NocoError, phone, readNocoDb, text, type Row } from './read.ts';

const options = { url: 'https://nocodb.test', token: 'invented-read-only-token', base: 'p_base', sleep: async () => {} };
const row = (value: unknown): Row => ({ id: '1', fields: { value } });

describe('reading NocoDB', () => {
  test('gives every row of every table, page after page, in the order of their ids', async () => {
    const source = extracts();
    assert.deepEqual(await readNocoDb({ ...options, fetch: fakeNocoDb(source) }), source);
  });

  test('only ever reads', async () => {
    const methods = new Set<string>();
    const answer = fakeNocoDb(extracts());
    await readNocoDb({
      ...options,
      fetch: (input, init) => {
        methods.add(init?.method ?? 'GET');
        return answer(input, init);
      },
    });
    assert.deepEqual([...methods], ['GET']);
  });

  test('stops on a table or a column since renamed, naming it', async () => {
    for (const [without, named] of [
      ['CRM - Mandats', 'CRM - Mandats'],
      ['Payé en ligne', 'CRM - Adhésions.Payé en ligne'],
    ] as const) {
      await assert.rejects(readNocoDb({ ...options, fetch: fakeNocoDb(extracts(), { without }) }), (error) => {
        assert.ok(error instanceof NocoError);
        assert.equal(error.message, `missing from the base: ${named}`);
        return true;
      });
    }
  });

  test('stops on a refused token, without printing it', async () => {
    const token = 'another-invented-refused-token';
    await assert.rejects(readNocoDb({ ...options, token, fetch: fakeNocoDb(extracts()) }), (error) => {
      assert.ok(error instanceof NocoError);
      assert.equal(error.message, 'NocoDB did not give the tables of the base: 401');
      return true;
    });
  });

  test('tries again after a passing failure', async () => {
    const answer = fakeNocoDb(extracts());
    let calls = 0;
    const source = await readNocoDb({
      ...options,
      fetch: async (input, init) => ((calls += 1) % 3 === 0 ? new Response(null, { status: 429 }) : answer(input, init)),
    });
    assert.deepEqual(source, extracts());
  });
});

describe('the values of NocoDB', () => {
  test('are read as the site takes them', () => {
    assert.equal(text(row('  Martin '), 'value'), 'Martin');
    assert.equal(text(row('   '), 'value'), null);
    assert.equal(text(row('abcdef'), 'value', 3), 'abc');
    assert.equal(cents(row('10.50'), 'value'), 1050);
    assert.equal(cents(row(19.99), 'value'), 1999);
    assert.equal(cents(row(null), 'value'), null);
    assert.equal(instant(row('2026-09-14 10:00:00+00:00'), 'value'), '2026-09-14T10:00:00.000Z');
    assert.equal(instant(row('2026-09-14 10:00:00'), 'value'), '2026-09-14T10:00:00.000Z');
    assert.equal(instant(row('2026-09-14'), 'value'), '2026-09-14T00:00:00.000Z');
    assert.equal(instant(row('hier'), 'value'), null);
    assert.deepEqual(links(row([{ id: 3 }, { id: 5 }]), 'value'), ['3', '5']);
    assert.equal(link(row({ id: 3, fields: {} }), 'value'), '3');
    assert.equal(link(row(null), 'value'), null);
  });

  test('an unreadable address or phone is left out, and said to be', () => {
    assert.deepEqual(email(row('Camille@Example.org'), 'value'), { value: 'camille@example.org', isUnreadable: false });
    assert.deepEqual(email(row('camille@example'), 'value'), { value: null, isUnreadable: true });
    assert.deepEqual(email(row(''), 'value'), { value: null, isUnreadable: false });
    assert.deepEqual(phone(row('+33 6 12 34 56 78'), 'value'), { value: '+33 6 12 34 56 78', isUnreadable: false });
    assert.deepEqual(phone(row('0612'), 'value'), { value: null, isUnreadable: true });
    assert.deepEqual(phone(row('06 12 34 56 78 (le soir seulement)'), 'value'), { value: null, isUnreadable: true });
  });
});
