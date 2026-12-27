import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Fields } from '@/components/admin/Fields';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { AnnualArchive } from '@/lib/api-types';
import { currentSchoolYear, formatDay } from '@/lib/dates';
import { textParam } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { generateArchive } from './actions';
import { PATH } from './read';

export const metadata: Metadata = { title: 'Archive annuelle' };

export default async function ArchivesPage({ searchParams }: PageProps<'/admin/archives'>) {
  await requireAccess('BUREAU');
  // The form « Saisir une année passée » asks for a year: it opens there.
  const asked = Number(textParam(await searchParams, 'annee'));
  if (Number.isInteger(asked) && asked >= 2000 && asked <= 2100) redirect(`${PATH}/${asked}`);
  const { items } = await readAsAccount<{ items: Omit<AnnualArchive, 'counts'>[] }>('/api/archives');
  const current = currentSchoolYear();

  return (
    <>
      <PageHeader
        title="Archive annuelle"
        summary="Chaque fin juin, le site fige les chiffres de l’année qui s’achève&nbsp;: des décomptes, jamais une personne. Ils restent sans limite de durée."
        action={
          <form action={generateArchive}>
            <Button type="submit" variant="outline" size="lg">
              Générer l’archive {current}
            </Button>
          </form>
        }
      />
      {items.length === 0 ? (
        <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">Aucune archive pour l’instant.</p>
      ) : (
        <ul aria-label="Archives" className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line-subtle bg-card p-0 shadow-sm">
          {items.map(({ firstYear, origin, generatedAt }) => (
            <li key={firstYear} className="flex flex-wrap items-center gap-3 border-t border-line-subtle px-5 py-4 first:border-t-0">
              <Link href={`${PATH}/${firstYear}`} className="font-bold">
                {firstYear}-{firstYear + 1}
              </Link>
              <Badge tone={origin === 'GENERATED' ? 'info' : 'neutral'}>{origin === 'GENERATED' ? 'Générée' : 'Saisie'}</Badge>
              <span className="text-sm text-muted">le {formatDay(generatedAt)}</span>
            </li>
          ))}
        </ul>
      )}
      <Panel title="Saisir une année passée">
        <form action={PATH} method="get" className="flex flex-col gap-5">
          <p className="m-0">Pour une année d’avant le site, à partir des chiffres que l’association a gardés.</p>
          <Fields>
            <Input label="Première année" name="annee" inputMode="numeric" hint="2019 pour 2019-2020." maxLength={4} autoComplete="off" />
          </Fields>
          <Button type="submit" variant="outline" size="lg" className="self-start">
            Ouvrir cette année
          </Button>
        </form>
      </Panel>
    </>
  );
}
