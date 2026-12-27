'use server';

import { redirect } from 'next/navigation';
import { callAsAccount } from '@/lib/session';
import type { FamilyFormState, ParentFormState } from '../familles/fields';
import { INVALID_PHONE, checkFamily, checkParent, parentBody, readParent, reader } from '../familles/values';
import { IDENTITY, type MergeFormState } from './fields';
import { PATH, finalRecordPath } from './read';


export async function detectDuplicates(): Promise<void> {
  const result = await callAsAccount('/api/duplicates/detect', { method: 'POST' });
  redirect(result.ok ? `${PATH}?fait=doublons-cherches` : `${PATH}?erreur=${result.error}`);
}

const recordOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`;

/** « Ne pas fusionner »: these records are set aside for good. */
export async function dismissGroup(id: string): Promise<void> {
  const result = await callAsAccount(`/api/duplicates/${encodeURIComponent(id)}/dismiss`, { method: 'POST' });
  redirect(`${recordOf(id)}?${result.ok ? 'fait=doublons-ecartes' : `erreur=${result.error}`}`);
}

interface Confirmed {
  id: string;
  keepId: string;
  fingerprint: string;
  hasFamily: boolean;
  /** The name and the address stay as shown: see `isLinkedToAccount`. */
  isIdentityLocked: boolean;
}

/** Merges into the final record shown, with the corrections typed on it. */
export async function mergeGroup(
  { id, keepId, fingerprint, hasFamily, isIdentityLocked }: Confirmed,
  _previous: MergeFormState | null,
  form: FormData,
): Promise<MergeFormState> {
  const read = reader(form);
  const parent = readParent(form);
  const family = { name: read('familyName'), notes: read('familyNotes') };
  const values = { ...parent, familyName: family.name, familyNotes: family.notes };

  const parentErrors: ParentFormState['errors'] = {};
  checkParent(parent, parentErrors);
  if (isIdentityLocked) for (const field of IDENTITY) delete parentErrors[field];
  const familyErrors: FamilyFormState['errors'] = {};
  if (hasFamily) checkFamily(family, familyErrors);
  const errors: MergeFormState['errors'] = {
    ...parentErrors,
    ...(familyErrors.name && { familyName: familyErrors.name }),
    ...(familyErrors.notes && { familyNotes: familyErrors.notes }),
  };
  if (Object.keys(errors).length > 0) return { values, errors };

  const { firstName, lastName, email, ...rest } = parentBody(parent);
  const result = await callAsAccount(`/api/duplicates/${encodeURIComponent(id)}/merge`, {
    method: 'POST',
    body: {
      keepId,
      fingerprint,
      person: isIdentityLocked ? rest : { firstName, lastName, email, ...rest },
      ...(hasFamily && { family: { name: family.name, notes: family.notes || null } }),
    },
  });
  if (result.ok) redirect(`${recordOf(id)}?fait=doublons-fusionnes`);
  if (result.error === 'invalid_phone') return { values, errors: { phone: INVALID_PHONE } };
  if (result.error === 'preview_outdated') redirect(`${finalRecordPath(id, keepId)}&erreur=preview_outdated`);
  if (result.error === 'FST_ERR_VALIDATION') return { values, errors: { form: 'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.' } };
  redirect(`${recordOf(id)}?erreur=${result.error}`);
}
