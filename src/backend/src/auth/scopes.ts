/**
 * What a token may be allowed to do. A closed list: a route opens itself to tokens by declaring
 * one of these in `config.scope`, and refuses every token otherwise.
 */
export const SCOPES = [
  'accounts:read',
  'audit:read',
  'channels:read',
  'channels:write',
  'content:read',
  'content:write',
  'import:write',
  'management:read',
  'management:write',
  'media:write',
  'reference:read',
  'reference:write',
] as const;

export type Scope = (typeof SCOPES)[number];

/**
 * Writes what only a migration may: history, rights, internal events, decisions. Its token acts for
 * an administrator only, and nothing else in the site opens what it opens.
 */
export const IMPORT_SCOPE = 'import:write' satisfies Scope;
