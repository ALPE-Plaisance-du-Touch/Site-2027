import type { ReactNode } from 'react';

export interface FieldText {
  label: string;
  hint?: ReactNode;
  /** What is wrong and how to fix it. */
  error?: string;
  /** Says so in the label. Required fields are not marked: they are the usual case. */
  optional?: boolean;
}

/** Look shared by every text field and list. 16 px: below that, iOS zooms in on focus. */
export function controlClasses(hasError: boolean): string {
  return `min-h-control-lg w-full rounded-md border bg-white px-4 text-base text-strong placeholder:text-subtle disabled:bg-page-muted ${
    hasError ? 'border-danger' : 'border-line-control focus:border-primary'
  }`;
}

/** Attributes that tie a control to its hint and its error. */
export function describedBy(id: string, { hint, error }: Pick<FieldText, 'hint' | 'error'>) {
  const ids = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return { 'aria-invalid': error ? true : undefined, 'aria-describedby': ids || undefined };
}

export function FieldHint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={`${id}-hint`} className="m-0 text-sm leading-normal text-muted">
      {children}
    </p>
  );
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={`${id}-error`} className="m-0 text-sm font-semibold text-danger">
      {children}
    </p>
  );
}

/**
 * Label above, then the control, its error and its hint, as in the design system. Side by side in a
 * grid, fields share its rows: a label on two lines or a lone hint never shifts a control.
 */
export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: FieldText & { id: string; children: ReactNode }) {
  return (
    <div className="row-span-2 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-2">
      <label htmlFor={id} className="self-end text-sm font-bold text-strong">
        {label}
        {optional ? <span className="font-regular text-muted"> (facultatif)</span> : null}
      </label>
      <div className="flex min-w-0 flex-col gap-2">
        {children}
        {error ? <FieldError id={id}>{error}</FieldError> : null}
        {hint ? <FieldHint id={id}>{hint}</FieldHint> : null}
      </div>
    </div>
  );
}
