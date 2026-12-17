import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Report, safe, UnsafeReportError } from './report.ts';

describe('the report of a run', () => {
  test('gives counts per kind and the source ids of what needs a person', () => {
    const report = new Report();
    report.count('pages', 'read', 3);
    report.count('pages', 'created', 2);
    report.count('pages', 'skipped');
    report.count('news', 'read');
    report.count('news', 'updated');
    report.refused('news', 412, '409 slug_taken');
    report.list('news', 'fete-ecole-2019', 'draft: image without alternative text');

    assert.equal(
      report.render(),
      [
        'pages: read 3, created 2, updated 0, skipped 1, refused 0',
        'news: read 1, created 0, updated 1, skipped 0, refused 1',
        '  412: 409 slug_taken',
        '  fete-ecole-2019: draft: image without alternative text',
      ].join('\n'),
    );
  });

  test('counts by reason the rows a rule leaves out, as read', () => {
    const report = new Report();
    report.leave('families', 'past retention');
    report.leave('families', 'past retention');
    report.leave('families', 'no school year');
    assert.deepEqual(report.leftOut('families'), { 'past retention': 2, 'no school year': 1 });
    assert.equal(
      report.render(),
      [
        'families: read 3, created 0, updated 0, skipped 0, refused 0',
        '  2 left out: past retention',
        '  1 left out: no school year',
      ].join('\n'),
    );
    assert.throws(() => report.leave('families', 'jean@example.org'), UnsafeReportError);
  });

  test('refuses a value that looks like an address or a phone, without printing it', () => {
    for (const value of ['jean.dupont@example.org', '06 12 34 56 78', '0612345678', '06.12.34.56.78', '+33 6 12 34 56 78']) {
      assert.throws(() => safe(value), (error) => {
        assert.ok(error instanceof UnsafeReportError);
        assert.ok(!error.message.includes(value));
        return true;
      });
    }
    const report = new Report();
    assert.throws(() => report.list('people', 12, 'parent jean@example.org'), UnsafeReportError);
    assert.throws(() => report.refused('people', '0561234567', '400 invalid_body'), UnsafeReportError);
    assert.equal(report.render(), '');
  });

  test('accepts identifiers, slugs, dates and codes', () => {
    for (const value of [412, 'rec4f2a9b0c1d2e3', 'forum-des-metiers-2024', '2024-10-12', '409 helloasso_ref_taken', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'a1b2c301-2345-4678-9abc-ef1234567890']) {
      assert.equal(safe(value), String(value));
    }
  });
});
