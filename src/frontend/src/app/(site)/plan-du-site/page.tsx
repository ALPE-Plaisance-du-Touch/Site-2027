import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/site/PageHero';
import { accountLink } from '@/components/site/account-link';
import { CONTACT_LINK, LEGAL_LINKS, MAIN_MENU, MEMBERSHIP_LINK, menuFor, type MenuLink } from '@/components/site/menu';
import { readPublic } from '@/lib/public-api';
import type { ActionSummary, PublicList, SchoolSummary } from '@/lib/public-types';
import { publicMetadata } from '@/lib/seo';

const LEAD = 'Toutes les pages du site, en un coup d’œil.';

export const metadata: Metadata = publicMetadata({ title: 'Plan du site', description: LEAD, path: '/plan-du-site' });

interface TreePage {
  id: string;
  title: string;
  path: string;
  depth: number;
}

interface Branch extends MenuLink {
  children: Branch[];
}

/** The pages of the tree, flat in their order, nested again by their depth. */
function nest(pages: TreePage[]): Branch[] {
  const roots: Branch[] = [];
  const open: Branch[] = [];
  for (const { title, path, depth } of pages) {
    const branch: Branch = { label: title, href: path, children: [] };
    open.length = depth;
    const parent = open[depth - 1];
    (parent ? parent.children : roots).push(branch);
    open[depth] = branch;
  }
  return roots;
}

function Links({ links }: { links: Branch[] }) {
  return (
    <ul className="m-0 flex flex-col gap-1 pl-6">
      {links.map(({ label, href, children }) => (
        <li key={href}>
          <Link href={href} className="inline-block py-1 underline">
            {label}
          </Link>
          {children.length > 0 ? <Links links={children} /> : null}
        </li>
      ))}
    </ul>
  );
}

const leaf = ({ label, href }: MenuLink): Branch => ({ label, href, children: [] });

/** RGAA 12.1: a second way through the site, beside the menu. */
export default async function SiteMapPage() {
  const [tree, actions, schools, account] = await Promise.all([
    readPublic<{ items: TreePage[] }>('/api/public/pages/tree'),
    readPublic<PublicList<ActionSummary>>('/api/public/actions'),
    readPublic<PublicList<SchoolSummary>>('/api/public/schools'),
    accountLink(),
  ]);
  const fixed = new Set([...MAIN_MENU.flatMap((entry) => [entry.href, ...(entry.children ?? []).map(({ href }) => href)]), ...LEGAL_LINKS.map(({ href }) => href)]);
  const pages = nest(tree.items.filter(({ path }) => !fixed.has(path)));
  const below: Record<string, Branch[]> = {
    '/etablissements': schools.items.map(({ fullName, slug }) => leaf({ label: fullName, href: `/etablissements/${slug}` })),
    '/actions': actions.items.map(({ name, slug }) => leaf({ label: name, href: `/actions/${slug}` })),
  };
  const site: Branch[] = [
    { label: 'Accueil', href: '/', children: [] },
    ...menuFor(new Set(tree.items.map(({ path }) => path))).map(({ label, href, children }) => ({
      label,
      href,
      children: [...(children ?? []).map(leaf), ...(below[href] ?? [])],
    })),
    leaf(MEMBERSHIP_LINK),
    leaf(CONTACT_LINK),
  ];
  const information: Branch[] = [
    ...LEGAL_LINKS.map(leaf),
    leaf({ label: 'Mesure d’audience', href: '/mesure-d-audience' }),
    leaf(account),
  ];
  return (
    <>
      <PageHero title="Plan du site" trail={[]} lead={LEAD} />
      <div className="mx-auto flex w-full max-w-page flex-col gap-8 px-gutter py-12 [&>*]:max-w-narrow">
        <section aria-labelledby="plan-site" className="flex flex-col gap-3">
          <h2 id="plan-site">Le site</h2>
          <Links links={site} />
        </section>
        {pages.length > 0 ? (
          <section aria-labelledby="plan-pages" className="flex flex-col gap-3">
            <h2 id="plan-pages">Autres pages</h2>
            <Links links={pages} />
          </section>
        ) : null}
        <section aria-labelledby="plan-informations" className="flex flex-col gap-3">
          <h2 id="plan-informations">Informations</h2>
          <Links links={information} />
        </section>
      </div>
    </>
  );
}
