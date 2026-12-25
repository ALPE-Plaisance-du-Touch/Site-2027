import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/Button';

export const metadata: Metadata = {
  title: 'Confirmer la connexion',
  // The address of this page holds the single-use token: never told to another site. Not
  // 'no-referrer', with which browsers send the form's origin as null, and the API refuses it.
  referrer: 'same-origin',
};

/**
 * Where the e-mail link leads. The token is only used when the person presses the button:
 * mail scanners open links, and would otherwise use it up before anyone does. The form posts it,
 * so that another site cannot sign a visitor in to an account of its own.
 */
export default async function ConfirmPage({ searchParams }: PageProps<'/connexion/confirmer'>) {
  const { token } = await searchParams;
  if (typeof token !== 'string' || token === '') redirect('/connexion?error=INVALID_TOKEN');

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl leading-snug">Confirmer la connexion</h1>
        <p className="m-0 text-md leading-normal">
          Une dernière étape&nbsp;: appuyez sur le bouton pour vous connecter sur cet appareil.
        </p>
      </div>
      <form action="/api/auth/magic-link/verify" method="post">
        <input type="hidden" name="token" value={token} />
        <Button type="submit" size="lg" fullWidth>
          Me connecter
        </Button>
      </form>
    </>
  );
}
