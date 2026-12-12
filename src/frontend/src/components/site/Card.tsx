import type { ReactNode } from 'react';

const ACCENTS = {
  primary: 'border-t-4 border-t-primary',
  secondary: 'border-t-4 border-t-secondary',
} as const;

interface CardProps {
  /** A highlight: a 4 px line on top, never a coloured side. */
  accent?: keyof typeof ACCENTS;
  /** Rises a little under the pointer, for a card that leads somewhere. */
  interactive?: boolean;
  as?: 'div' | 'article' | 'li' | 'section';
  className?: string;
  children: ReactNode;
}

export function cardClasses({ accent, interactive = false }: Pick<CardProps, 'accent' | 'interactive'> = {}) {
  return [
    'rounded-lg border border-line-subtle bg-card shadow-sm',
    accent ? ACCENTS[accent] : '',
    interactive ? 'transition motion-safe:hover:-translate-y-lift hover:shadow-lg' : '',
  ].join(' ');
}

/** White, rounded, softly shadowed: the frame of every block of the site. */
export function Card({ accent, interactive, as: Element = 'div', className = 'p-6', children }: CardProps) {
  return <Element className={`${cardClasses({ accent, interactive })} ${className}`}>{children}</Element>;
}
