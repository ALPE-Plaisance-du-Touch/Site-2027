import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import type { ComponentPropsWithRef } from 'react';
import { Field, controlClasses, describedBy, type FieldText } from './Field';
import { Icon } from './Icon';

type SelectProps = FieldText &
  Omit<ComponentPropsWithRef<'select'>, 'children'> & {
    name: string;
    /** First line, with an empty value: "all" in a filter, an invitation to choose in a form. */
    placeholder?: string;
    options: Iterable<readonly [value: string, label: string]>;
  };

/** A labelled list of choices. */
export function Select({
  label,
  hint,
  error,
  optional,
  placeholder,
  options,
  className = '',
  ...rest
}: SelectProps) {
  const id = rest.id ?? rest.name;
  return (
    <Field id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="relative">
        <select
          {...describedBy(id, { hint, error })}
          className={`${controlClasses(Boolean(error))} cursor-pointer appearance-none pr-10 ${className}`}
          {...rest}
          id={id}
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {Array.from(options, ([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-link">
          <Icon icon={faChevronDown} className="h-3" />
        </span>
      </div>
    </Field>
  );
}
