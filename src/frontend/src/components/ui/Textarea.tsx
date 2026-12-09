import type { ComponentPropsWithRef } from 'react';
import { Field, controlClasses, describedBy, type FieldText } from './Field';

type TextareaProps = FieldText & ComponentPropsWithRef<'textarea'> & { name: string };

/** A labelled field of several lines, such as an address or opening hours. */
export function Textarea({
  label,
  hint,
  error,
  optional,
  className = '',
  rows = 3,
  ...rest
}: TextareaProps) {
  const id = rest.id ?? rest.name;
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        {...describedBy(id, { hint, error })}
        className={`${controlClasses(Boolean(error))} py-3 leading-normal ${className}`}
        rows={rows}
        {...rest}
        id={id}
      />
    </Field>
  );
}
