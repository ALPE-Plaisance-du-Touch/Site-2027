import {
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

const TONES = {
  info: { icon: faCircleInfo, background: 'bg-info-soft', text: 'text-info' },
  success: { icon: faCircleCheck, background: 'bg-success-soft', text: 'text-success' },
  warning: { icon: faTriangleExclamation, background: 'bg-warning-soft', text: 'text-warning' },
  danger: { icon: faCircleExclamation, background: 'bg-danger-soft', text: 'text-danger' },
} as const;

interface CalloutProps {
  tone?: keyof typeof TONES;
  /** Says what happened: colour and icon alone carry no meaning. */
  title: string;
  children?: ReactNode;
}

export function Callout({ tone = 'info', title, children }: CalloutProps) {
  const { icon, background, text } = TONES[tone];
  return (
    <div className={`flex gap-4 rounded-lg p-5 ${background}`}>
      <Icon icon={icon} className={`mt-1 h-4 ${text}`} />
      <div className="flex flex-col gap-1">
        <strong className={`font-heading leading-normal ${text}`}>{title}</strong>
        {children ? <div className="text-sm leading-normal">{children}</div> : null}
      </div>
    </div>
  );
}
