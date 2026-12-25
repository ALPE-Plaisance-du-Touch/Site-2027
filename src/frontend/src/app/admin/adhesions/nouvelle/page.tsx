import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { Input } from '@/components/ui/Input';
import type { Family, FamilySummary, Page } from '@/lib/api-types';
import { eurosForField } from '@/lib/money';
import { textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { createMembership } from '../actions';
import { NewMembershipForm } from '../MembershipForm';
import { MANAGERS, PATH, readSummary } from '../read';

export const metadata: Metadata = { title: 'Nouvelle adhésion' };

const FOUND = 10;

/** First the family, found by its name or a parent's; then the membership. */
export default async function NewMembershipPage({ searchParams }: PageProps<'/admin/adhesions/nouvelle'>) {
  await requireAccess(MANAGERS);
  const params = await searchParams;
  const familyId = textParam(params, 'famille');
  const search = textParam(params, 'recherche');
  const here = `${PATH}/nouvelle`;

  if (!familyId) {
    const found = search
      ? await readAsAccount<Page<FamilySummary>>(withQuery('/api/families', { search, pageSize: FOUND }))
      : null;
    return (
      <>
        <PageHeader
          title="Nouvelle adhésion"
          back={{ href: PATH, label: 'Adhésions de l’année' }}
          summary="Une adhésion reçue hors de HelloAsso&nbsp;: par chèque, en espèces ou de la main à la main. Retrouvez d’abord la famille."
        />
        <FilterBar path={here} isFiltered={Boolean(search)}>
          <Input
            label="Famille"
            name="recherche"
            hint="Nom, adresse e-mail ou téléphone d’un parent."
            defaultValue={search}
            maxLength={80}
            autoComplete="off"
          />
        </FilterBar>
        {found ? (
          found.items.length > 0 ? (
            <ul aria-label="Familles trouvées" className="m-0 flex list-none flex-col gap-3 p-0">
              {found.items.map(({ id, name, guardians }) => (
                <li key={id} className="flex flex-col gap-1 rounded-lg border border-line-subtle bg-card p-5 shadow-sm">
                  <Link href={withQuery(here, { famille: id })} className="font-bold wrap-anywhere">
                    Famille {name}
                  </Link>
                  <span className="text-sm text-muted">
                    {guardians.map(({ firstName, lastName }) => `${firstName} ${lastName}`).join(', ') || 'Aucun parent'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0">
              Aucune famille trouvée. <Link href="/admin/familles/nouvelle" className="underline">Créez-la d’abord</Link>.
            </p>
          )
        ) : null}
      </>
    );
  }

  const [family, summary] = await Promise.all([
    readAsAccount<Family>(`/api/families/${encodeURIComponent(familyId)}`),
    readSummary(''),
  ]);
  const year = `${summary.firstYear}-${summary.firstYear + 1}`;
  return (
    <>
      <PageHeader
        title="Nouvelle adhésion"
        back={{ href: `/admin/familles/${encodeURIComponent(family.id)}`, label: `Famille ${family.name}` }}
        summary={`Famille ${family.name}, pour l’année ${year}.`}
      />
      <Panel title={`Adhésion ${year}`}>
        <NewMembershipForm
          action={createMembership}
          initial={{
            familyId: family.id,
            firstYear: String(summary.firstYear),
            joinedOn: '',
            paymentMeans: '',
            paymentReceived: '',
            rate: '',
            fee: eurosForField(summary.feeCents),
            donation: '',
            payerEmail: '',
            comment: '',
          }}
        />
      </Panel>
    </>
  );
}
