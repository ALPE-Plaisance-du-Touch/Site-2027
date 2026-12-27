import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar } from '@/components/admin/FilterBar';
import { PageHeader } from '@/components/admin/PageHeader';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { Select } from '@/components/ui/Select';
import type { Inbox } from '@/lib/api-types';
import { formatMoment } from '@/lib/dates';
import { CONTACT_STATES, CONTACT_TOPICS } from '@/lib/labels';
import { choiceParam, pageParam, textParam, withQuery } from '@/lib/query';
import { readAsAccount, requireAccess } from '@/lib/session';
import { MessageDetail } from './MessageDetail';
import { PATH, READERS, STATES, readMessage } from './read';

export const metadata: Metadata = { title: 'Messages de contact' };

const PAGE_SIZE = 20;

const plural = (count: number) => `${count} ${count > 1 ? 'messages' : 'message'}`;

export default async function MessagesPage({ searchParams }: PageProps<'/admin/messages'>) {
  await requireAccess(READERS);
  const params = await searchParams;
  const filters = {
    etat: choiceParam(params, 'etat', CONTACT_STATES) || 'a-traiter',
    sujet: choiceParam(params, 'sujet', CONTACT_TOPICS),
  };
  const page = pageParam(params);
  const selectedId = textParam(params, 'message');

  const [inbox, selected] = await Promise.all([
    readAsAccount<Inbox>(
      withQuery('/api/contact-messages', {
        state: STATES.get(filters.etat) ?? 'TO_HANDLE',
        topic: filters.sujet,
        page,
        pageSize: PAGE_SIZE,
      }),
    ),
    selectedId ? readMessage(encodeURIComponent(selectedId)) : null,
  ]);
  // The list as it is now, to come back to after a change.
  const listQuery = new URLSearchParams(
    Object.entries({ ...filters, page: page > 1 ? String(page) : '' }).filter(([, value]) => value),
  ).toString();
  const listFilters = { etat: filters.etat, sujet: filters.sujet };
  const isHandled = filters.etat === 'traites';

  return (
    <>
      <PageHeader
        title="Messages de contact"
        summary={inbox.toHandle > 0 ? `${plural(inbox.toHandle)} à traiter.` : 'Aucun message à traiter.'}
      />

      <Tabs
        label="État des messages"
        current={filters.etat}
        tabs={[...CONTACT_STATES].map(([value, label]) => ({
          value,
          label,
          href: withQuery(PATH, { etat: value, sujet: filters.sujet }),
        }))}
      />

      <FilterBar path={PATH} isFiltered={Boolean(filters.sujet)}>
        <input type="hidden" name="etat" value={filters.etat} />
        <Select label="Sujet" name="sujet" placeholder="Tous" options={CONTACT_TOPICS} defaultValue={filters.sujet} />
      </FilterBar>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className={`flex min-w-0 flex-col gap-6 ${selected ? 'lg:w-1/3 lg:shrink-0' : 'flex-1'}`}>
          {inbox.items.length === 0 ? (
            <p className="m-0 rounded-lg border border-line-subtle bg-card p-6 text-md shadow-sm">
              {isHandled ? 'Aucun message traité.' : 'Aucun message à traiter.'}
            </p>
          ) : (
            <ul
              aria-label={isHandled ? 'Messages traités' : 'Messages à traiter'}
              className="m-0 flex list-none flex-col overflow-hidden rounded-lg border border-line-subtle bg-card p-0 shadow-sm"
            >
              {inbox.items.map(({ id, name, subject, receivedAt }) => {
                const isSelected = id === selected?.id;
                const linkClass = 'font-bold wrap-anywhere';
                return (
                  <li
                    key={id}
                    className={`flex flex-col gap-1 border-t border-line-subtle px-5 py-4 first:border-t-0 ${isSelected ? 'bg-page-muted' : ''}`}
                  >
                    {/* Beside the list on a wide screen, alone on a phone. */}
                    <Link
                      href={withQuery(PATH, { ...listFilters, page: page > 1 ? page : '', message: id })}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`hidden lg:inline ${linkClass}`}
                    >
                      {name}
                    </Link>
                    <Link href={`${PATH}/${encodeURIComponent(id)}`} className={`lg:hidden ${linkClass}`}>
                      {name}
                    </Link>
                    <span className="text-sm text-muted">
                      {subject} · reçu le {formatMoment(receivedAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination list={inbox} path={PATH} filters={listFilters} unit="Messages" />
        </div>
        {selected ? (
          <div className="min-w-0 flex-1">
            <MessageDetail message={selected} list={listQuery} headingLevel={2} />
          </div>
        ) : null}
      </div>
    </>
  );
}
