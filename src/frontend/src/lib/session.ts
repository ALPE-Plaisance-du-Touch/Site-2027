import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { canOpen, type Access } from './access';
import { callApi, type ApiRequest } from './api';
import type { Role, SignedInAccount } from './api-types';
import { TOO_MANY_PATH, refreshPublicReads } from './public-api';

const REFUSED_PATH = '/admin/acces-refuse';
const MISSING_PATH = '/admin/introuvable';

/** True when the browser holds a session, still open or not. */
export async function hasSessionCookie(): Promise<boolean> {
  return (await cookies()).getAll().some(({ name }) => name.endsWith('better-auth.session_token'));
}

/**
 * The signed-in account for a public page, which shows to everyone: null for a visitor, a closed
 * session or an API that does not answer. Calls nothing for a visitor who never signed in.
 */
export const currentAccount = cache(async (): Promise<SignedInAccount | null> => {
  if (!(await hasSessionCookie())) return null;
  try {
    const response = await callApi('/api/session');
    return response.ok ? ((await response.json()) as SignedInAccount) : null;
  } catch {
    return null;
  }
});

/** The signed-in account; anyone else is sent to the sign-in page. Read once per request. */
export const requireAccount = cache(async (): Promise<SignedInAccount> => {
  const response = await callApi('/api/session');
  if (response.status === 401) redirect('/connexion');
  // Too many calls in a minute: say to wait, rather than « Page indisponible ».
  if (response.status === 429) redirect(TOO_MANY_PATH);
  if (!response.ok) throw new Error(`Session not read: status ${response.status}`);
  return (await response.json()) as SignedInAccount;
});

/**
 * To call in every page of the administration, not only in a layout: a layout does not run again
 * when moving between its pages.
 */
export async function requireAccess(access: Access | readonly Access[]): Promise<SignedInAccount> {
  const account = await requireAccount();
  if (!canOpen(account, access)) redirect(REFUSED_PATH);
  return account;
}

export function requireRole(role: Role): Promise<SignedInAccount> {
  return requireAccess(role);
}

type ApiResult<Data> =
  | { ok: true; data: Data }
  /** The message names the field or the files at fault, in English: never shown as is. */
  | { ok: false; error: string; message: string };

/**
 * Calls the API for a signed-in person. A closed session, a missing right or something that no
 * longer exists leads to the page that says so, a failure of the API to the error page. Only the
 * refusals that the screen can explain come back.
 *
 * A redirection rather than notFound(), which leaves the page blank without JavaScript.
 *
 * A write that succeeds refreshes the public reads that show what it changed: writes come from
 * Server Actions only, where this is allowed.
 */
export async function callAsAccount<Data>(
  path: `/api/${string}`,
  request?: ApiRequest & {
    /**
     * False for an autosave: a refresh makes the browser render the page again, which would
     * reset the form being typed in. The save by hand that follows refreshes them.
     */
    refreshPublic?: boolean;
  },
): Promise<ApiResult<Data>> {
  const response = await callApi(path, request);
  if (response.ok) {
    const isWrite = request?.method !== undefined && request.method !== 'GET';
    if (isWrite && request.refreshPublic !== false) refreshPublicReads(path);
    return { ok: true, data: (response.status === 204 ? null : await response.json()) as Data };
  }
  if (response.status === 401) redirect('/connexion');

  const { error, message = '' } = (await response.json().catch(() => ({ error: 'unreadable' }))) as {
    error: string;
    message?: string;
  };
  if (error === 'forbidden') redirect(REFUSED_PATH);
  if (response.status === 404) redirect(MISSING_PATH);
  // A refusal with a reason of its own, such as a person linked to an account, is explained.
  if (![400, 403, 409].includes(response.status)) {
    throw new Error(`API refused the call: status ${response.status}, ${error}`);
  }
  return { ok: false, error, message };
}

/** Reads what a page shows. */
export async function readAsAccount<Data>(path: `/api/${string}`): Promise<Data> {
  const result = await callAsAccount<Data>(path);
  if (result.ok) return result.data;
  throw new Error(`API refused to read: ${result.error}`);
}
