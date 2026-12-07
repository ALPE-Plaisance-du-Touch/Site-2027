import type { ComponentPropsWithRef } from 'react';

interface InputProps extends ComponentPropsWithRef<'input'> {
  label: string;
  name: string;
  hint?: string;
  /** What is wrong and how to fix it. */
  error?: string;
}

/**
 * A labelled text field. Optional fields say so, rather than marking every required one with an
 * asterisk. The text is 16 px: below that, iOS zooms in when the field is focused.
 */
export function Input({
  label,
  hint,
  error,
  required,
  id,
  className = '',
  ...rest
}: InputProps) {
  const fieldId = id ?? rest.name;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="text-sm font-bold text-strong">
        {label}
        {required ? null : <span className="font-regular text-muted"> (facultatif)</span>}
      </label>
      {hint ? (
        <p id={hintId} className="m-0 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      <input
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
        className={`min-h-control-lg w-full rounded-md border bg-white px-4 text-base text-strong placeholder:text-subtle disabled:bg-page-muted ${
          error ? 'border-danger' : 'border-line-control focus:border-primary'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p id={errorId} className="m-0 text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
