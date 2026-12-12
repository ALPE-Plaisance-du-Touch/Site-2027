const TONES = {
  primary: { value: 'text-primary', label: 'text-strong', subLabel: 'text-muted' },
  secondary: { value: 'text-secondary', label: 'text-strong', subLabel: 'text-muted' },
  inverse: { value: 'text-on-brand', label: 'text-on-brand', subLabel: 'text-on-brand' },
} as const;

interface StatTileProps {
  value: string;
  label: string;
  subLabel?: string | null;
  tone?: keyof typeof TONES;
}

/** A key figure, the proof of the association's scale. Read as one sentence: value, then label. */
export function StatTile({ value, label, subLabel, tone = 'primary' }: StatTileProps) {
  const colours = TONES[tone];
  return (
    <div className="flex flex-col gap-1">
      <span className={`font-display text-4xl leading-tight font-extrabold wrap-anywhere ${colours.value}`}>{value}</span>
      <span className={`font-heading text-sm font-bold ${colours.label}`}>{label}</span>
      {subLabel ? <span className={`text-xs ${colours.subLabel}`}>{subLabel}</span> : null}
    </div>
  );
}
