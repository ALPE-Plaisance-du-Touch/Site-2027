import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterBar } from '@/components/admin/FilterBar';
import { Pagination } from '@/components/admin/Pagination';
import { Tabs } from '@/components/admin/Tabs';
import { cardClasses } from '@/components/site/Card';
import { PageHero } from '@/components/site/PageHero';
import { EventCards } from '@/components/site/summaries';
import { buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { eventMonth } from '@/lib/dates';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { ActionSummary, EventSummary, PublicList, PublicPagedList } from '@/lib/public-types';
import { choiceParam, pageParam, withQuery } from '@/lib/query';

const PATH = '/agenda';
const PAGE_SIZE = 10;
const LEAD = 'Les rendez-vous de l’association\u00a0: bourses, forum, réunions et assemblée générale.';
/** The feed, on our own origin through the relay of /api. */
const FEED_PATH = '/api/public/agenda.ics';

export const metadata: Metadata = publicMetadata({ title: 'Agenda', description: LEAD, path: PATH });

const PERIODS = new Map([
  ['a-venir', 'À venir'],
  ['passes', 'Passés'],
]);

/** Consecutive events of one month together, in the order of the API. */
function byMonth(events: EventSummary[]): [string, EventSummary[]][] {
  const months: [string, EventSummary[]][] = [];
  for (const event of events) {
    const month = eventMonth(event);
    const last = months.at(-1);
    if (last?.[0] === month) last[1].push(event);
    else months.push([month, [event]]);
  }
  return months;
}

export default async function AgendaPage({ searchParams }: PageProps<'/agenda'>) {
  const params = await searchParams;
  const actions = await readPublic<PublicList<ActionSummary>>('/api/public/actions');
  const actionChoices = new Map(actions.items.map(({ slug, name }) => [slug, name]));
  const filters = {
    quand: choiceParam(params, 'quand', PERIODS) || 'a-venir',
    action: choiceParam(params, 'action', actionChoices),
  };
  const isPast = filters.quand === 'passes';
  const page = pageParam(params);
  const events = await readPublic<PublicPagedList<EventSummary>>(
    withQuery('/api/public/events', {
      when: isPast ? 'past' : 'upcoming',
      action: filters.action,
      page,
      pageSize: PAGE_SIZE,
    }),
  );

  return (
    <>
      <PageHero title="Agenda" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-10 px-gutter py-12 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-8">
          <Tabs
            label="Période"
            current={filters.quand}
            tabs={[...PERIODS].map(([value, label]) => ({
              value,
              label,
              href: withQuery(PATH, { quand: value === 'a-venir' ? '' : value, action: filters.action }),
            }))}
          />
          <FilterBar path={PATH} isFiltered={Boolean(filters.action)}>
            {isPast ? <input type="hidden" name="quand" value={filters.quand} /> : null}
            <Select label="Action" name="action" placeholder="Toutes" options={actionChoices} defaultValue={filters.action} />
          </FilterBar>
          {events.items.length === 0 ? (
            <p className="m-0 text-md">{isPast ? 'Aucun événement passé.' : 'Aucun rendez-vous à venir pour le moment.'}</p>
          ) : (
            byMonth(events.items).map(([month, items]) => (
              <section key={month} aria-label={month} className="flex flex-col gap-4">
                <h2 className="font-heading text-sm font-bold tracking-caps text-accent uppercase">{month}</h2>
                <EventCards items={items} />
              </section>
            ))
          )}
          <Pagination list={events} path={PATH} filters={{ quand: isPast ? filters.quand : '', action: filters.action }} unit="Événements" />
        </div>

        <aside aria-labelledby="abonnement" className={`${cardClasses()} flex flex-col items-start gap-4 p-6 lg:w-sidebar lg:shrink-0`}>
          <h2 id="abonnement" className="text-xl">
            Ne manquez rien
          </h2>
          <p className="m-0 leading-normal">
            Abonnez votre agenda à celui de l’association&nbsp;: les nouveaux rendez-vous s’y ajoutent tout seuls, sur votre
            téléphone comme sur votre ordinateur.
          </p>
          <a href={FEED_PATH} className={buttonClasses({ size: 'lg', fullWidth: true })}>
            S’abonner à l’agenda
          </a>
          <p className="m-0 text-sm leading-normal text-muted">
            Format iCalendar, compatible avec les agendas Google, Apple et Outlook. Aucune inscription n’est nécessaire.
          </p>
          <Link href="/actualites" className="py-2 text-sm font-bold">
            Voir aussi les actualités&nbsp;→
          </Link>
        </aside>
      </div>
    </>
  );
}
