'use server';

import { redirect } from 'next/navigation';
import { signOut } from '@/app/admin/actions';
import type { PhotoFormState } from '@/components/admin/photo-form';
import { sendPhoto } from '@/lib/photo';
import { callAsAccount } from '@/lib/session';

const PATH = '/mon-compte';
const MAX_NAME_LENGTH = 120;

export interface NameFormState {
  name: string;
  error?: string;
}

export async function renameMyself(_previous: NameFormState | null, form: FormData): Promise<NameFormState> {
  const name = String(form.get('name') ?? '').trim();
  const error = `Saisissez votre nom, en ${MAX_NAME_LENGTH} caractères au plus.`;
  if (!name || name.length > MAX_NAME_LENGTH) return { name, error };
  const result = await callAsAccount('/api/my-account', { method: 'PATCH', body: { name } });
  if (result.ok) redirect(`${PATH}?fait=nom-modifie`);
  return { name, error };
}

export async function saveMyPhoto(_previous: PhotoFormState | null, form: FormData): Promise<PhotoFormState> {
  const refusal = await sendPhoto('/api/my-account/photo', form);
  if (refusal) return refusal;
  redirect(`${PATH}?fait=photo-modifiee`);
}

export async function removeMyPhoto(): Promise<void> {
  const result = await callAsAccount('/api/my-account/photo', { method: 'DELETE' });
  redirect(result.ok ? `${PATH}?fait=photo-retiree` : `${PATH}?erreur=${result.error}`);
}

export async function setDisplayConsent(mandateId: string, displayConsent: boolean, isCurrent: boolean): Promise<void> {
  const result = await callAsAccount(`/api/my-account/mandates/${encodeURIComponent(mandateId)}/display-consent`, {
    method: 'PUT',
    body: { displayConsent },
  });
  const done = !displayConsent ? 'accord-retire' : isCurrent ? 'accord-donne' : 'accord-prochain';
  redirect(result.ok ? `${PATH}?fait=${done}` : `${PATH}?erreur=${result.error}`);
}

export async function signOutEverywhere(): Promise<void> {
  const result = await callAsAccount('/api/my-account/sign-out-everywhere', { method: 'POST' });
  if (!result.ok) redirect(`${PATH}?erreur=${result.error}`);
  // The session is closed: what remains is its cookie, in this browser.
  await signOut();
}
