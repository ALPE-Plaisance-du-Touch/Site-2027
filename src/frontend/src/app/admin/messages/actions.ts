'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';
import { PATH } from './read';

/**
 * Marks a message as handled and shows it again where it was opened: beside the list as it was,
 * or on its own page on a phone.
 */
export async function handleMessage(id: string, list: string | null): Promise<void> {
  const key = encodeURIComponent(id);
  const result = await callAsAccount(`/api/contact-messages/${key}/handle`, { method: 'POST' });
  const outcome = result.ok ? 'fait=message-traite' : `erreur=${encodeURIComponent(result.error)}`;
  redirect(list === null ? `${PATH}/${key}?${outcome}` : `${PATH}?${list ? `${list}&` : ''}message=${key}&${outcome}`);
}
