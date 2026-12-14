import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { startJobs } from './jobs/jobs.js';

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;

const config = loadConfig();
const app = await buildApp(config);
let jobs: ReturnType<typeof startJobs> | null = null;

for (const signal of SHUTDOWN_SIGNALS) {
  process.once(signal, () => {
    app.log.info({ signal }, 'Shutting down');
    // A job running finishes first: its run would otherwise stay « running » for an hour.
    void (jobs?.stop() ?? Promise.resolve())
      .then(() => app.close())
      .then(() => process.exit(0));
  });
}

try {
  await app.listen({ host: config.HOST, port: config.PORT });
  jobs = startJobs(app.db, app.jobs, app.log, { enabled: config.JOBS_ENABLED });
} catch (error) {
  app.log.error({ err: error }, 'Failed to start');
  process.exit(1);
}
