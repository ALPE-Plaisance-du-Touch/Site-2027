'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/Button';

const subscribe = () => () => {};

/** Absent without JavaScript, or where the browser forbids copying: the field can be selected. */
export function CopyButton({ text }: { text: string }) {
  const canCopy = useSyncExternalStore(
    subscribe,
    () => Boolean(navigator.clipboard),
    () => false,
  );
  const [message, setMessage] = useState('');
  if (!canCopy) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Jeton copié');
    } catch {
      setMessage('Copie impossible\u00a0: sélectionnez le texte');
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="lg" onClick={copy}>
        Copier
      </Button>
      <span role="status" className="text-sm">
        {message}
      </span>
    </div>
  );
}
