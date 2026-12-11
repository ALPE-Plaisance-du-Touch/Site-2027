import { Checkbox } from '@/components/ui/Checkbox';

interface CheckboxGroupProps {
  legend: string;
  hint?: string;
  name: string;
  options: [value: string, label: string][];
  /** The values checked. */
  checked: string[];
  /** The form the boxes belong to, when they sit outside it. */
  form?: string;
  error?: string;
}

/** Several choices among a short list, sent as one value per box checked. */
export function CheckboxGroup({ legend, hint, name, options, checked, form, error }: CheckboxGroupProps) {
  const hintId = `${name}-hint`;
  const errorId = `${name}-error`;
  return (
    <fieldset
      aria-describedby={[error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined}
      className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"
    >
      <legend className="mb-2 p-0 text-sm font-bold text-strong">
        {legend} <span className="font-regular text-muted">(facultatif)</span>
      </legend>
      {hint ? (
        <p id={hintId} className="m-0 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {options.map(([value, label]) => (
        <Checkbox
          key={value}
          id={`${name}-${value}`}
          name={name}
          value={value}
          form={form}
          label={label}
          defaultChecked={checked.includes(value)}
        />
      ))}
      {error ? (
        <p id={errorId} className="m-0 text-sm font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
