import type { FastifyBaseLogger } from 'fastify';
import { writeWithAudit } from '../audit/audit.js';
import type { Database } from '../db.js';
import type { JobRunStatus, Prisma } from '../generated/prisma/client.js';

/**
 * Scheduled work, inside the backend. Each job has a period; a run is claimed under a database lock
 * and recorded, so that one run succeeds per period whatever the restarts or the instances. A run
 * that failed, or that never finished, is tried again at the next tick.
 */

const SYSTEM = { type: 'SYSTEM' } as const;
// One lock for every claim: claims are short, and never wait on anything else.
const JOBS_LOCK = 2027_04;
const TICK_MS = 10 * 60 * 1000;
// A run still « running » after this long died with its process.
const STALE_AFTER_MS = 60 * 60 * 1000;

export interface JobOutcome {
  status: Extract<JobRunStatus, 'SUCCEEDED' | 'SKIPPED'>;
  /** Counts and identifiers only. */
  summary?: Prisma.InputJsonValue;
  message?: string;
}

export interface Job {
  name: string;
  /** The period `now` falls in, or null when the job is not due yet in it. */
  periodOf(now: Date): string | null;
  run(now: Date): Promise<JobOutcome>;
}

const PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The day (2026-12-14), hour and weekday (0 for Monday) in Paris. */
export function parisClock(now: Date): { day: string; hour: number; weekday: number } {
  const parts = Object.fromEntries(PARIS.formatToParts(now).map(({ type, value }) => [type, value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    weekday: WEEKDAYS.indexOf(parts.weekday ?? ''),
  };
}

/** Every day in Paris, from the first tick of the day. */
export const daily = (now: Date): string => parisClock(now).day;

/**
 * Every week, from Monday at `hour` in Paris: the period is that Monday. Missed, the run happens
 * later in the week.
 */
export function weeklyFromMonday(hour: number) {
  return (now: Date): string | null => {
    const { day, hour: current, weekday } = parisClock(now);
    if (weekday === 0 && current < hour) return null;
    const monday = new Date(`${day}T12:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - weekday);
    return monday.toISOString().slice(0, 10);
  };
}

/** Claims the period's run, or says it is done or running elsewhere. */
async function claim(db: Database, job: string, period: string, now: Date): Promise<string | null> {
  return writeWithAudit(db, SYSTEM, async (tx, audit) => {
    // The runs are their own record.
    audit.nothingToRecord();
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${JOBS_LOCK}::bigint)`;
    const busy = await tx.jobRun.count({
      where: {
        job,
        period,
        OR: [
          { status: { in: ['SUCCEEDED', 'SKIPPED'] } },
          { status: 'RUNNING', startedAt: { gt: new Date(now.getTime() - STALE_AFTER_MS) } },
        ],
      },
    });
    if (busy > 0) return null;
    const { id } = await tx.jobRun.create({ data: { job, period, startedAt: now }, select: { id: true } });
    return id;
  });
}

async function finish(db: Database, id: string, data: Prisma.JobRunUpdateInput): Promise<void> {
  await writeWithAudit(db, SYSTEM, async (tx, audit) => {
    audit.nothingToRecord();
    await tx.jobRun.update({ where: { id }, data: { ...data, endedAt: new Date() } });
  });
}

/** Runs every job due now and not yet done in its period, one after the other. */
export async function runDueJobs(db: Database, jobs: Job[], log: FastifyBaseLogger, now = new Date()): Promise<void> {
  for (const job of jobs) {
    const period = job.periodOf(now);
    if (!period) continue;
    const id = await claim(db, job.name, period, now);
    if (!id) continue;
    try {
      const { status, summary, message } = await job.run(now);
      await finish(db, id, { status, ...(summary !== undefined && { summary }), message: message ?? null });
      log.info({ job: job.name, period, status }, 'Scheduled job done');
    } catch (error) {
      // Neither the message nor the stack: they may quote an answer, an address or a secret.
      log.error({ job: job.name, period, errorName: error instanceof Error ? error.name : 'unknown' }, 'Scheduled job failed');
      await finish(db, id, { status: 'FAILED', message: error instanceof JobError ? error.message : 'Erreur inattendue.' });
    }
  }
}

/** A failure worded for the back-office: it never quotes what another service answered. */
export class JobError extends Error {
  override name = 'JobError';
}

/** Ticks now, then every ten minutes, until `stop`, unless the jobs are paused: then none runs until a restart. */
export function startJobs(
  db: Database,
  jobs: Job[],
  log: FastifyBaseLogger,
  { enabled }: { enabled: boolean },
): { stop(): Promise<void> } {
  if (!enabled) {
    log.warn('Scheduled jobs are paused (JOBS_ENABLED=false)');
    return { stop: () => Promise.resolve() };
  }
  let running: Promise<void> = Promise.resolve();
  const tick = () => {
    running = running.then(() => runDueJobs(db, jobs, log)).catch((error: unknown) => {
      log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'Scheduled jobs not run');
    });
  };
  tick();
  const timer = setInterval(tick, TICK_MS);
  timer.unref();
  return {
    async stop() {
      clearInterval(timer);
      await running;
    },
  };
}
