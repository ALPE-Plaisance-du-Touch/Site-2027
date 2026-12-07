import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, buttonClasses } from '@/components/ui/Button';
import { PageHeader } from './PageHeader';
import { Panel } from './Panel';

interface ConfirmStepProps {
  title: string;
  /** What will happen, and whether it can be undone. */
  children: ReactNode;
  action: () => Promise<void>;
  actionLabel: string;
  cancelHref: string;
}

/** The step before a sensitive action. A page of its own: it works without JavaScript. */
export function ConfirmStep(props: ConfirmStepProps) {
  return (
    <>
      <PageHeader title={props.title} />
      <Panel>
        {props.children}
        <form action={props.action} className="flex flex-wrap gap-3">
          <Button type="submit" variant="secondary" size="lg">
            {props.actionLabel}
          </Button>
          <Link
            href={props.cancelHref}
            className={buttonClasses({ variant: 'outline', size: 'lg' })}
          >
            Annuler
          </Link>
        </form>
      </Panel>
    </>
  );
}
