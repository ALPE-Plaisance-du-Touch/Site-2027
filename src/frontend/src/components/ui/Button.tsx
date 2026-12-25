import type { ComponentPropsWithRef } from 'react';

const VARIANTS = {
  primary:
    'border-transparent bg-primary text-on-brand shadow-sm hover:bg-primary-hover active:bg-primary-active',
  secondary:
    'border-transparent bg-secondary text-on-brand shadow-sm hover:bg-secondary-hover active:bg-secondary-active',
  outline: 'border-primary text-link hover:bg-brand-soft active:bg-brand-soft-active',
  ghost: 'border-transparent text-link hover:bg-brand-soft active:bg-brand-soft-active',
} as const;

// Only `lg` reaches the 44 px a main action needs.
const SIZES = {
  sm: 'min-h-control-sm text-xs',
  md: 'min-h-control-md text-sm',
  lg: 'min-h-control-lg text-base',
} as const;

const PADDINGS = { sm: 'px-4', md: 'px-6', lg: 'px-8' } as const;

interface ButtonStyle {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  fullWidth?: boolean;
}

/** Look of a button, for the links that need it. */
export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
}: ButtonStyle = {}): string {
  return [
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-pill border-2 py-1 text-center font-body leading-snug font-bold',
    'transition active:scale-98 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none',
    VARIANTS[variant],
    SIZES[size],
    // Its width comes from its container: narrow sides keep a label on one line in a narrow card.
    fullWidth ? 'w-full px-4' : PADDINGS[size],
  ].join(' ');
}

export function Button({
  variant,
  size,
  fullWidth,
  type = 'button',
  className = '',
  ...rest
}: ButtonStyle & ComponentPropsWithRef<'button'>) {
  return (
    <button
      type={type}
      className={`${buttonClasses({ variant, size, fullWidth })} ${className}`}
      {...rest}
    />
  );
}
