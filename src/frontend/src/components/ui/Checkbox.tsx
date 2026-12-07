import type { ComponentPropsWithRef } from 'react';
import { FieldHint } from './Field';

type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  label: string;
  hint?: string;
  id: string;
};

/** The browser's own checkbox, in our colour: it keeps every behaviour people rely on. */
export function Checkbox({ label, hint, ...rest }: CheckboxProps) {
  return (
    <div className="flex items-start gap-3">
      <input
        type="checkbox"
        aria-describedby={hint ? `${rest.id}-hint` : undefined}
        className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-primary"
        {...rest}
      />
      <div>
        <label htmlFor={rest.id} className="cursor-pointer font-semibold text-strong">
          {label}
        </label>
        {hint ? <FieldHint id={rest.id}>{hint}</FieldHint> : null}
      </div>
    </div>
  );
}
