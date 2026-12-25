'use server';

import { redirect } from 'next/navigation';
import type { ArchiveCount } from '@/lib/api-types';
import { parseEuros } from '@/lib/money';
import { callAsAccount } from '@/lib/session';
import { BREAKDOWNS, PATH, keyOfLabel } from './read';

export async function generateArchive(): Promise<void> {
  const result = await callAsAccount<{ firstYear: number }>('/api/archives/generate', { method: 'POST' });
  redirect(result.ok ? `${PATH}/${result.data.firstYear}?fait=archive-generee` : `${PATH}?erreur=${result.error}`);
}

export interface ArchiveFormState {
  values: Record<string, string>;
  errors: Record<string, string>;
}

const LINE = /^(.+?)\s*:\s*(\d{1,6})$/;

/** « Daudet : 48 » per line. */
function readLines(text: string, codes?: Map<string, string>): ArchiveCount[] | null {
  const counts: ArchiveCount[] = [];
  for (const line of text.split(/\r?\n/).map((each) => each.trim()).filter(Boolean)) {
    const match = LINE.exec(line);
    if (!match?.[1] || !match[2]) return null;
    counts.push({ key: keyOfLabel(match[1], codes).slice(0, 80), count: Number(match[2]) });
  }
  return counts;
}

export async function typeArchive(firstYear: number, _previous: ArchiveFormState | null, form: FormData): Promise<ArchiveFormState> {
  const values = Object.fromEntries([...form.entries()].filter(([, value]) => typeof value === 'string').map(([name, value]) => [name, String(value).trim()]));
  const errors: Record<string, string> = {};
  const families = values.memberFamilies ?? '';
  if (!/^\d{1,6}$/.test(families)) errors.memberFamilies = 'Saisissez un nombre entier.';
  const fees = parseEuros(values.fees ?? '');
  const donations = values.donations ? parseEuros(values.donations) : 0;
  if (fees === null) errors.fees = 'Saisissez un montant en euros. Exemple\u00a0: 1640';
  if (donations === null) errors.donations = 'Saisissez un montant en euros, ou laissez vide.';
  const breakdowns: Record<string, ArchiveCount[]> = {};
  for (const { name, codes } of BREAKDOWNS) {
    const counts = readLines(values[name] ?? '', codes);
    if (counts === null) errors[name] = 'Une ligne par valeur, sous la forme «\u00a0Libellé\u00a0: nombre\u00a0». Exemple\u00a0: Daudet\u00a0: 48';
    else breakdowns[name] = counts;
  }
  if (Object.keys(errors).length > 0) return { values, errors };

  const result = await callAsAccount(`/api/archives/${firstYear}`, {
    method: 'PUT',
    body: { memberFamilies: Number(families), ...breakdowns, feesCents: fees, donationsCents: donations },
  });
  if (result.ok) redirect(`${PATH}/${firstYear}?fait=archive-saisie`);
  return { values, errors: { form: 'Le site n’a pas accepté ces chiffres. Vérifiez chaque champ.' } };
}
