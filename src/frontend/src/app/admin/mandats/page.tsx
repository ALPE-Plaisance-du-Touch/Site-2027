import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { IconButton } from '@/components/ui/IconButton';
import { Select } from '@/components/ui/Select';
import type { GoverningBody, Mandate, SchoolYear } from '@/lib/api-types';
import { formatDay } from '@/lib/dates';
import { BODIES, FUNCTIONS, labelOf } from '@/lib/labels';
import { requireAccess } from '@/lib/session';
import { moveMandate } from './actions';
import { chosenYear, nameOf, readMandates, readYears } from './read';

export const metadata: Metadata = { title: 'Équipe et mandats' };

const SMALL_LINK = buttonClasses({ variant: 'outline', size: 'md' });

// June, July and August: the right of the bureau stops on 31 August without a next team.
const SUMMER_MONTHS = new Set([6, 7, 8]);
const MONTH_IN_PARIS = new Intl.DateTimeFormat('en', {
  month: 'numeric',
  timeZone: 'Europe/Paris',
});

/** « Trésorerie » or « Vice-présidence collège Jules Verne ». */
function functionOf(mandate: Mandate): string {
  const held = labelOf(FUNCTIONS, mandate.function);
  return mandate.school ? `${held} ${mandate.school.shortName}` : held;
}

/** Names the row in the label of each of its buttons. */
function rowName(mandate: Mandate): string {
  return `${functionOf(mandate)}, ${nameOf(mandate.guardian)}`;
}

function Person({ mandate }: { mandate: Mandate }) {
  const { guardian } = mandate;
  if (!guardian) return <span className="text-muted">Personne supprimée</span>;
  return (
    <span className="flex items-center gap-3">
      <Avatar name={guardian.firstName} />
      <Link
        href={`/admin/mandats/personnes/${encodeURIComponent(guardian.id)}`}
        className="font-bold"
      >
        {nameOf(guardian)}
      </Link>
    </span>
  );
}

interface OrderProps {
  mandate: Mandate;
  isFirst: boolean;
  isLast: boolean;
}

function Order({ mandate, isFirst, isLast }: OrderProps) {
  const target = { id: mandate.id, schoolYearId: mandate.schoolYear.id };
  const place = <span aria-hidden="true" className="w-control-lg shrink-0" />;
  return (
    <div className="flex gap-2">
      {isFirst ? (
        place
      ) : (
        <form action={moveMandate.bind(null, target, 'up')}>
          <IconButton type="submit" icon={faChevronUp} label={`Monter ${rowName(mandate)}`} />
        </form>
      )}
      {isLast ? (
        place
      ) : (
        <form action={moveMandate.bind(null, target, 'down')}>
          <IconButton type="submit" icon={faChevronDown} label={`Descendre ${rowName(mandate)}`} />
        </form>
      )}
    </div>
  );
}

function Actions({ mandate, links }: { mandate: Mandate; links: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map(([step, label]) => (
        <Link
          key={step}
          href={`/admin/mandats/${encodeURIComponent(mandate.id)}${step}`}
          className={SMALL_LINK}
        >
          {label}
          <span className="sr-only">&nbsp;: {rowName(mandate)}</span>
        </Link>
      ))}
    </div>
  );
}

function teamColumns(mandates: Mandate[]): Column<Mandate>[] {
  return [
    {
      header: 'Ordre',
      cell: (mandate) => (
        <Order
          mandate={mandate}
          isFirst={mandate === mandates[0]}
          isLast={mandate === mandates.at(-1)}
        />
      ),
    },
    { header: 'Personne', cell: (mandate) => <Person mandate={mandate} /> },
    { header: 'Fonction', cell: functionOf },
    {
      header: 'Affichage sur le site',
      cell: ({ displayConsentAt }) =>
        displayConsentAt ? (
          <Badge tone="success">Accord donné</Badge>
        ) : (
          <Badge tone="warning">Accord en attente</Badge>
        ),
    },
    {
      header: 'Actions',
      cell: (mandate) => (
        <Actions
          mandate={mandate}
          links={[
            ['', 'Modifier'],
            ['/fin', 'Mettre fin'],
          ]}
        />
      ),
    },
  ];
}

const ENDED_COLUMNS: Column<Mandate>[] = [
  { header: 'Personne', cell: (mandate) => <Person mandate={mandate} /> },
  { header: 'Fonction', cell: functionOf },
  { header: 'Instance', cell: ({ body }) => labelOf(BODIES, body) },
  { header: 'Fin', isCompact: true, cell: ({ endedAt }) => formatDay(endedAt ?? '') },
  {
    header: 'Actions',
    cell: (mandate) => <Actions mandate={mandate} links={[['/supprimer', 'Supprimer']]} />,
  },
];

/** In summer, the team of next year must be there before the right of the bureau stops. */
async function isNextTeamMissing(year: SchoolYear, years: SchoolYear[]): Promise<boolean> {
  if (year.status !== 'current' || !SUMMER_MONTHS.has(Number(MONTH_IN_PARIS.format(new Date())))) {
    return false;
  }
  const next = years.find(({ firstYear }) => firstYear === year.firstYear + 1);
  if (!next) return true;
  const mandates = await readMandates(next.id);
  return !mandates.some(({ body, endedAt, guardian }) => body === 'BUREAU' && !endedAt && guardian);
}

export default async function TeamPage({ searchParams }: PageProps<'/admin/mandats'>) {
  await requireAccess('BUREAU');
  const [years, year] = await Promise.all([readYears(), chosenYear(await searchParams)]);
  if (!year) {
    return (
      <>
        <PageHeader title="Équipe et mandats" />
        <p className="text-md">
          Aucune année scolaire n’existe encore.{' '}
          <Link href="/admin/annees/nouvelle">Créez-en une</Link> pour y saisir l’équipe.
        </p>
      </>
    );
  }

  const mandates = await readMandates(year.id);
  const inForce = mandates.filter(({ endedAt }) => !endedAt);
  const ended = mandates.filter(({ endedAt }) => endedAt);
  const ofBody = (body: GoverningBody) => inForce.filter((mandate) => mandate.body === body);
  const withoutConsent = new Set(
    inForce
      .filter(({ displayConsentAt, guardian }) => guardian && !displayConsentAt)
      .map(({ guardian }) => guardian?.id),
  ).size;
  const previous = years.find(({ firstYear }) => firstYear === year.firstYear - 1);
  const next = years.find(({ firstYear }) => firstYear === year.firstYear + 1);
  const isNextMissing = await isNextTeamMissing(year, years);

  return (
    <>
      <PageHeader
        title="Équipe et mandats"
        summary="Les mandats de l’année alimentent la page «&nbsp;L’équipe&nbsp;» du site, et donnent leurs droits aux membres du bureau."
        action={
          <div className="flex flex-wrap items-end gap-3">
            <form action="/admin/mandats" className="flex flex-wrap items-end gap-2">
              <Select
                label="Année scolaire"
                name="annee"
                options={years.map(({ id, label }) => [id, label] as const)}
                defaultValue={year.id}
              />
              <Button type="submit" variant="outline" size="lg">
                Afficher
              </Button>
            </form>
            {previous ? (
              <Link
                href={`/admin/mandats/reconduire?annee=${encodeURIComponent(year.id)}`}
                className={buttonClasses({ variant: 'outline', size: 'lg' })}
              >
                Reconduire {previous.label}
              </Link>
            ) : null}
            <Link
              href={`/admin/mandats/nouveau?annee=${encodeURIComponent(year.id)}`}
              className={buttonClasses({ size: 'lg' })}
            >
              Ajouter un mandat
            </Link>
          </div>
        }
      />

      {isNextMissing ? (
        <Callout tone="warning" title="L’équipe de l’année prochaine n’est pas encore saisie">
          Le droit du bureau s’arrête le 31 août. Sans mandat du bureau pour{' '}
          {next ? next.label : 'l’année suivante'}, plus personne ne pourra gérer l’équipe, sauf un
          admin technique.{' '}
          {next ? (
            `Choisissez ${next.label}, puis reconduisez l’équipe.`
          ) : (
            <>
              <Link href="/admin/annees/nouvelle">Créez l’année</Link>, puis reconduisez l’équipe.
            </>
          )}
        </Callout>
      ) : null}

      {withoutConsent > 0 ? (
        <Callout
          tone="warning"
          title={
            withoutConsent > 1
              ? `${withoutConsent} personnes n’ont pas encore donné leur accord d’affichage`
              : '1 personne n’a pas encore donné son accord d’affichage'
          }
        >
          Sans accord, la personne garde ses droits dans l’administration, mais son nom n’apparaîtra
          pas sur le site.
        </Callout>
      ) : null}

      {(['BUREAU', 'BOARD'] as const).map((body) => {
        const rows = ofBody(body);
        return (
          <section key={body} className="flex flex-col gap-3">
            <h2 className="text-xl">{labelOf(BODIES, body)}</h2>
            <DataTable
              caption={`${labelOf(BODIES, body)}, ${year.label}, dans l’ordre d’affichage`}
              columns={teamColumns(rows)}
              rowHeader={1}
              rows={rows}
              rowKey={({ id }) => id}
              empty={`Aucun mandat en cours pour ${year.label}.`}
            />
          </section>
        );
      })}

      {ended.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl">Mandats terminés en cours d’année</h2>
          <DataTable
            caption={`Mandats terminés, ${year.label}`}
            columns={ENDED_COLUMNS}
            rows={ended}
            rowKey={({ id }) => id}
            empty=""
          />
        </section>
      ) : null}

      <p className="m-0 max-w-narrow text-sm text-muted">
        «&nbsp;Modifier&nbsp;» change la fonction et enregistre l’accord d’affichage. Le nom d’une personne
        mène à sa fiche, pour le corriger ou l’effacer. Les têtes de liste et les délégués se
        gèrent dans «&nbsp;Élections&nbsp;», établissement par établissement.
      </p>
    </>
  );
}
