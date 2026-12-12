import { cache } from 'react';
import type {
  Guardian,
  GuardianDetails,
  Mandate,
  Page,
  School,
  SchoolYear,
} from '@/lib/api-types';
import { hasRole } from '@/lib/access';
import { imageChoices, readLibrary } from '@/lib/library';
import { textParam, withQuery, type SearchParams } from '@/lib/query';
import { readAsAccount, requireAccess, requireAccount } from '@/lib/session';

// The largest page the API gives: enough for every year, and for the people of a few years.
const ALL = 'pageSize=100';

/** Every school year, the most recent first. */
export const readYears = cache(async (): Promise<SchoolYear[]> => {
  await requireAccess('BUREAU');
  return (await readAsAccount<Page<SchoolYear>>(`/api/school-years?${ALL}`)).items;
});

/** The year of the address, or the current one. Null only when no year exists yet. */
export async function chosenYear(params: SearchParams): Promise<SchoolYear | null> {
  const years = await readYears();
  const id = textParam(params, 'annee');
  return (
    years.find((year) => year.id === id) ??
    years.find(({ status }) => status === 'current') ??
    years[0] ??
    null
  );
}

export async function readMandates(schoolYearId: string): Promise<Mandate[]> {
  await requireAccess('BUREAU');
  const query = new URLSearchParams({ schoolYearId });
  return (await readAsAccount<{ items: Mandate[] }>(`/api/mandates?${query}`)).items;
}

export const readMandate = cache(async (segment: string): Promise<Mandate> => {
  await requireAccess('BUREAU');
  // Next.js hands the segment over still encoded, as the API expects it.
  return readAsAccount<Mandate>(`/api/mandates/${segment}`);
});

export const readGuardian = cache(async (segment: string): Promise<GuardianDetails> => {
  await requireAccess('BUREAU');
  return readAsAccount<GuardianDetails>(`/api/guardians/${segment}`);
});

/** The people already known, as [id, « NOM Prénom »], for a list of choices. */
export async function peopleChoices(): Promise<[string, string][]> {
  await requireAccess('BUREAU');
  const { items } = await readAsAccount<Page<Guardian>>(`/api/guardians?${ALL}`);
  return items.map(({ id, firstName, lastName }) => [id, `${lastName} ${firstName}`]);
}

/** The schools a vice-presidency may concern, as [id, name]. */
export async function schoolChoices(): Promise<[string, string][]> {
  const { items } = await readAsAccount<Page<School>>(`/api/schools?active=true&${ALL}`);
  return items.map(({ id, shortName }) => [id, shortName]);
}

/** The images a mandate may show, for whoever may read the library; undefined for the others. */
export async function photoChoices(current: string | null = null): Promise<[string, string][] | undefined> {
  if (!hasRole(await requireAccount(), 'EDITOR')) return undefined;
  return imageChoices(await readLibrary([current]));
}

export function nameOf(guardian: Mandate['guardian']): string {
  return guardian ? `${guardian.firstName} ${guardian.lastName}` : 'Personne supprimée';
}

/** The address of the team of a year, with the outcome of an action if any. */
export function teamPath(schoolYearId: string, outcome: { fait?: string; erreur?: string } = {}) {
  return withQuery('/admin/mandats', { annee: schoolYearId, ...outcome });
}
