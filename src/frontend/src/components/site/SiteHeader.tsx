import Image from 'next/image';
import Link from 'next/link';
import logo from '@/assets/logo-alpe.png';
import { buttonClasses } from '@/components/ui/Button';
import { MEMBERSHIP_LINK, MY_FAMILY_LINK, type MenuEntry, type MenuLink } from './menu';
import { NavLink } from './NavLink';
import { PhoneMenu } from './PhoneMenu';

const LOGO_HEIGHT = 60;
const LOGO_WIDTH = Math.round((LOGO_HEIGHT * logo.width) / logo.height);

/**
 * Logo, main menu and the « Adhérer » button, and « Ma famille » once signed in; on a phone, the
 * menu unfolds below.
 */
export function SiteHeader({ menu, social, isSignedIn }: { menu: MenuEntry[]; social: MenuLink[]; isSignedIn: boolean }) {
  return (
    // Not selectable: a click on or beside a name would leave a text cursor in it, as in a field.
    <header className="relative border-b border-line-subtle bg-page shadow-sm select-none">
      <div className="mx-auto flex max-w-page items-center justify-between gap-4 px-gutter py-4">
        <Link href="/" className="flex shrink-0 border-0">
          <Image
            src={logo}
            alt="ALPE — Association Locale de Parents d’Élèves, Plaisance du Touch, retour à l’accueil"
            width={LOGO_WIDTH}
            height={LOGO_HEIGHT}
            preload
          />
        </Link>
        <nav aria-label="Navigation principale" className="hidden items-center gap-1 lg:flex">
          {menu.map(({ label, href }) => (
            <NavLink
              key={href}
              href={href}
              className="rounded-pill border-0 px-4 py-3 font-heading text-sm font-bold text-strong hover:bg-brand-soft"
              currentClassName="bg-brand-soft text-link"
            >
              {label}
            </NavLink>
          ))}
          {isSignedIn ? (
            <NavLink
              href={MY_FAMILY_LINK.href}
              className="rounded-pill border-0 px-4 py-3 font-heading text-sm font-bold text-strong hover:bg-brand-soft"
              currentClassName="bg-brand-soft text-link"
            >
              {MY_FAMILY_LINK.label}
            </NavLink>
          ) : null}
          <NavLink
            href={MEMBERSHIP_LINK.href}
            className={`ml-2 ${buttonClasses({ variant: 'secondary', size: 'lg' })}`}
            currentClassName=""
          >
            {MEMBERSHIP_LINK.label}
          </NavLink>
        </nav>
        <div className="flex items-center gap-2 lg:hidden">
          {/* Too wide beside the menu at 320 px: the menu carries it there. */}
          <div className="hidden sm:block">
            <Link href={MEMBERSHIP_LINK.href} className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
              {MEMBERSHIP_LINK.label}
            </Link>
          </div>
          <PhoneMenu menu={menu} social={social} isSignedIn={isSignedIn} />
        </div>
      </div>
    </header>
  );
}
