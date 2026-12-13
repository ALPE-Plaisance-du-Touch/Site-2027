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
  'management:read',
  'management:write',
  'reference:read',
  'reference:write',
] as const;

export type Scope = (typeof SCOPES)[number];
