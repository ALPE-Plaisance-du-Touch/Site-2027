import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatMoment } from '@/lib/dates';
import { NOTIFICATION_RESULTS, NOTIFICATION_TYPES, labelOf } from '@/lib/labels';
import { replayNotification } from '../actions';
import { PATH, RESULT_TONES, readNotification } from '../read';

type Props = PageProps<'/admin/helloasso/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const notification = await readNotification((await params).id);
  return { title: `Notification HelloAsso du ${formatMoment(notification.receivedAt)}` };
}

export default async function NotificationPage({ params }: Props) {
  const notification = await readNotification((await params).id);
  const { id, result, message, memberships } = notification;

  return (
    <>
      <PageHeader
        title={`Notification HelloAsso\u00a0: ${notification.eventType ? labelOf(NOTIFICATION_TYPES, notification.eventType).toLowerCase() : 'type inconnu'}`}
        back={{ href: PATH, label: 'Notifications HelloAsso' }}
        summary={`Reçue le ${formatMoment(notification.receivedAt)}${
          notification.processedAt ? `, traitée le ${formatMoment(notification.processedAt)}` : ''
        }.`}
      />
      <PanelColumns
        aside={
          <>
            <Panel title="Contenu reçu">
              <p className="m-0">Tel que HelloAsso l’a envoyé. Il contient des données personnelles&nbsp;: ne le recopiez pas ailleurs.</p>
              <pre className="m-0 rounded-lg bg-page-muted p-4 text-sm whitespace-pre-wrap wrap-anywhere">
                {JSON.stringify(notification.body, null, 2)}
              </pre>
            </Panel>
          </>
        }
      >
        <Panel title="Résultat">
          <p className="m-0">
            <Badge tone={RESULT_TONES[result]}>{labelOf(NOTIFICATION_RESULTS, result)}</Badge>
          </p>
          {message ? <p className="m-0">{message}</p> : null}
          {memberships.length > 0 ? (
            <ul className="m-0 flex flex-col gap-1 pl-5">
              {memberships.map(({ id: membershipId, family }) => (
                <li key={membershipId}>
                  <Link href={`/admin/adhesions/${encodeURIComponent(membershipId)}`}>Adhésion de la famille {family.name}</Link>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="m-0">
            La rejouer refait le traitement&nbsp;: les familles, adhésions et statuts restent les mêmes si elle a déjà été traitée.
          </p>
          <form action={replayNotification.bind(null, id)}>
            <Button type="submit" variant={result === 'ERROR' ? 'primary' : 'outline'} size="lg">
              Rejouer la notification
            </Button>
          </form>
        </Panel>
      </PanelColumns>
    </>
  );
}
