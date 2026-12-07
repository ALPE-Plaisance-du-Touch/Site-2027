'use client';

import { useEffect, useRef } from 'react';

/** Moves to the first field in error after each refused submission, so that it is read out. */
export function useFocusOnError(state: object | null) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);
  return form;
}
