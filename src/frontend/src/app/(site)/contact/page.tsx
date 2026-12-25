import type { Metadata } from 'next';
import Link from 'next/link';
import { cardClasses } from '@/components/site/Card';
import { PageHero } from '@/components/site/PageHero';
import { Callout } from '@/components/ui/Callout';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { ActionSummary, PublicList, PublicSettings, SchoolSummary } from '@/lib/public-types';
import { textParam } from '@/lib/query';
import { sendMessage } from './actions';
import { ContactForm, type SubjectGroup } from './ContactForm';
import { ACTION_PREFIX, GENERAL_TOPICS, SCHOOL_PREFIX } from './fields';

const LEAD = 'Une question sur une école, une action ou votre adhésion\u00a0? Votre message arrive directement aux parents concernés.';

export const metadata: Metadata = publicMetadata({ title: 'Écrivez-nous', description: LEAD, path: '/contact' });

/** When the form is shown: the page renders on every request, never from a cache. */
const shownAt = () => Date.now();

/** The subject a button chose: an action, a school or a general topic, if the site knows it. */
function chosenSubject(params: Record<string, string | string[] | undefined>, groups: SubjectGroup[]): string {
  const action = textParam(params, 'action');
  const school = textParam(params, 'etablissement');
  const topic = textParam(params, 'sujet');
  const wanted = action ? `${ACTION_PREFIX}${action}` : school ? `${SCHOOL_PREFIX}${school}` : topic;
  const known = [...groups.flatMap(({ options }) => options), ...GENERAL_TOPICS].some(([value]) => value === wanted);
  return known ? wanted : '';
}

export default async function ContactPage({ searchParams }: PageProps<'/contact'>) {
  const params = await searchParams;
  const [actions, schools, settings] = await Promise.all([
    readPublic<PublicList<ActionSummary>>('/api/public/actions'),
    readPublic<PublicList<SchoolSummary>>('/api/public/schools'),
    readPublic<PublicSettings>('/api/public/settings'),
  ]);
  const groups: SubjectGroup[] = [
    { label: 'Une action', options: actions.items.map(({ slug, name }) => [`${ACTION_PREFIX}${slug}`, name]) },
    // To the general address until the lists of each school come, in lot 5.
    { label: 'Un établissement', options: schools.items.map(({ slug, fullName }) => [`${SCHOOL_PREFIX}${slug}`, fullName]) },
  ];
  const networks = [
    ['Facebook', settings.facebookUrl],
    ['Instagram', settings.instagramUrl],
    ['LinkedIn', settings.linkedinUrl],
  ].filter((network): network is [string, string] => Boolean(network[1]));

  return (
    <>
      <PageHero title="Écrivez-nous" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-gutter py-12 lg:flex-row lg:items-start">
        <div className="flex min-w-0 max-w-narrow flex-1 flex-col gap-6">
          {textParam(params, 'envoye') === '1' ? (
            <div role="status">
              <Callout tone="success" title="Votre message est envoyé">
                Merci. Nous sommes tous bénévoles&nbsp;: comptez quelques jours pour une réponse.
              </Callout>
            </div>
          ) : null}
          <ContactForm action={sendMessage} groups={groups} subject={chosenSubject(params, groups)} startedAt={shownAt()} />
        </div>

        <aside aria-label="Autres moyens de nous joindre" className="flex flex-col gap-5 lg:w-sidebar lg:shrink-0">
          <div className={`${cardClasses()} flex flex-col items-start gap-3 p-6`}>
            <h2 className="text-xl">Votre établissement</h2>
            <p className="m-0 leading-normal">
              Chaque fiche d’établissement propose un bouton pour écrire aux parents de l’association qui y sont présents.
            </p>
            <Link href="/etablissements" className="py-2 font-bold">
              Voir les établissements&nbsp;→
            </Link>
          </div>
          {networks.length > 0 ? (
            <div className={`${cardClasses()} flex flex-col items-start gap-3 p-6`}>
              <h2 className="text-xl">Nous suivre</h2>
              <p className="m-0 leading-normal">Les rendez-vous et les nouvelles de l’association sont aussi relayés sur nos réseaux.</p>
              <ul className="m-0 flex list-none flex-col p-0">
                {networks.map(([label, href]) => (
                  <li key={label}>
                    <a href={href} className="inline-block py-2 font-bold">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>
    </>
  );
}
