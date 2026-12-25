'use server';

import { redirect } from 'next/navigation';
import type { ApiToken } from '@/lib/api-types';
import { SCOPES } from '@/lib/labels';
import { callAsAccount } from '@/lib/session';
import { LIFETIMES } from './lifetimes';

export type TokenFormState =
  | {
      created: false;
      values: { label: string; scopes: string[]; lifetime: string };
      errors: { label?: string; scopes?: string; lifetime?: string };
    }
  /** The only time the secret leaves the API: it goes into the answer to the form, nowhere else. */
  | { created: true; label: string; expiresAt: string; secret: string };

export async function createToken(
  _previous: TokenFormState | null,
  form: FormData,
): Promise<TokenFormState> {
  const values = {
    label: String(form.get('label') ?? '').trim(),
    scopes: form.getAll('scopes').map(String),
    lifetime: String(form.get('lifetime') ?? ''),
  };
  const areScopesValid =
    values.scopes.length > 0 && values.scopes.every((scope) => SCOPES.has(scope));
  const errors = {
    ...((!values.label || values.label.length > 80) && {
      label: 'Saisissez un nom, en 80 caractères au plus. Exemple\u00a0: reprise du WordPress',
    }),
    ...(!areScopesValid && { scopes: 'Choisissez au moins une autorisation.' }),
    ...(!LIFETIMES.has(values.lifetime) && { lifetime: 'Choisissez une durée.' }),
  };
  if (Object.keys(errors).length > 0) return { created: false, values, errors };

  const result = await callAsAccount<ApiToken & { token: string }>('/api/api-tokens', {
    method: 'POST',
    body: {
      label: values.label,
      scopes: values.scopes,
      expiresInDays: Number(values.lifetime),
    },
  });
  if (!result.ok) throw new Error(`API token refused: ${result.error}`);
  const { label, expiresAt, token } = result.data;
  return { created: true, label, expiresAt, secret: token };
}

export async function revokeToken(id: string): Promise<void> {
  const path = `/api/api-tokens/${encodeURIComponent(id)}/revoke` as const;
  const result = await callAsAccount(path, { method: 'POST' });
  if (!result.ok) throw new Error(`API token not revoked: ${result.error}`);
  redirect('/admin/jetons?fait=jeton-revoque');
}

/** The only time the notification address is shown: in the answer to the form, nowhere else. */
export type AddressState = { url: string } | { error: string };

export async function renewNotificationAddress(): Promise<AddressState> {
  const result = await callAsAccount<{ url: string }>('/api/helloasso/secret', { method: 'POST' });
  return result.ok ? { url: result.data.url } : { error: 'Le site n’a pas pu créer l’adresse. Réessayez.' };
}
