'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';

interface DialogProps {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The browser's own modal dialog: it keeps the focus inside, closes with Escape and gives the
 * focus back to what opened it.
 */
export function Dialog({ title, open, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="editor-dialog-title"
      onClose={onClose}
      className="m-auto max-h-full w-full max-w-narrow overflow-y-auto rounded-lg border border-line-subtle bg-card p-5 shadow-lg backdrop:bg-inverse/50 md:p-8"
    >
      {open ? (
        <div className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-4">
            <h2 id="editor-dialog-title" className="text-xl">
              {title}
            </h2>
            <Button variant="ghost" onClick={onClose}>
              Fermer
            </Button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
