import type { ComponentPropsWithRef } from 'react';
import { Field, controlClasses, describedBy, type FieldText } from './Field';

type InputProps = FieldText & ComponentPropsWithRef<'input'> & { name: string };

/** A labelled text field. */
export function Input({ label, hint, error, optional, className = '', ...rest }: InputProps) {
  const id = rest.id ?? rest.name;
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <input
        {...describedBy(id, { hint, error })}
        className={`${controlClasses(Boolean(error))} ${className}`}
        {...rest}
        id={id}
      />
    </Field>
  );
}
