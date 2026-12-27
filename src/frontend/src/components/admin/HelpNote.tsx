'use client';

import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

const neverChanges = () => () => {};

/** Whether this browser has already closed the note. One that keeps nothing shows it each time. */
function wasRead(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

function markRead(key: string) {
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // Closed for this visit only.
  }
}

/**
 * An explanation open until it has been read, then folded behind its title. Remembered by the
 * browser, not by a cookie: the session's is the only one. Without JavaScript it stays open.
 */
export function HelpNote({ name, title, children }: { /** One per note, kept by browsers. */ name: string; title: string; children: ReactNode }) {
  const key = `aide.${name}`;
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const isReady = useSyncExternalStore(neverChanges, () => true, () => false);
  const isUnread = useSyncExternalStore(neverChanges, () => !wasRead(key), () => true);
  const isOpen = chosen ?? isUnread;

  function close() {
    markRead(key);
    setChosen(false);
  }

  return (
    <section aria-label={title} className="flex flex-col items-start gap-2">
      {isReady ? (
        <button
          ref={toggle}
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => (isOpen ? close() : setChosen(true))}
          className="inline-flex min-h-control-lg cursor-pointer items-center gap-2 rounded-pill border-0 bg-transparent px-2 text-left font-bold text-link hover:bg-brand-soft"
        >
          <Icon icon={faCircleInfo} className="h-5" />
          {title}
        </button>
      ) : (
        <p className="m-0 flex min-h-control-lg items-center gap-2 px-2 font-bold text-link">
          <Icon icon={faCircleInfo} className="h-5" />
          {title}
        </p>
      )}
      <div id={id} hidden={!isOpen} className="w-full rounded-lg bg-info-soft p-5">
        <div className="flex max-w-narrow flex-col items-start gap-3">
          {children}
          {isReady ? (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                close();
                // This button goes away: the keyboard stays where the note can be opened again.
                toggle.current?.focus();
              }}
            >
              J’ai compris
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
