import type { Metadata } from 'next';
import Link from 'next/link';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { Input } from '@/components/ui/Input';
import { callApi } from '@/lib/api';
import { requestSignInLink } from './actions';
import { INVALID_EMAIL, describeFailure } from './messages';

type Props = PageProps<'/connexion'>;

async function readState(searchParams: Props['searchParams']) {
  const { envoye, error } = await searchParams;
  return { isSent: envoye !== undefined, error: [error].flat()[0] };
}

/** The outcome is in the title too: it is what a screen reader says first on a new page. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { isSent, error } = await readState(searchParams);
  if (error) return { title: 'Erreur\u00a0: connexion' };
  return { title: isSent ? 'Lien envoyé\u00a0: connexion' : 'Connexion' };
}

async function isGoogleAvailable(): Promise<boolean> {
  try {
    const response = await callApi('/api/auth/methods');
    return response.ok && ((await response.json()) as { google: boolean }).google;
  } catch {
    // The page stays usable; asking for a link will say what is wrong.
    return false;
  }
}

export default async function SignInPage({ searchParams }: Props) {
  const { isSent, error } = await readState(searchParams);
  const isEmailInvalid = error === INVALID_EMAIL;
  const failure = error && !isEmailInvalid ? describeFailure(error) : null;

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-2xl leading-snug">Connexion</h1>
        <p className="m-0 text-md leading-normal">
          Saisissez votre adresse&nbsp;: nous vous envoyons un lien pour vous connecter, sans mot de
          passe.
        </p>
        <p className="m-0 text-md leading-normal">
          Parent d’une famille adhérente&nbsp;: utilisez l’adresse donnée à l’adhésion pour ouvrir «&nbsp;Ma famille&nbsp;».
        </p>
      </div>

      {/* Always present: a live region announces what is added to it, not its own arrival. */}
      <div role="status" className="empty:hidden">
        {failure ? (
          <Callout tone="danger" title={failure.title}>
            {failure.text}
          </Callout>
        ) : null}
        {isSent ? (
          <Callout tone="success" title="Demande enregistrée">
            Si cette adresse nous est connue, un lien de connexion arrive dans votre boîte en
            quelques minutes. Il est valable 15 minutes. Pensez à regarder dans les courriers
            indésirables.
          </Callout>
        ) : null}
      </div>

      <form action={requestSignInLink} className="flex flex-col gap-4">
        <Input
          // Mounted again when the error appears, so that it takes the focus and is read out.
          key={isEmailInvalid ? 'invalid' : 'valid'}
          autoFocus={isEmailInvalid}
          label="Adresse e-mail"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="prenom.nom@exemple.fr"
          maxLength={254}
          required
          error={
            isEmailInvalid
              ? 'Cette adresse n’est pas valide. Exemple\u00a0: prenom.nom@exemple.fr'
              : undefined
          }
        />
        <Button type="submit" size="lg" fullWidth>
          Recevoir un lien de connexion
        </Button>
      </form>

      {(await isGoogleAvailable()) ? (
        <>
          <div className="flex items-center gap-3 text-sm text-muted">
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
            ou
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
          </div>
          {/* A plain link: nothing may prefetch it, and a form could not lead to another site. The
              catch-all of the public pages makes the linter take this route handler for a page. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/connexion/google"
            className={buttonClasses({ variant: 'outline', size: 'lg', fullWidth: true })}
          >
            Continuer avec Google
          </a>
        </>
      ) : null}

      <Link href="/" className="self-start py-2 font-bold">
        ← Retour au site
      </Link>
    </>
  );
}
