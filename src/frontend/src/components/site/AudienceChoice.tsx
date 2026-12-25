'use client';

import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';

// What Umami's script reads before counting a visit: set, this browser is never counted.
const KEY = 'umami.disabled';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** `null` where the browser keeps nothing: the choice then cannot be remembered. */
function refused(): boolean | null {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return null;
  }
}

function choose(refuse: boolean) {
  if (refuse) window.localStorage.setItem(KEY, '1');
  else window.localStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}

/**
 * Refuses or accepts the audience measurement for this browser. Without JavaScript the script of
 * the measurement does not run either: the server's text says so.
 */
export function AudienceChoice() {
  const state = useSyncExternalStore(subscribe, refused, () => undefined);
  if (state === undefined) {
    return <p>Sans JavaScript, le script de mesure ne s’exécute pas&nbsp;: vos visites ne sont pas comptées.</p>;
  }
  if (state === null) {
    return <p>Votre navigateur ne garde aucun réglage pour ce site&nbsp;: il ne peut pas retenir votre choix.</p>;
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <p role="status">
        {state ? 'Vos visites ne sont pas comptées sur ce navigateur.' : 'Vos visites sont comptées, sans cookie.'}
      </p>
      <Button variant="outline" onClick={() => choose(!state)}>
        {state ? 'Accepter la mesure d’audience' : 'Refuser la mesure d’audience'}
      </Button>
    </div>
  );
}
