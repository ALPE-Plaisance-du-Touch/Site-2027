import type { Metadata } from 'next';
import Link from 'next/link';
import { DataTable, type Column } from '@/components/admin/DataTable';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { AuditLine, Page } from '@/lib/api-types';
import { formatMoment, startOfDay } from '@/lib/dates';
import {
  AUDIT_ACTIONS,
  AUDIT_AUTHORS,
  AUDIT_OBJECTS,
  FIELDS,
  VALUES_OF_FIELD,
  labelOf,
} from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireRole } from '@/lib/session';

const PATH = '/admin/journal';

export const metadata: Metadata = { title: 'Journal d’audit' };

/** The current name, or what the author was: the log itself keeps no name. */
function authorName({ type, name }: AuditLine['author']): string {
  if (type === 'SYSTEM') return 'Le site';
  return name ?? (type === 'TOKEN' ? 'Jeton supprimé' : 'Compte supprimé');
}

function Author({ author }: Pick<AuditLine, 'author'>) {
  const name = authorName(author);
  if (!author.id) return name;
  return (
    <>
      <Link href={withQuery(PATH, { auteur: author.id })}>
        {name}
        <span className="sr-only">&nbsp;: voir toutes ses actions</span>
      </Link>
      {author.type === 'TOKEN' ? (
        <span className="block text-sm text-muted">Jeton d’API</span>
      ) : null}
    </>
  );
}

/** Where the record of each kind of object is. */
const RECORDS = new Map([
  ['ACCOUNT', '/admin/comptes'],
  ['SCHOOL_YEAR', '/admin/annees'],
  ['SCHOOL', '/admin/etablissements'],
  ['GUARDIAN', '/admin/mandats/personnes'],
  ['MANDATE', '/admin/mandats'],
  ['MEDIA', '/admin/mediatheque'],
  ['PAGE', '/admin/pages'],
  ['ACTION', '/admin/actions'],
  ['NEWS', '/admin/actualites'],
  ['EVENT', '/admin/agenda'],
  ['PLACE', '/admin/agenda/lieux'],
  ['REDIRECT', '/admin/redirections'],
]);

function ChangedObject({ object }: Pick<AuditLine, 'object'>) {
  const records = RECORDS.get(object.type);
  return (
    <>
      <span className="block text-sm text-muted">{labelOf(AUDIT_OBJECTS, object.type)}</span>
      {object.name && records ? (
        <Link href={`${records}/${encodeURIComponent(object.id)}`}>{object.name}</Link>
      ) : (
        (object.name ?? 'Supprimé')
      )}
    </>
  );
}

/** A value as the screens show it: a label rather than a code, euros rather than cents. */
function valueOf(field: string, value?: string | null): string {
  if (!value) return 'vide';
  if (field === 'feeCents') return formatEuros(Number(value));
  const labels = VALUES_OF_FIELD.get(field);
  return labels ? labelOf(labels, value) : value;
}

function Changes({ changes }: Pick<AuditLine, 'changes'>) {
  return (
    <details>
      <summary className="cursor-pointer py-1 text-sm font-bold text-link">
        Champs modifiés ({changes.length})
      </summary>
      <ul className="m-0 list-disc pl-5 text-sm">
        {changes.map(({ field, from, to }) => (
          <li key={field}>
            {labelOf(FIELDS, field)}&nbsp;:{' '}
            {from === undefined && to === undefined
              ? 'valeurs non conservées'
              : `de «\u00a0${valueOf(field, from)}\u00a0» à «\u00a0${valueOf(field, to)}\u00a0»`}
          </li>
        ))}
      </ul>
    </details>
  );
}

const COLUMNS: Column<AuditLine>[] = [
  {
    header: 'Date',
    cell: ({ date }) => (
      <time dateTime={date} className="whitespace-nowrap">
        {formatMoment(date)}
      </time>
    ),
  },
  { header: 'Auteur', cell: ({ author }) => <Author author={author} /> },
  {
    header: 'Action',
    cell: ({ summary, changes }) => (
      <>
        {summary}
        {changes.length > 0 ? <Changes changes={changes} /> : null}
      </>
    ),
  },
  { header: 'Objet', cell: ({ object }) => <ChangedObject object={object} /> },
];

export default async function AuditLogPage({ searchParams }: PageProps<'/admin/journal'>) {
  await requireRole('ADMIN');
  const params = await searchParams;
  const dayParam = (name: string) => {
    const day = textParam(params, name);
    return startOfDay(day) ? day : '';
  };
  const filters = {
    du: dayParam('du'),
    au: dayParam('au'),
    origine: choiceParam(params, 'origine', AUDIT_AUTHORS),
    auteur: textParam(params, 'auteur').slice(0, 64),
    action: choiceParam(params, 'action', AUDIT_ACTIONS),
    objet: choiceParam(params, 'objet', AUDIT_OBJECTS),
  };
  const list = await readAsAccount<Page<AuditLine>>(
    withQuery('/api/audit-log', {
      from: startOfDay(filters.du),
      // The last day is included; the API stops just before the moment it is given.
      to: startOfDay(filters.au, 1),
      authorType: filters.origine,
      authorId: filters.auteur,
      action: filters.action,
      objectType: filters.objet,
      page: pageParam(params),
    }),
  );
  const chosenAuthor = filters.auteur ? list.items[0]?.author : undefined;

  return (
    <>
      <PageHeader
        title="Journal d’audit"
        summary={
          <>
            {list.total} {list.total > 1 ? 'lignes' : 'ligne'}
            {filters.auteur ? (
              <>
                {' '}
                pour <strong>{chosenAuthor ? authorName(chosenAuthor) : 'cet auteur'}</strong>.{' '}
                <Link href={withQuery(PATH, { ...filters, auteur: '' })}>
                  Voir tous les auteurs
                </Link>
              </>
            ) : (
              '. Chaque ligne est conservée 3 ans.'
            )}
          </>
        }
      />
      <FilterBar path={PATH} isFiltered={Object.values(filters).some(Boolean)}>
        {filters.auteur ? <input type="hidden" name="auteur" value={filters.auteur} /> : null}
        <Input label="Du" name="du" type="date" defaultValue={filters.du} />
        <Input label="Au" name="au" type="date" defaultValue={filters.au} />
        <Select
          label="Auteur"
          name="origine"
          placeholder="Tous les auteurs"
          options={AUDIT_AUTHORS}
          defaultValue={filters.origine}
        />
        <Select
          label="Action"
          name="action"
          placeholder="Toutes les actions"
          options={AUDIT_ACTIONS}
          defaultValue={filters.action}
        />
        <Select
          label="Objet"
          name="objet"
          placeholder="Tous les objets"
          options={AUDIT_OBJECTS}
          defaultValue={filters.objet}
        />
      </FilterBar>
      <DataTable
        caption="Journal d’audit, du plus récent au plus ancien"
        columns={COLUMNS}
        rows={list.items}
        rowKey={({ id }) => id}
        empty="Aucune ligne à afficher."
      />
      <Pagination list={list} path={PATH} filters={filters} />
    </>
  );
}
