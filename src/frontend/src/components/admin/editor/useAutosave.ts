'use client';

import { useCallback, useEffect, useRef, useTransition, type RefObject } from 'react';

const DELAY_MS = 3000;

/**
 * Saves a draft a few seconds after the last change, through the same Server Action as
 * « Enregistrer », with `autosave` set so that it answers instead of leaving the page.
 */
export function useAutosave(
  form: RefObject<HTMLFormElement | null>,
  dispatch: (data: FormData) => void,
  isEnabled: boolean,
) {
  const timer = useRef<number | undefined>(undefined);
  const [isSaving, startTransition] = useTransition();

  const schedule = useCallback(() => {
    if (!isEnabled) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const element = form.current;
      if (!element) return;
      const data = new FormData(element);
      data.set('autosave', '1');
      startTransition(() => dispatch(data));
    }, DELAY_MS);
  }, [dispatch, form, isEnabled]);

  // A submission by hand replaces the save to come.
  const cancel = useCallback(() => window.clearTimeout(timer.current), []);
  useEffect(() => cancel, [cancel]);

  return { schedule, cancel, isSaving };
}
