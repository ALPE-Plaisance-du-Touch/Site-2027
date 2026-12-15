import { importRows } from '../journal.ts';
import type { Detail, WpSchool } from './read.ts';
import { bySlug, type Context } from './site-api.ts';
import { SCHOOLS, type SchoolRow } from './tables.ts';

const KIND = 'schools';

interface Fields {
  headName?: string;
  postalAddress?: string;
  hours?: string;
  size?: string;
  phone?: string;
  email?: string;
  website?: string;
}

const PHONE = /^\+?[0-9][0-9 .]{8,28}$/;
const oneLine = ({ text }: Detail, maxLength: number) => text.replace(/\n/g, ', ').slice(0, maxLength).trim();

/** The fields of a school from the headings of its former page; a value out of place is left out. */
export function fieldsOf(details: Record<string, Detail>): { fields: Fields; problems: string[] } {
  const fields: Fields = {};
  const problems: string[] = [];
  const given = (label: string) => (details[label]?.text ? details[label] : undefined);

  const head = given('Direction');
  if (head) {
    if (/\d{2}[ .]?\d{2}/.test(head.text)) problems.push('head left out: it holds a number');
    else fields.headName = oneLine(head, 200);
  }
  const address = given('Adresse');
  if (address) fields.postalAddress = oneLine(address, 500);
  const hours = given('Horaires classe');
  if (hours) fields.hours = oneLine(hours, 500);
  const size = given('Effectifs');
  if (size) fields.size = oneLine(size, 200);
  const phone = given('Téléphone');
  if (phone) {
    const value = phone.text.replace(/[-/\n]/g, ' ').trim();
    if (PHONE.test(value)) fields.phone = value;
    else problems.push('phone left out: unreadable');
  }
  const email = given('Mail');
  if (email) {
    const value = email.text.match(/[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/i)?.[0];
    if (value) fields.email = value;
    else problems.push('e-mail address left out: unreadable');
  }
  const website = details['Site web']?.hrefs.find((href) => /^https?:\/\/[^/\s]+/.test(href));
  if (website && website.length <= 200) fields.website = website;
  return { fields, problems };
}

/** The schools of the site, made when missing; their details and photo come from the WordPress. */
export async function importSchools(context: Context): Promise<void> {
  const { source, site, journal, report, media } = context;
  const existing = bySlug(await site.listAll<{ id: string; slug: string }>('/api/schools'));
  const former = bySlug(source.schools);
  const tabled = new Set(SCHOOLS.flatMap((row) => row.former));
  for (const school of source.schools) {
    if (!tabled.has(school.slug)) report.list(KIND, school.id, 'not in the table of schools: left out');
  }

  await importRows<SchoolRow>({
    kind: KIND,
    rows: SCHOOLS,
    sourceId: ({ slug }) => slug,
    journal,
    report,
    write: async (row) => {
      const sources = row.former.map((slug) => former.get(slug)).filter((school): school is WpSchool => school !== undefined);
      const body: Fields & { photoId?: string } = {};
      // The first one wins; the second fills what it lacks.
      for (const school of sources.toReversed()) {
        const { fields, problems } = fieldsOf(school.details);
        for (const problem of problems) report.list(KIND, school.id, problem);
        Object.assign(body, fields);
      }
      if (sources.length > 1) report.list(KIND, row.slug, 'two schools become one: check its details');
      const photo = sources.find(({ featured_media }) => featured_media > 0);
      if (photo) {
        const file = await media.copy(photo.featured_media, KIND, photo.id);
        if (file?.imageId) body.photoId = file.imageId;
        if (file && !media.hasAltText(photo.featured_media)) {
          report.list(KIND, row.slug, 'photo without alternative text');
        }
      }

      const known = existing.get(row.slug);
      if (known) {
        if (Object.keys(body).length === 0) return { outcome: 'skipped', siteId: known.id };
        await site.patch(`/api/schools/${known.id}`, body);
        return { outcome: 'updated', siteId: known.id };
      }
      const { slug, shortName, fullName, type, town } = row;
      const { id } = await site.post<{ id: string }>('/api/schools', { slug, shortName, fullName, type, town, ...body });
      return { outcome: 'created', siteId: id };
    },
  });
}
