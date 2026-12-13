import { JobError } from '../jobs/jobs.js';

/**
 * The HelloAsso API, read only: the orders of a form. Access by OAuth2 client credentials, given by
 * environment variables and never stored. An error says what failed, never what was answered.
 */

const TIMEOUT_MS = 20_000;
const PAGE_SIZE = 100;
// Far beyond a campaign of a parents' association: a loop never runs away.
const MAX_PAGES = 200;

export interface HelloAssoCredentials {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
}

export interface HelloAssoApi {
  /** Every order of a membership form, page after page. */
  orders(organization: string, formSlug: string): AsyncGenerator<Record<string, unknown>>;
}

type Fetch = typeof globalThis.fetch;

export function createHelloAssoApi({ baseUrl, clientId, clientSecret }: HelloAssoCredentials, fetcher: Fetch = fetch): HelloAssoApi {
  const call = async (url: string, init: RequestInit, what: string): Promise<unknown> => {
    let response: Response;
    try {
      response = await fetcher(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
    } catch {
      throw new JobError(`HelloAsso injoignable (${what}).`);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new JobError(`HelloAsso a répondu ${response.status} (${what}).`);
    }
    try {
      return await response.json();
    } catch {
      throw new JobError(`Réponse illisible de HelloAsso (${what}).`);
    }
  };

  async function token(): Promise<string> {
    const answer = await call(
      `${baseUrl}/oauth2/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret }),
      },
      'jeton d’accès',
    );
    const accessToken = (answer as { access_token?: unknown } | null)?.access_token;
    if (typeof accessToken !== 'string' || accessToken === '') throw new JobError('HelloAsso n’a pas donné de jeton d’accès.');
    return accessToken;
  }

  return {
    async *orders(organization, formSlug) {
      const accessToken = await token();
      const path = `${baseUrl}/v5/organizations/${encodeURIComponent(organization)}/forms/Membership/${encodeURIComponent(formSlug)}/orders`;
      let continuation = '';
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const query = new URLSearchParams({ pageSize: String(PAGE_SIZE), withDetails: 'true' });
        if (continuation) query.set('continuationToken', continuation);
        const answer = (await call(`${path}?${query}`, { headers: { authorization: `Bearer ${accessToken}` } }, 'commandes')) as {
          data?: unknown;
          pagination?: { continuationToken?: unknown };
        } | null;
        const orders = Array.isArray(answer?.data) ? answer.data : [];
        for (const order of orders) {
          if (typeof order === 'object' && order !== null) yield order as Record<string, unknown>;
        }
        const next = answer?.pagination?.continuationToken;
        if (orders.length === 0 || typeof next !== 'string' || next === '' || next === continuation) return;
        continuation = next;
      }
    },
  };
}
