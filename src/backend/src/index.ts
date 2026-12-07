import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { scheduleRetention } from './retention/retention.js';

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;

const config = loadConfig();
const app = await buildApp(config);

for (const signal of SHUTDOWN_SIGNALS) {
  process.once(signal, () => {
    app.log.info({ signal }, 'Shutting down');
    void app.close().then(() => process.exit(0));
  });
}

try {
  await app.listen({ host: config.HOST, port: config.PORT });
  scheduleRetention(app);
} catch (error) {
  app.log.error({ err: error }, 'Failed to start');
  process.exit(1);
}
