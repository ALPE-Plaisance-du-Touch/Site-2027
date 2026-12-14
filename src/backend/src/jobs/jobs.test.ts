import type { FastifyBaseLogger } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startEmpty, type TestContext } from '../testing/callers.js';
import { loadConfig } from '../config.js';
import { daily, parisClock, runDueJobs, startJobs, weeklyFromMonday, type Job } from './jobs.js';

/** A log that keeps what it is given, to check that nothing leaks into it. */
function memoryLog() {
  const lines: unknown[] = [];
  const keep = (entry: unknown) => {
    lines.push(entry);
  };
  return { lines, log: { info: keep, error: keep, warn: keep } as unknown as FastifyBaseLogger };
}

describe('periods', () => {
  it('read the day and the week in Paris', () => {
    // 23:30 on Sunday in UTC is already Monday in Paris.
    expect(parisClock(new Date('2026-12-13T23:30:00Z'))).toEqual({ day: '2026-12-14', hour: 0, weekday: 0 });
    expect(daily(new Date('2026-12-13T23:30:00Z'))).toBe('2026-12-14');

    const weekly = weeklyFromMonday(2);
    expect(weekly(new Date('2026-12-14T00:30:00Z'))).toBeNull();
    expect(weekly(new Date('2026-12-14T01:30:00Z'))).toBe('2026-12-14');
    expect(weekly(new Date('2026-12-17T12:00:00Z'))).toBe('2026-12-14');
    expect(weekly(new Date('2026-12-20T22:00:00Z'))).toBe('2026-12-14');
    expect(weekly(new Date('2026-12-21T02:00:00Z'))).toBe('2026-12-21');
  });
});

describe('the job runner', () => {
  let context: TestContext;

  beforeEach(async () => {
    context = await startEmpty();
  });

  afterEach(async () => {
    await context.app.close();
  });

  /** A job that counts its runs, and fails while asked to. */
  function countingJob(failures = 0) {
    const state = { runs: 0, failures };
    const job: Job = {
      name: 'essai',
      periodOf: daily,
      async run() {
        state.runs += 1;
        if (state.failures > 0) {
          state.failures -= 1;
          throw new Error('Refused by https://user:password@example.org');
        }
        return { status: 'SUCCEEDED', summary: { done: 1 } };
      },
    };
    return { job, state };
  }

  it('runs nothing while the jobs are paused for a migration', async () => {
    const { job, state } = countingJob();
    const { log } = memoryLog();
    const { JOBS_ENABLED } = loadConfig({ DATABASE_URL: 'postgres://localhost/x', AUTH_SECRET: 'x'.repeat(32), SMTP_HOST: 'x', MAIL_FROM: 'x', JOBS_ENABLED: 'false' });
    expect(JOBS_ENABLED).toBe(false);
    await startJobs(context.app.db, [job], log, { enabled: JOBS_ENABLED }).stop();
    expect(state.runs).toBe(0);
    expect(await context.app.db.jobRun.count()).toBe(0);
  });

  it('runs a job once in its period, whatever the restarts', async () => {
    const { job, state } = countingJob();
    const { log } = memoryLog();
    const monday = new Date('2026-12-14T08:00:00Z');
    await runDueJobs(context.app.db, [job], log, monday);
    await runDueJobs(context.app.db, [job], log, new Date('2026-12-14T15:00:00Z'));
    // Two runners side by side, as two instances would be.
    await Promise.all([runDueJobs(context.app.db, [job], log, monday), runDueJobs(context.app.db, [job], log, monday)]);
    expect(state.runs).toBe(1);

    await runDueJobs(context.app.db, [job], log, new Date('2026-12-15T08:00:00Z'));
    expect(state.runs).toBe(2);
    const runs = await context.app.db.jobRun.findMany({ orderBy: { startedAt: 'asc' } });
    expect(runs.map(({ period, status }) => [period, status])).toEqual([
      ['2026-12-14', 'SUCCEEDED'],
      ['2026-12-15', 'SUCCEEDED'],
    ]);
  });

  it('tries a failed run again at the next tick, logging no detail of the failure', async () => {
    const { job, state } = countingJob(1);
    const { log, lines } = memoryLog();
    const now = new Date('2026-12-14T08:00:00Z');
    await runDueJobs(context.app.db, [job], log, now);
    await runDueJobs(context.app.db, [job], log, new Date(now.getTime() + 10 * 60 * 1000));
    expect(state.runs).toBe(2);
    const runs = await context.app.db.jobRun.findMany({ orderBy: { startedAt: 'asc' } });
    expect(runs.map(({ status }) => status)).toEqual(['FAILED', 'SUCCEEDED']);
    expect(runs[0]?.message).toBe('Erreur inattendue.');
    expect(JSON.stringify(lines)).not.toContain('password');
  });

  it('runs again a run left « running » by a process that died', async () => {
    const { job, state } = countingJob();
    await context.app.db.jobRun.create({ data: { job: 'essai', period: '2026-12-14', startedAt: new Date('2026-12-14T06:00:00Z') } });
    const { log } = memoryLog();
    await runDueJobs(context.app.db, [job], log, new Date('2026-12-14T06:30:00Z'));
    expect(state.runs).toBe(0);
    await runDueJobs(context.app.db, [job], log, new Date('2026-12-14T08:00:00Z'));
    expect(state.runs).toBe(1);
  });

  it('applies the retention once a day', async () => {
    const retention = context.app.jobs.find(({ name }) => name === 'retention');
    expect(retention).toBeDefined();
    const { log } = memoryLog();
    const now = new Date('2026-12-14T08:00:00Z');
    await runDueJobs(context.app.db, [retention as Job], log, now);
    await runDueJobs(context.app.db, [retention as Job], log, new Date('2026-12-14T20:00:00Z'));
    const runs = await context.app.db.jobRun.findMany({ where: { job: 'retention' } });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'SUCCEEDED', summary: { sessions: 0, guardians: 0 } });
  });
});
