'use client';

import { useActionState, useRef, type ReactNode } from 'react';
import { useFocusOnError } from '@/components/admin/useFocusOnError';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import type { ContentFormState } from '@/lib/content-form';
import { useAutosave } from './useAutosave';

export const CONTENT_FORM_ID = 'content-form';

const TIME = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone: 'Europe/Paris' });

interface ContentFormProps<Field extends string> {
  action: (previous: ContentFormState<Field> | null, form: FormData) => Promise<ContentFormState<Field>>;
  initial: ContentFormState<Field>['values'];
  /** Drafts only: a published content changes when someone presses « Enregistrer ». */
  autosave: boolean;
  submitLabel: string;
  /** The publication panel, with forms of its own. */
  publication?: ReactNode;
  /** Title, text and content. `onChange` feeds the autosave. */
  main: (state: Pick<ContentFormState<Field>, 'values' | 'errors'>, onChange: () => void) => ReactNode;
  /** The settings beside: their fields belong to the form through `form={CONTENT_FORM_ID}`. */
  settings: (state: Pick<ContentFormState<Field>, 'values' | 'errors'>) => ReactNode;
}

/** The form of a content: its text on one side, its publication and settings on the other. */
export function ContentForm<Field extends string>(props: ContentFormProps<Field>) {
  const [state, dispatch, isPending] = useActionState(props.action, null);
  const form = useRef<HTMLFormElement>(null);
  const autosave = useAutosave(form, dispatch, props.autosave);
  const wasAutosave = state?.autosave === true;
  // An autosave refused while typing must not move the focus away.
  const focusRef = useFocusOnError(wasAutosave ? null : state);
  const current: Pick<ContentFormState<Field>, 'values' | 'errors'> = {
    values: state?.values ?? props.initial,
    errors: state?.errors ?? {},
  };

  const status = autosave.isSaving
    ? 'Enregistrement automatique…'
    : state?.savedAt
      ? `Enregistré automatiquement à ${TIME.format(new Date(state.savedAt))}`
      : wasAutosave
        ? 'Enregistrement automatique impossible\u00a0: vérifiez les champs signalés.'
        : '';

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <form
        id={CONTENT_FORM_ID}
        ref={(element) => {
          form.current = element;
          focusRef.current = element;
        }}
        action={dispatch}
        onInput={autosave.schedule}
        onSubmit={autosave.cancel}
        noValidate
        className="flex min-w-0 flex-1 flex-col gap-6 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-8"
      >
        {props.main(current, autosave.schedule)}
        {current.errors.form ? <Callout tone="danger" title={current.errors.form} /> : null}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={isPending && !autosave.isSaving}>
            {props.submitLabel}
          </Button>
          <p role="status" className="m-0 text-sm text-muted">
            {status}
          </p>
        </div>
      </form>
      <div className="flex flex-col gap-6 lg:w-sidebar lg:shrink-0">
        {props.publication}
        <section
          aria-labelledby="settings-title"
          // Its fields belong to the form, but their events do not go through it.
          onInput={autosave.schedule}
          className="flex flex-col gap-5 rounded-lg border border-line-subtle bg-card p-5 shadow-sm"
        >
          <h2 id="settings-title" className="text-xl">
            Réglages
          </h2>
          {props.settings(current)}
        </section>
      </div>
    </div>
  );
}
