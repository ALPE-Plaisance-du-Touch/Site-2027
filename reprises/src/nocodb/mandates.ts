import { importRows } from '../journal.ts';
import { byId, choice, yearLookup, type Context } from './context.ts';
import { email, link, text, type Row } from './read.ts';

const HEAD_OF_LIST = 'Tête de liste';
const MAX_NOTES = 2000;

const FUNCTION = {
  Président: 'PRESIDENT',
  Secrétaire: 'SECRETARY',
  Trésorier: 'TREASURER',
  'Trésorier adjoint': 'DEPUTY_TREASURER',
  'Vice-président lycée': 'VICE_PRESIDENT_HIGH',
  'Vice-président collège': 'VICE_PRESIDENT_MIDDLE',
  'Vice-président école': 'VICE_PRESIDENT_PRIMARY',
  Webmaster: 'WEBMASTER',
  'Délégué communication': 'COMMUNICATION',
  'Délégué commission technique': 'TECHNICAL_COMMISSION',
  'Délégué commission menu': 'MENU_COMMISSION',
  'Membre du CA': 'BOARD_MEMBER',
} as const;
const BODY = { Bureau: 'BUREAU', CA: 'BOARD' } as const;

/**
 * The mandates of the people kept, by year and body. A name shows on the site only once the person
 * agrees: nobody was asked in NocoDB, so the display consent stays off.
 */
export async function importMandates({ source, site, journal, report }: Context): Promise<void> {
  const kind = 'mandates';
  const yearOf = yearLookup(source);
  const lists = byId(source, 'lists');
  const headships = new Set(
    source.candidates
      .filter((row) => text(row, 'Rôle') === HEAD_OF_LIST)
      .flatMap((row) => {
        const list = lists.get(link(row, 'Liste') ?? '');
        return list ? [`${link(row, 'Responsable')} ${yearOf(list)}`] : [];
      }),
  );

  const rows = source.mandates.filter((row) => {
    const leave = (reason: string, isToHandle = true) => {
      report.leave(kind, reason);
      if (isToHandle) report.list(kind, row.id, reason);
      return false;
    };
    const person = link(row, 'Responsable');
    if (text(row, 'Fonction') === HEAD_OF_LIST) {
      const isOnList = headships.has(`${person} ${yearOf(row)}`);
      return leave(isOnList ? 'head of list: read from the lists' : 'head of list, but of no list of that year', !isOnList);
    }
    if (!choice(row, 'Fonction', FUNCTION)) return leave('function without equivalent: for the contacts of an action');
    if (!person) return leave('no person');
    if (!journal.get('people', person)) return leave('its person is not imported', false);
    if (!journal.get('years', link(row, 'Année scolaire') ?? '')) return leave('no school year');
    return true;
  });

  await importRows<Row>({
    kind,
    rows,
    sourceId: ({ id }) => id,
    journal,
    report,
    write: async (row) => {
      const role = choice(row, 'Fonction', FUNCTION)!;
      const body = choice(row, 'Instance', BODY);
      if (!body) report.list(kind, row.id, 'no body: taken as BOARD');
      const address = email(row, 'Email de fonction');
      if (address.isUnreadable) report.list(kind, row.id, 'function address left out: unreadable');
      // The site takes a school for a vice-presidency only.
      const school = role.startsWith('VICE_PRESIDENT') ? link(row, 'Établissement') : null;
      const schoolId = school ? journal.get('schools', school) : undefined;
      if (school && !schoolId) report.list(kind, row.id, 'school left out: not on the site');
      const { id } = await site.post<{ id: string }>('/api/mandates', {
        schoolYearId: journal.get('years', link(row, 'Année scolaire')!),
        guardianId: journal.get('people', link(row, 'Responsable')!),
        function: role,
        body: body ?? 'BOARD',
        ...(schoolId && { schoolId }),
        functionEmail: address.value,
        displayConsent: false,
        notes: text(row, 'Notes', MAX_NOTES),
      });
      return { outcome: 'created', siteId: id };
    },
  });
}
