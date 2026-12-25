import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { JsonLd } from '@/components/site/JsonLd';
import { KeyFigures } from '@/components/site/KeyFigures';
import { SchoolChip } from '@/components/site/SchoolChip';
import { SectionTitle } from '@/components/site/SectionTitle';
import { Swoosh } from '@/components/site/Swoosh';
import { ActionCards, EventCards, NewsCards } from '@/components/site/summaries';
import { buttonClasses } from '@/components/ui/Button';
import { formatEuros } from '@/lib/money';
import { readPublic } from '@/lib/public-api';
import type {
  ActionSummary,
  EventSummary,
  NewsSummary,
  PublicList,
  PublicMembership,
  PublicPagedList,
  PublicSettings,
  SchoolSummary,
} from '@/lib/public-types';
import { absolute, publicMetadata } from '@/lib/seo';
import { SITE_DESCRIPTION, SITE_NAME } from '@/lib/site';

export const metadata: Metadata = publicMetadata({ title: SITE_NAME, description: SITE_DESCRIPTION, path: '/', isHome: true });

const SHOWN = 3;

function Section({ id, muted = false, children }: { id: string; muted?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`py-16 ${muted ? 'bg-page-muted' : ''}`}>
      <div className="mx-auto flex max-w-page flex-col gap-8 px-gutter">{children}</div>
    </section>
  );
}

const more = (href: string, label: string) => (
  <Link href={href} className="self-start py-2 font-bold">
    {label}&nbsp;→
  </Link>
);

export default async function HomePage() {
  const [settings, actions, events, news, schools, membership] = await Promise.all([
    readPublic<PublicSettings>('/api/public/settings'),
    readPublic<PublicList<ActionSummary>>('/api/public/actions'),
    readPublic<PublicPagedList<EventSummary>>(`/api/public/events?pageSize=${SHOWN}`),
    readPublic<PublicPagedList<NewsSummary>>(`/api/public/news?pageSize=${SHOWN}`),
    readPublic<PublicList<SchoolSummary>>('/api/public/schools'),
    readPublic<PublicMembership>('/api/public/membership'),
  ]);

  const networks = [settings.facebookUrl, settings.instagramUrl, settings.linkedinUrl].filter(Boolean);
  return (
    <>
      <JsonLd
        data={{
          '@type': 'Organization',
          name: SITE_NAME,
          alternateName: 'ALPE — Association Locale de Parents d’Élèves',
          url: absolute('/'),
          logo: absolute('/partage.png'),
          description: SITE_DESCRIPTION,
          foundingDate: '1987',
          ...(networks.length > 0 && { sameAs: networks }),
        }}
      />
      <div className="border-b border-line-subtle bg-page-muted">
        <div className="mx-auto flex max-w-page flex-col items-start gap-6 px-gutter py-16 sm:py-20">
          <div className="flex flex-col gap-3">
            <h1 className="text-4xl sm:text-5xl">
              Le bien-être de l’élève, <span className="text-accent">depuis 1987</span>
            </h1>
            <Swoosh className="h-5 w-48" />
          </div>
          <p className="m-0 max-w-narrow text-lg leading-normal">
            Nous sommes une association locale, indépendante et apolitique de parents d’élèves de Plaisance du Touch,
            présente de la petite section à la terminale.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/adhesion" className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
              Adhérer
            </Link>
            <Link href="/actions" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
              Découvrir nos actions
            </Link>
          </div>
        </div>
      </div>

      <KeyFigures figures={settings.keyFigures} label="L’association en chiffres" />

      {actions.items.length > 0 ? (
        <Section id="actions">
          <SectionTitle
            id="actions"
            eyebrow="Nos actions"
            title="Ce que nous faisons, concrètement"
            lead="Représenter les parents, faire vivre l’association par ses événements, et peser sur le quotidien scolaire."
          />
          <ActionCards items={actions.items} files={actions.files} headingLevel={3} />
        </Section>
      ) : null}

      {events.items.length > 0 ? (
        <Section id="rendez-vous" muted>
          <SectionTitle id="rendez-vous" eyebrow="Prochains rendez-vous" title="L’agenda de l’association" />
          <EventCards items={events.items} />
          {more('/agenda', 'Tout l’agenda')}
        </Section>
      ) : null}

      {news.items.length > 0 ? (
        <Section id="actualites">
          <SectionTitle id="actualites" eyebrow="Actualités" title="Les dernières nouvelles" />
          <NewsCards items={news.items} files={news.files} />
          {more('/actualites', 'Toutes les actualités')}
        </Section>
      ) : null}

      {schools.items.length > 0 ? (
        <Section id="etablissements" muted>
          <SectionTitle
            id="etablissements"
            eyebrow="Les établissements"
            title="Présents de la maternelle au lycée"
          />
          <ul className="m-0 grid list-none gap-3 p-0 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
            {schools.items.map(({ id, shortName, slug, type, town }) => (
              <li key={id} className="flex [&>a]:flex-1">
                <SchoolChip name={shortName} type={type} town={town} href={`/etablissements/${slug}`} />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <section aria-labelledby="adherer" className="mx-auto w-full max-w-page px-gutter py-16">
        <div className="flex flex-col items-start gap-5 rounded-2xl bg-inverse p-8 [--focus-ring:var(--shadow-focus-orange)] sm:p-12">
          <SectionTitle
            id="adherer"
            inverse
            title={
              membership.feeCents !== null
                ? `${formatEuros(membership.feeCents)} par famille, et vous comptez dans les décisions`
                : 'Une adhésion par famille, et vous comptez dans les décisions'
            }
            lead={`L’adhésion vaut pour l’année scolaire ${membership.schoolYear}. La cotisation et les bourses sont nos seules ressources.`}
          />
          <Link
            href="/adhesion"
            className="inline-flex min-h-control-lg items-center rounded-pill bg-white px-8 font-bold text-link hover:text-link-hover"
          >
            Adhérer
          </Link>
        </div>
      </section>
    </>
  );
}
