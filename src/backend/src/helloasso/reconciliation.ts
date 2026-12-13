import type { AppConfig } from '../config.js';
import type { Job, JobOutcome } from '../jobs/jobs.js';
import { weeklyFromMonday } from '../jobs/jobs.js';
import { currentFirstYear, membershipFirstYear } from '../reference/school-years.js';
import { readSettings } from '../settings/settings.js';
import { createHelloAssoApi, type HelloAssoApi } from './api-client.js';
import { applyOrder, type HelloAssoServices } from './notifications.js';
import { canMove, readOrder, statusOfItem } from './orders.js';

export const RECONCILIATION = 'helloasso-reconciliation';
// Monday night, once the weekend's orders are in.
const RUN_FROM_HOUR = 2;

export type DifferenceKind = 'MISSING' | 'STATUS';

/** What a run found and fixed: identifiers only. */
export interface Difference {
  kind: DifferenceKind;
  /** The HelloAsso item. */
  ref: string;
  membershipId: string | null;
}

export function helloAssoCredentials(config: AppConfig) {
  return config.HELLOASSO_CLIENT_ID && config.HELLOASSO_CLIENT_SECRET
    ? { baseUrl: config.HELLOASSO_API_URL, clientId: config.HELLOASSO_CLIENT_ID, clientSecret: config.HELLOASSO_CLIENT_SECRET }
    : null;
}

/**
 * Compares the orders of the campaigns in progress, read from the HelloAsso API, with what the site
 * recorded, and applies to it any order missing or with another status, by the rules of the
 * notifications. A second run finds nothing more.
 */
export async function reconcile(services: HelloAssoServices, api: HelloAssoApi, organization: string, now = new Date()): Promise<JobOutcome> {
  const { db } = services;
  const years = await db.schoolYear.findMany({
    where: { firstYear: { in: [...new Set([currentFirstYear(now), membershipFirstYear(now)])] }, helloAssoFormSlug: { not: null } },
  });
  if (years.length === 0) {
    return { status: 'SKIPPED', message: 'Aucune campagne HelloAsso n’est renseignée pour l’année en cours.' };
  }

  let ordersCompared = 0;
  const differences: Difference[] = [];
  for (const year of years) {
    for await (const order of api.orders(organization, year.helloAssoFormSlug ?? '')) {
      ordersCompared += 1;
      let items;
      try {
        items = readOrder({ eventType: 'Order', data: order }).memberships;
      } catch {
        continue;
      }
      const found: Difference[] = [];
      for (const item of items) {
        const known = await db.membership.findUnique({ where: { helloAssoRef: item.ref }, select: { status: true, paymentMeans: true } });
        if (!known) found.push({ kind: 'MISSING', ref: item.ref, membershipId: null });
        else if (canMove(known.status, statusOfItem(item.state, known.paymentMeans))) found.push({ kind: 'STATUS', ref: item.ref, membershipId: null });
      }
      if (found.length === 0) continue;
      await applyOrder(services, year, order);
      for (const difference of found) {
        const membership = await db.membership.findUnique({ where: { helloAssoRef: difference.ref }, select: { id: true } });
        differences.push({ ...difference, membershipId: membership?.id ?? null });
      }
    }
  }
  return {
    status: 'SUCCEEDED',
    summary: { ordersCompared, differences: differences.map((difference) => ({ ...difference })) },
    message: differences.length === 0 ? `${ordersCompared} commandes comparées, aucun écart.` : `${ordersCompared} commandes comparées, ${differences.length} écarts corrigés.`,
  };
}

/** The weekly job: skipped, and said so, while the credentials or the organisation are missing. */
export function reconciliationJob(services: HelloAssoServices, config: AppConfig, makeApi = createHelloAssoApi): Job {
  return {
    name: RECONCILIATION,
    periodOf: weeklyFromMonday(RUN_FROM_HOUR),
    async run(now) {
      const credentials = helloAssoCredentials(config);
      if (!credentials) return { status: 'SKIPPED', message: 'Identifiants de l’API HelloAsso absents : le rapprochement n’est pas réglé.' };
      const { helloAssoOrganization } = await readSettings(services.db);
      if (!helloAssoOrganization) return { status: 'SKIPPED', message: 'Organisation HelloAsso absente des réglages.' };
      return reconcile(services, makeApi(credentials), helloAssoOrganization, now);
    },
  };
}
