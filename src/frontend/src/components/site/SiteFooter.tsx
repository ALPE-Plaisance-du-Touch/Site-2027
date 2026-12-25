import Image from 'next/image';
import Link from 'next/link';
import logo from '@/assets/logo-alpe.png';
import { CONTACT_LINK, LEGAL_LINKS, type MenuEntry, type MenuLink } from './menu';

const LOGO_HEIGHT = 52;
const LOGO_WIDTH = Math.round((LOGO_HEIGHT * logo.width) / logo.height);

const INFORMATION: MenuLink[] = [...LEGAL_LINKS, { label: 'Plan du site', href: '/plan-du-site' }, { label: 'Connexion', href: '/connexion' }];

const LINK = 'inline-block border-0 py-2 text-on-brand underline-offset-4 hover:text-on-brand hover:underline';

function Column({ title, links }: { title: string; links: MenuLink[] }) {
  return (
    <nav aria-label={title} className="flex flex-col">
      <h2 className="mb-2 text-xs tracking-caps text-on-brand uppercase">{title}</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {links.map(({ label, href }) => (
          <li key={href}>
            {href.startsWith('/') ? (
              <Link href={href} className={LINK}>
                {label}
              </Link>
            ) : (
              <a href={href} className={LINK}>
                {label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Who we are, the useful and legal links, and the social networks set in the settings. */
export function SiteFooter({ menu, social }: { menu: MenuEntry[]; social: MenuLink[] }) {
  const [association] = menu;
  const about: MenuLink[] = [
    ...(association ? [{ label: 'Présentation', href: association.href }, ...(association.children ?? [])] : []),
    CONTACT_LINK,
  ];
  return (
    <footer className="bg-inverse text-on-brand [--focus-ring:var(--shadow-focus-orange)]">
      <div className="mx-auto grid max-w-page gap-10 px-gutter pt-12 pb-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col items-start gap-4">
          <Image
            src={logo}
            alt="ALPE"
            width={LOGO_WIDTH}
            height={LOGO_HEIGHT}
            className="box-content rounded-md bg-white p-2"
          />
          <p className="m-0 max-w-form text-sm leading-normal">
            Association locale, indépendante et apolitique de parents d’élèves de Plaisance du Touch.
            Association loi 1901 depuis 1987.
          </p>
        </div>
        <Column title="L’association" links={about} />
        <Column title="Informations" links={INFORMATION} />
        {social.length > 0 ? <Column title="Nous suivre" links={social} /> : null}
      </div>
      <div className="border-t border-link">
        <p className="mx-auto my-0 max-w-page px-gutter py-5 text-sm">
          © {new Date().getFullYear()} ALPE Plaisance du Touch · Ce site ne dépose aucun cookie de suivi.
        </p>
      </div>
    </footer>
  );
}
