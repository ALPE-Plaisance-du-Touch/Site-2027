import { z } from 'zod';

// Published in .env.example, so it protects nothing.
const EXAMPLE_AUTH_SECRET = 'local-development-secret-do-not-use-elsewhere';
const MIN_SECRET_LENGTH = 32;

const variables = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Only the origin matters: a path or a trailing slash is dropped.
  PUBLIC_SITE_URL: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:3000')
    .transform((url) => new URL(url).origin),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  AUTH_SECRET: z.string().min(MIN_SECRET_LENGTH),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  SMTP_HOST: z.string(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.stringbool().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string(),
  FIRST_ADMIN_EMAIL: z.email().optional(),
  DEMO_DATA: z.stringbool().default(false),
  // Off while a migration writes: nothing merges or deletes behind it.
  JOBS_ENABLED: z.stringbool().default(true),
  // The weekly reconciliation with HelloAsso: off until both are set.
  HELLOASSO_CLIENT_ID: z.string().optional(),
  HELLOASSO_CLIENT_SECRET: z.string().optional(),
  HELLOASSO_API_URL: z
    .url({ protocol: /^https?$/ })
    .default('https://api.helloasso.com')
    .transform((url) => url.replace(/\/+$/, '')),
  APP_COMMIT: z.string().optional(),
});

/** Variables that only make sense together. */
const PAIRS = [
  ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  ['SMTP_USER', 'SMTP_PASSWORD'],
  ['HELLOASSO_CLIENT_ID', 'HELLOASSO_CLIENT_SECRET'],
] as const;

const configSchema = variables.superRefine((config, context) => {
  const reject = (name: keyof typeof config) =>
    context.addIssue({ code: 'custom', path: [name], message: 'invalid' });

  if (config.NODE_ENV === 'production' && config.AUTH_SECRET === EXAMPLE_AUTH_SECRET) {
    reject('AUTH_SECRET');
  }
  for (const [first, second] of PAIRS) {
    if (config[first] && !config[second]) reject(second);
    if (config[second] && !config[first]) reject(first);
  }
});

export type AppConfig = z.infer<typeof configSchema>;

/**
 * Reads and validates the configuration once, at startup.
 * An invalid environment stops the process instead of surfacing later as a runtime bug.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  // Compose files pass an unset variable as an empty string.
  const provided = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const parsed = configSchema.safeParse(provided);
  if (!parsed.success) {
    // Report variable names only: values may be secrets.
    const invalid = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid environment configuration: ${invalid}`);
  }
  return parsed.data;
}
