'use client';

import { Button } from '@/components/ui/Button';

/** A public page that could not be built, in the site's chrome. Details stay in the server logs. */
export default function SiteError() {
  return (
    <div className="mx-auto flex w-full max-w-page flex-col items-start gap-6 px-gutter py-16">
      <title>Page indisponible</title>
      <h1 className="text-3xl sm:text-4xl">Page indisponible</h1>
      <p className="m-0 max-w-narrow text-lg">
        Un problème nous empêche d’afficher cette page. Réessayez dans quelques minutes.
      </p>
      <Button size="lg" onClick={() => window.location.reload()}>
        Réessayer
      </Button>
    </div>
  );
}
