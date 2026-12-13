'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';

const PATH = '/admin/modifications';

/** Accepts or refuses a proposed change, then comes back to the queue. */
export async function decideChange(id: string, isAccepted: boolean): Promise<void> {
  const path = `/api/proposed-changes/${encodeURIComponent(id)}/${isAccepted ? 'accept' : 'refuse'}` as const;
  const result = await callAsAccount(path, { method: 'POST' });
  if (result.ok) redirect(`${PATH}?fait=${isAccepted ? 'modification-acceptee' : 'modification-refusee'}`);
  redirect(`${PATH}?erreur=${result.error}`);
}
