import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { canOpen, type Access } from './access';
import { callApi, type ApiRequest } from './api';
import type { Role, SignedInAccount } from './api-types';

const REFUSED_PATH = '/admin/acces-refuse';
const MISSING_PATH = '/admin/introuvable';

/** The signed-in account; anyone else is sent to the sign-in page. Read once per request. */
export const requireAccount = cache(async (): Promise<SignedInAccount> => {
  const response = await callApi('/api/session');
  if (response.status === 401) redirect('/connexion');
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
 */
export async function callAsAccount<Data>(
  path: `/api/${string}`,
  request?: ApiRequest,
): Promise<ApiResult<Data>> {
  const response = await callApi(path, request);
  if (response.ok) {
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
