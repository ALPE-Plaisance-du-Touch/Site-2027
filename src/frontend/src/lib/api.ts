import 'server-only';
import { headers } from 'next/headers';
import { BASE_URL } from './site';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:4000';
const TIMEOUT_MS = 10_000;

// The session, and the visitor's address: without it, every visitor would share one rate limit.
const FORWARDED_HEADERS = ['cookie', 'x-forwarded-for'];

export interface ApiRequest {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: object;
}

/**
 * Calls the API in the name of the current visitor, from the server. The answer is never cached,
 * since it may be personal.
 *
 * The backend accepts writes from our own origin only, and this function vouches for it: call it
 * for a write from a Server Action, whose origin Next.js checks, never while rendering a page.
 */
export async function callApi(path: `/api/${string}`, { method = 'GET', body }: ApiRequest = {}) {
  const visitor = await headers();
  const outgoing = new Headers({ origin: BASE_URL });
  for (const name of FORWARDED_HEADERS) {
    const value = visitor.get(name);
    if (value) outgoing.set(name, value);
  }
  if (body) outgoing.set('content-type', 'application/json');

  return fetch(`${BACKEND_URL}${path}`, {
    method,
    headers: outgoing,
    body: body && JSON.stringify(body),
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}
