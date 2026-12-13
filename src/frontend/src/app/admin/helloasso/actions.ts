'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';
import { PATH } from './read';

/** Processes a notification again, then shows its new result. */
export async function replayNotification(id: string): Promise<void> {
  const result = await callAsAccount(`/api/helloasso/notifications/${encodeURIComponent(id)}/replay`, { method: 'POST' });
  const record = `${PATH}/${encodeURIComponent(id)}`;
  redirect(result.ok ? `${record}?fait=notification-rejouee` : `${record}?erreur=${result.error}`);
}
