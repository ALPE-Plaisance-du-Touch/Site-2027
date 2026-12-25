import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { PublicationBadge } from '@/components/admin/PublicationPanel';
import { screensFor } from '@/components/admin/screens';
import { buttonClasses } from '@/components/ui/Button';
import { canOpen, hasRole } from '@/lib/access';
import type {
  AgendaEvent,
  ContentAction,
  ContentPage,
  Inbox,
  MembershipSummary,
  News,
  Page,
  PublicationStatus,
} from '@/lib/api-types';
import { currentSchoolYear, formatDay, formatEventDates } from '@/lib/dates';
import { readAsAccount, requireAccount } from '@/lib/session';
import { MANAGERS as MEMBERSHIP_MANAGERS, PATH as MEMBERSHIPS, readSummary } from './adhesions/read';
import { VisibilityBadge } from './agenda/VisibilityBadge';
import { READERS as MESSAGE_READERS } from './messages/read';

export const metadata: Metadata = { title: 'Tableau de bord' };

const DRAFTS_SHOWN = 6;
const EVENTS_SHOWN = 5;

interface Draft {
  kind: string;
  title: string;
  href: string;
  updatedAt: string;
  status: PublicationStatus;
}

/** The drafts of every kind of content, the latest changed first. */
async function readDrafts(): Promise<Draft[]> {
  const [news, upcoming, past, pages, actions] = await Promise.all([
    readAsAccount<Page<News>>('/api/news?status=DRAFT&pageSize=10'),
    readAsAccount<Page<AgendaEvent>>('/api/events?status=DRAFT&pageSize=10'),
    readAsAccount<Page<AgendaEvent>>('/api/events?status=DRAFT&when=past&pageSize=10'),
    readAsAccount<{ items: ContentPage[] }>('/api/pages?status=DRAFT'),
    readAsAccount<{ items: ContentAction[] }>('/api/actions?status=DRAFT'),
  ]);
  const of = (kind: string, screen: string) => (item: { id: string; updatedAt: string; status: PublicationStatus }, title: string) => ({
    kind,
    title,
    href: `${screen}/${encodeURIComponent(item.id)}`,
    updatedAt: item.updatedAt,
    status: item.status,
  });
  return [
    ...news.items.map((item) => of('Actualité', '/admin/actualites')(item, item.title)),
    ...[...upcoming.items, ...past.items].map((item) => of('Événement', '/admin/agenda')(item, item.title)),
    ...pages.items.map((item) => of('Page', '/admin/pages')(item, item.title)),
    ...actions.items.map((item) => of('Action', '/admin/actions')(item, item.name)),
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, DRAFTS_SHOWN);
}

/** The year's figures, with what waits elsewhere in management. */
async function readManagement() {
  const [summary, errors, changes] = await Promise.all([
    readSummary(''),
    readAsAccount<Page<unknown>>('/api/helloasso/notifications?result=ERROR&pageSize=1'),
    readAsAccount<Page<unknown>>('/api/proposed-changes?pageSize=1'),
  ]);
  return { ...summary, notificationErrors: errors.total, proposedChanges: changes.total };
}

/** What waits for the bureau or the treasury in management; later phases add theirs. */
function managementAlerts({
  firstYear,
  toReceive,
  doubles,
  otherSchools,
  notificationErrors,
  proposedChanges,
}: MembershipSummary & { notificationErrors: number; proposedChanges: number }) {
  const tab = (vue: string) => `${MEMBERSHIPS}?annee=${firstYear}&vue=${vue}`;
  const count = (value: number, one: string, many: string) => `${value} ${value > 1 ? many : one}`;
  return [
    { value: toReceive, text: count(toReceive, 'règlement à recevoir', 'règlements à recevoir'), href: tab('a-recevoir') },
    { value: doubles, text: count(doubles, 'double adhésion à traiter', 'doubles adhésions à traiter'), href: tab('doubles') },
    {
      value: otherSchools,
      text: count(otherSchools, 'famille avec un établissement à choisir', 'familles avec un établissement à choisir'),
      href: tab('autres-etablissements'),
    },
    {
      value: proposedChanges,
      text: count(proposedChanges, 'modification proposée à décider', 'modifications proposées à décider'),
      href: '/admin/modifications',
    },
    {
      value: notificationErrors,
      text: count(notificationErrors, 'notification HelloAsso en erreur', 'notifications HelloAsso en erreur'),
      href: '/admin/helloasso?vue=en-erreur',
    },
  ].filter(({ value }) => value > 0);
}

const SECTION = 'flex min-w-0 flex-col gap-4 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-6';

export default async function DashboardPage() {
  const account = await requireAccount();
  const screens = screensFor(account).flatMap((group) => group.screens);
  // A parent's account opens no screen of the administration: its place is « Ma famille ».
  if (screens.length === 0) redirect(account.familyId ? '/ma-famille' : '/admin/acces-refuse');
  const isEditor = hasRole(account, 'EDITOR');
  const [drafts, events] = isEditor
    ? await Promise.all([readDrafts(), readAsAccount<Page<AgendaEvent>>(`/api/events?pageSize=${EVENTS_SHOWN}`)])
    : [[], null];
  const [toHandle, memberships] = await Promise.all([
    canOpen(account, MESSAGE_READERS)
      ? readAsAccount<Inbox>('/api/contact-messages?pageSize=1').then(({ toHandle: count }) => count)
      : null,
    canOpen(account, MEMBERSHIP_MANAGERS) ? readManagement() : null,
  ]);
  const alerts = memberships ? managementAlerts(memberships) : [];

  return (
    <>
      <PageHeader
        title="Tableau de bord"
        summary={`Bonjour ${account.name}. Année scolaire ${currentSchoolYear()}.`}
        action={
          isEditor ? (
            <div className="flex flex-wrap gap-3">
              <Link href="/admin/actualites/nouvelle" className={buttonClasses({ size: 'lg' })}>
                Nouvelle actualité
              </Link>
              <Link href="/admin/agenda/nouveau" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
                Nouvel événement
              </Link>
            </div>
          ) : null
        }
      />
      {toHandle !== null ? (
        <section aria-labelledby="messages-title" className={`${SECTION} sm:flex-row sm:items-center sm:justify-between`}>
          <div className="flex flex-col gap-1">
            <h2 id="messages-title" className="text-xl">
              Messages de contact
            </h2>
            <p className="m-0">
              {toHandle === 0
                ? 'Aucun message à traiter.'
                : `${toHandle} ${toHandle > 1 ? 'messages' : 'message'} à traiter.`}
            </p>
          </div>
          <Link href="/admin/messages" className="self-start py-2 font-bold sm:self-center">
            Lire les messages&nbsp;→
          </Link>
        </section>
      ) : null}
      {memberships ? (
        <section aria-labelledby="management-title" className={SECTION}>
          <h2 id="management-title" className="text-xl">
            Adhésions {memberships.firstYear}-{memberships.firstYear + 1}
          </h2>
          <p className="m-0">
            {memberships.validated} {memberships.validated > 1 ? 'adhésions validées' : 'adhésion validée'}.
            {alerts.length === 0 ? ' Rien à traiter.' : ''}
          </p>
          {alerts.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {alerts.map(({ text, href }) => (
                <li key={href}>
                  <Link href={href} className="font-bold">
                    {text}&nbsp;→
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
      {isEditor && events ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="drafts-title" className={SECTION}>
            <h2 id="drafts-title" className="text-xl">
              Brouillons en cours
            </h2>
            {drafts.length === 0 ? (
              <p className="m-0">Aucun brouillon&nbsp;: tout est publié.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {drafts.map((draft) => (
                  <li key={draft.href} className="flex flex-col gap-1">
                    <Link href={draft.href} className="font-bold wrap-anywhere">
                      {draft.title}
                    </Link>
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <PublicationBadge status={draft.status} /> {draft.kind}, modifié le {formatDay(draft.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/actualites?etat=brouillons" className="self-start py-2 font-bold">
              Toutes les actualités en brouillon&nbsp;→
            </Link>
          </section>
          <section aria-labelledby="events-title" className={SECTION}>
            <h2 id="events-title" className="text-xl">
              Prochains événements
            </h2>
            {events.items.length === 0 ? (
              <p className="m-0">Aucun événement à venir.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {events.items.map((event) => (
                  <li key={event.id} className="flex flex-col gap-1">
                    <Link href={`/admin/agenda/${encodeURIComponent(event.id)}`} className="font-bold wrap-anywhere">
                      {event.title}
                    </Link>
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <VisibilityBadge visibility={event.visibility} /> {formatEventDates(event)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/admin/agenda" className="self-start py-2 font-bold">
              Tout l’agenda&nbsp;→
            </Link>
          </section>
        </div>
      ) : null}
      <section aria-labelledby="screens-title" className="flex flex-col gap-4">
        <h2 id="screens-title" className="text-xl">
          Vos écrans
        </h2>
        <ul className="m-0 grid list-none gap-4 p-0 lg:grid-cols-3">
          {screens.map(({ href, label, description }) => (
            <li key={href} className="flex flex-col gap-2 rounded-lg border border-line-subtle bg-card p-6 shadow-sm">
              <h3 className="text-lg">
                <Link href={href}>{label}</Link>
              </h3>
              <p className="m-0">{description}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
