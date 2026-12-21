import type { Metadata } from 'next';
import Link from 'next/link';
import { Main } from '@/components/Main';

export const metadata: Metadata = { title: 'Trop de demandes', robots: { index: false } };

/**
 * Where an account lands when the API counts too many calls in a minute. Calls no API itself, so
 * that it shows even then.
 */
export default function TooManyRequestsPage() {
  return (
    <Main className="mx-auto flex max-w-narrow flex-col items-start gap-6 px-gutter py-20">
      <h1>Trop de demandes</h1>
      <p className="text-lg">
        Le site a reçu beaucoup de demandes de votre part en une minute. Attendez une minute, puis revenez à la page où
        vous étiez. Si vous veniez d’enregistrer, vérifiez que c’est bien pris en compte.
      </p>
      <Link href="/admin" className="font-bold underline">
        Accueil de l’administration
      </Link>
    </Main>
  );
}
