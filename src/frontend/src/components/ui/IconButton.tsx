import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';
import type { ComponentPropsWithRef } from 'react';
import { Icon } from './Icon';

type IconButtonProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label'> & {
  icon: IconDefinition;
  /** Read out instead of the icon: name the row too, such as « Monter Trésorerie, Maxime ». */
  label: string;
};

/** A round button with an icon alone, 44 px wide so that a finger reaches it. */
export function IconButton({
  icon,
  label,
  type = 'button',
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex h-control-lg w-control-lg shrink-0 cursor-pointer items-center justify-center rounded-circle border-2 border-primary text-link transition hover:bg-brand-soft active:scale-98 active:bg-brand-soft-active ${className}`}
      {...rest}
    >
      <Icon icon={icon} className="h-4" />
    </button>
  );
}
