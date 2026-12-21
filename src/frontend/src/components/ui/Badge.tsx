import type { ReactNode } from 'react';

const TONES = {
  neutral: 'bg-neutral-soft text-body',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
} as const;

export type BadgeTone = keyof typeof TONES;

/** A state, always written out: the colour only helps to scan a list. */
export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-block rounded-pill px-3 py-1 text-2xs leading-normal font-bold tracking-wide wrap-break-word uppercase max-w-full ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
