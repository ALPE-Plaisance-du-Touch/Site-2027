import type { Metadata } from 'next';
import { PageHero } from '@/components/site/PageHero';
import { SchoolChip } from '@/components/site/SchoolChip';
import { Tag } from '@/components/site/Tag';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { PublicList, SchoolSummary, SchoolType } from '@/lib/public-types';
import { choiceParam } from '@/lib/query';

const LEAD = 'Les écoles, le collège et le lycée où nos parents sont présents, de la petite section à la terminale.';

export const metadata: Metadata = publicMetadata({ title: 'Les établissements', description: LEAD, path: '/etablissements' });

/** The type filter, as the address writes it. A primary school is listed under both of its levels. */
const LEVELS = new Map<string, { label: string; type: SchoolType }>([
  ['maternelles', { label: 'Maternelles', type: 'NURSERY' }],
  ['elementaires', { label: 'Élémentaires', type: 'ELEMENTARY' }],
  ['colleges', { label: 'Collèges', type: 'MIDDLE' }],
  ['lycees', { label: 'Lycées', type: 'HIGH' }],
]);
const LEVEL_LABELS = new Map([...LEVELS].map(([value, { label }]) => [value, label]));

export default async function SchoolsPage({ searchParams }: PageProps<'/etablissements'>) {
  const level = choiceParam(await searchParams, 'type', LEVEL_LABELS);
  const type = level ? LEVELS.get(level)?.type : undefined;
  const { items } = await readPublic<PublicList<SchoolSummary>>(
    `/api/public/schools${type ? `?type=${type}` : ''}`,
  );
  return (
    <>
      <PageHero title="Les établissements" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12">
        <nav aria-label="Filtrer par niveau">
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            <li>
              <Tag href="/etablissements" active={!level}>
                Tous
              </Tag>
            </li>
            {[...LEVELS].map(([value, { label }]) => (
              <li key={value}>
                <Tag href={`/etablissements?type=${value}`} active={level === value}>
                  {label}
                </Tag>
              </li>
            ))}
          </ul>
        </nav>
        <ul aria-label={level ? LEVEL_LABELS.get(level) : 'Tous les établissements'} className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
          {items.map(({ id, shortName, slug, type: schoolType, town }) => (
            <li key={id} className="flex [&>a]:flex-1">
              <SchoolChip name={shortName} type={schoolType} town={town} href={`/etablissements/${slug}`} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
