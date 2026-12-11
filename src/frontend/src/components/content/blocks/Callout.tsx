import {
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

const TONES = {
  info: { icon: faCircleInfo, background: 'bg-info-soft', text: 'text-info' },
  success: { icon: faCircleCheck, background: 'bg-success-soft', text: 'text-success' },
  warning: { icon: faTriangleExclamation, background: 'bg-warning-soft', text: 'text-warning' },
  danger: { icon: faCircleExclamation, background: 'bg-danger-soft', text: 'text-danger' },
} as const;

export type CalloutTone = keyof typeof TONES;

/** A block set apart from the text: the colour helps, the title and the words carry the meaning. */
export function CalloutBlock({
  tone,
  title,
  children,
}: {
  tone: CalloutTone;
  title: string | null;
  children: ReactNode;
}) {
  const { icon, background, text } = TONES[tone] ?? TONES.info;
  return (
    <div className={`my-6 flex gap-4 rounded-lg p-5 ${background}`}>
      <Icon icon={icon} className={`mt-1 h-4 ${text}`} />
      <div className="flex min-w-0 flex-col gap-1 [&>*:last-child]:mb-0">
        {title ? <p className={`m-0 font-heading font-bold ${text}`}>{title}</p> : null}
        {children}
      </div>
    </div>
  );
}
