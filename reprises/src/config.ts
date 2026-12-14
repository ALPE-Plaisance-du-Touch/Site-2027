import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

/** Where every run reads its settings: git-ignored, and refused to agents' Read tool. */
export const ENV_FILE = new URL('../.env', import.meta.url);

const RULES = {
  SITE_URL: originRule,
  SITE_TOKEN: (value: string) => /^alpe_[\w-]{20,}$/.test(value),
  SITE_VERSION: (value: string) => /^\d+\.\d+\.\d+$/.test(value),
  WORDPRESS_URL: originRule,
  WORDPRESS_USER: (value: string) => value.trim() !== '',
  WORDPRESS_APP_PASSWORD: (value: string) => /^[A-Za-z0-9 ]{16,}$/.test(value),
  NOCODB_URL: originRule,
  NOCODB_TOKEN: (value: string) => /^\S{20,}$/.test(value),
  NOCODB_BASE: (value: string) => /^[\w-]+$/.test(value),
} satisfies Record<string, (value: string) => boolean>;

export type Setting = keyof typeof RULES;
export type Settings<Needed extends Setting> = Readonly<Record<Needed, string>>;

/** The site and its token: what every run needs. */
export const SITE_SETTINGS = ['SITE_URL', 'SITE_TOKEN', 'SITE_VERSION'] as const;

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/**
 * Checks the settings a run needs, before any call. A failure names the variables, never
 * their values: an error message ends up in a terminal, sometimes in a conversation.
 */
export function checkSettings<Needed extends Setting>(
  values: Readonly<Record<string, string | undefined>>,
  needed: readonly Needed[],
): Settings<Needed> {
  const missing = needed.filter((name) => !values[name]?.trim());
  const malformed = needed.filter((name) => !missing.includes(name) && !RULES[name](values[name]!));
  const problems = [
    ...(missing.length ? [`missing: ${missing.join(', ')}`] : []),
    ...(malformed.length ? [`malformed: ${malformed.join(', ')}`] : []),
  ];
  if (problems.length) throw new ConfigError(`reprises/.env: ${problems.join('; ')}`);

  return Object.fromEntries(
    needed.map((name) => [name, name.endsWith('_URL') ? new URL(values[name]!).origin : values[name]!]),
  ) as Settings<Needed>;
}

/** Reads `reprises/.env` without putting it in `process.env`, then checks it. */
export function loadSettings<Needed extends Setting>(
  needed: readonly Needed[],
  file: URL = ENV_FILE,
): Settings<Needed> {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    throw new ConfigError('reprises/.env not found: copy reprises/.env.example and fill it in');
  }
  return checkSettings(parseEnv(text), needed);
}

/**
 * An origin, with nothing after it, and encrypted unless it is this computer: a token or a
 * password would otherwise cross the network in clear.
 */
function originRule(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}
