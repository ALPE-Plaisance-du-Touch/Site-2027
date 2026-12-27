'use server';

import { redirect } from 'next/navigation';
import type { Account } from '@/lib/api-types';
import { ROLES } from '@/lib/labels';
import type { PhotoFormState } from '@/components/admin/photo-form';
import { sendPhoto } from '@/lib/photo';
import { callAsAccount } from '@/lib/session';

export interface AccountFormState {
  values: { name: string; email: string; role: string };
  errors: { name?: string; email?: string; role?: string };
}

const INVALID_EMAIL = 'Cette adresse n’est pas valide. Exemple\u00a0: prenom.nom@exemple.fr';

function readForm(form: FormData): AccountFormState {
  const read = (name: string) => String(form.get(name) ?? '').trim();
  const values = { name: read('name'), email: read('email'), role: read('role') };
  return {
    values,
    errors: {
      ...((!values.name || values.name.length > 120) && {
        name: 'Saisissez le nom de la personne, en 120 caractères au plus.',
      }),
      ...(!values.email.includes('@') && { email: INVALID_EMAIL }),
      ...(!ROLES.has(values.role) && { role: 'Choisissez un rôle.' }),
    },
  };
}

async function save(
  method: 'POST' | 'PATCH',
  path: `/api/${string}`,
  done: string,
  form: FormData,
): Promise<AccountFormState> {
  const { values, errors } = readForm(form);
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount<Account>(path, { method, body: values });
  if (result.ok) redirect(`/admin/comptes/${encodeURIComponent(result.data.id)}?fait=${done}`);
  if (result.error === 'email_taken') {
    return { values, errors: { email: 'Un autre compte utilise déjà cette adresse.' } };
  }
  if (result.error === 'last_administrator') {
    return {
      values,
      errors: {
        role: 'C’est le dernier admin technique actif\u00a0: donnez d’abord ce rôle à un autre compte.',
      },
    };
  }
  // The name and the role were checked above: only the address is left to refuse.
  return { values, errors: { email: INVALID_EMAIL } };
}

export async function createAccount(_previous: AccountFormState | null, form: FormData) {
  return save('POST', '/api/accounts', 'compte-cree', form);
}

export async function updateAccount(
  id: string,
  _previous: AccountFormState | null,
  form: FormData,
) {
  return save('PATCH', `/api/accounts/${encodeURIComponent(id)}`, 'compte-modifie', form);
}

export interface LinkFormState {
  guardianId: string;
  error?: string;
}

/** Links the account to a person, or unlinks it with an empty choice. */
export async function linkAccount(
  id: string,
  _previous: LinkFormState | null,
  form: FormData,
): Promise<LinkFormState> {
  const guardianId = String(form.get('guardianId') ?? '');
  const key = encodeURIComponent(id);
  const result = await callAsAccount<Account>(`/api/accounts/${key}`, {
    method: 'PATCH',
    body: { guardianId: guardianId || null },
  });
  if (result.ok) redirect(`/admin/comptes/${key}?fait=compte-lie`);
  return {
    guardianId,
    error:
      result.error === 'guardian_taken'
        ? 'Cette personne est déjà liée à un autre compte.'
        : 'Cette personne n’existe plus. Choisissez-en une autre.',
  };
}

async function act(id: string, action: 'disable' | 'enable', done: string): Promise<never> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/accounts/${key}/${action}`, { method: 'POST' });
  redirect(`/admin/comptes/${key}?${result.ok ? `fait=${done}` : `erreur=${result.error}`}`);
}

export async function disableAccount(id: string): Promise<void> {
  await act(id, 'disable', 'compte-desactive');
}

export async function enableAccount(id: string): Promise<void> {
  await act(id, 'enable', 'compte-reactive');
}

export async function deleteAccount(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/accounts/${key}`, { method: 'DELETE' });
  if (result.ok) redirect('/admin/comptes?fait=compte-supprime');
  redirect(`/admin/comptes/${key}?erreur=${result.error}`);
}

export async function saveAccountPhoto(id: string, _previous: PhotoFormState | null, form: FormData): Promise<PhotoFormState> {
  const key = encodeURIComponent(id);
  const refusal = await sendPhoto(`/api/accounts/${key}/photo`, form);
  if (refusal) return refusal;
  redirect(`/admin/comptes/${key}?fait=photo-modifiee`);
}

export async function removeAccountPhoto(id: string): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/accounts/${key}/photo`, { method: 'DELETE' });
  redirect(`/admin/comptes/${key}?${result.ok ? 'fait=photo-retiree' : `erreur=${result.error}`}`);
}
