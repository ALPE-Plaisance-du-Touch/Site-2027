'use client';

import { Main } from '@/components/Main';
import { Button } from '@/components/ui/Button';

/** Shown when a page could not be built. Details stay in the server logs. */
export default function ErrorPage() {
  return (
    <Main className="mx-auto flex max-w-narrow flex-col items-start gap-6 px-gutter py-20">
      <title>Page indisponible</title>
      <h1>Page indisponible</h1>
      <p className="text-lg">
        Un problème nous empêche d’afficher cette page. Réessayez dans quelques minutes.
      </p>
      <Button size="lg" onClick={() => window.location.reload()}>
        Réessayer
      </Button>
    </Main>
  );
}
