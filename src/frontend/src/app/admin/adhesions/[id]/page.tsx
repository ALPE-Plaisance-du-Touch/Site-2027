import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Callout } from '@/components/ui/Callout';
import { formatDay, formatMoment } from '@/lib/dates';
import { MEMBERSHIP_ORIGINS, MEMBERSHIP_STATUSES, PAYMENT_MEANS, labelOf } from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { markReceived, updateMembership } from '../actions';
import { MembershipForm } from '../MembershipForm';
import { PATH, STATUS_TONES, isToReceive, readMembership, recordOf } from '../read';

type Props = PageProps<'/admin/adhesions/[id]'>;

const yearOf = (firstYear: number) => `${firstYear}-${firstYear + 1}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const membership = await readMembership((await params).id);
  return { title: `Adhésion ${yearOf(membership.firstYear)} de la famille ${membership.family.name}` };
}

export default async function MembershipPage({ params }: Props) {
  const membership = await readMembership((await params).id);
  const { id, family, firstYear, status, paymentMeans, paymentReceivedAt, paymentReceivedBy } = membership;
  const rows: [string, string][] = [
    ['Date d’adhésion', formatDay(membership.joinedAt)],
    ['Cotisation', formatEuros(membership.feeCents)],
    ['Don', membership.donationCents > 0 ? formatEuros(membership.donationCents) : 'Aucun'],
    ['Tarif', membership.rate ?? 'Non précisé'],
    ['Mode de règlement', labelOf(PAYMENT_MEANS, paymentMeans)],
    [
      'Règlement',
      paymentMeans === 'CARD'
        ? 'Payé en ligne'
        : paymentReceivedAt
          ? `Reçu le ${formatDay(paymentReceivedAt)}${paymentReceivedBy ? `, marqué par ${paymentReceivedBy.name}` : ''}`
          : 'Pas encore reçu',
    ],
    ['Adresse e-mail du payeur', membership.payerEmail ?? 'Non connue'],
    ['Origine', labelOf(MEMBERSHIP_ORIGINS, membership.origin)],
    ...(membership.helloAssoRef ? [['Référence HelloAsso', membership.helloAssoRef] as [string, string]] : []),
    ['Enregistrée le', formatMoment(membership.createdAt)],
  ];

  return (
    <>
      <PageHeader
        title={`Adhésion ${yearOf(firstYear)}`}
        back={{ href: `${PATH}?annee=${firstYear}`, label: `Adhésions ${yearOf(firstYear)}` }}
        summary={`Famille ${family.name}.`}
      />

      {membership.isDouble ? (
        <Callout tone="danger" title="Double adhésion">
          Cette famille a une autre adhésion pour {yearOf(firstYear)}. Remboursez ou annulez celle qui est en trop.{' '}
          <Link href={`/admin/familles/${encodeURIComponent(family.id)}`} className="underline">
            Voir les adhésions de la famille
          </Link>
        </Callout>
      ) : null}

      <PanelColumns
        aside={
          <>
            {isToReceive(membership) ? (
              <Panel title="Règlement à recevoir">
                <p className="m-0">
                  Quand le {paymentMeans === 'CHEQUE' ? 'chèque' : 'règlement en espèces'} est entre vos mains, marquez-le comme
                  reçu&nbsp;: l’adhésion devient validée, et le journal garde qui l’a fait.
                </p>
                <form action={markReceived.bind(null, id, recordOf(id))}>
                  <Button type="submit" size="lg">
                    Marquer le règlement reçu
                  </Button>
                </form>
              </Panel>
            ) : null}

            <Panel title="Statut et commentaire">
              <MembershipForm
                key={`${status}\u0000${membership.comment ?? ''}`}
                action={updateMembership.bind(null, id)}
                initial={{ status, comment: membership.comment ?? '' }}
              />
            </Panel>
          </>
        }
      >
        <Panel title="Détail">
          <p className="m-0">
            <Badge tone={STATUS_TONES[status]}>{labelOf(MEMBERSHIP_STATUSES, status)}</Badge>
          </p>
          <dl className="m-0 grid gap-3 @fields-2:grid-cols-2">
            {rows.map(([term, value]) => (
              <div key={term} className="flex flex-col">
                <dt className="font-bold text-strong">{term}</dt>
                <dd className="m-0 wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          <Link href={`/admin/familles/${encodeURIComponent(family.id)}`} className="self-start py-2 font-bold">
            Fiche de la famille {family.name}&nbsp;→
          </Link>
        </Panel>
      </PanelColumns>
    </>
  );
}
