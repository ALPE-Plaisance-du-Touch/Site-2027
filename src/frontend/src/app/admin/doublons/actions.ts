'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';

const PATH = '/admin/doublons';

export async function detectDuplicates(): Promise<void> {
  const result = await callAsAccount('/api/duplicates/detect', { method: 'POST' });
  redirect(result.ok ? `${PATH}?fait=doublons-cherches` : `${PATH}?erreur=${result.error}`);
}

/** « Fusionner » keeps the record chosen; « Ne pas fusionner » sets the group aside for good. */
export async function decideGroup(id: string, form: FormData): Promise<void> {
  const isMerge = form.get('decision') === 'fusionner';
  const keepId = String(form.get('keepId') ?? '');
  const path = `/api/duplicates/${encodeURIComponent(id)}/${isMerge ? 'merge' : 'dismiss'}` as const;
  const result = await callAsAccount(path, { method: 'POST', ...(isMerge && { body: keepId ? { keepId } : {} }) });
  const record = `${PATH}/${encodeURIComponent(id)}`;
  if (!result.ok) redirect(`${record}?erreur=${result.error}`);
  redirect(`${record}?fait=${isMerge ? 'doublons-fusionnes' : 'doublons-ecartes'}`);
}
