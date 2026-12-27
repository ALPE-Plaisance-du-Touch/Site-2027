import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import { PanelColumns } from '@/components/admin/PanelColumns';
import { PhotoForm } from '@/components/admin/PhotoForm';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonClasses } from '@/components/ui/Button';
import { formatDay, formatMoment } from '@/lib/dates';
import { ACCOUNT_STATUSES, labelOf } from '@/lib/labels';
import type { AccountPhoto, Guardian, Page } from '@/lib/api-types';
import { withQuery } from '@/lib/query';
import { readAsAccount } from '@/lib/session';
import { AccountForm } from '../AccountForm';
import { enableAccount, linkAccount, removeAccountPhoto, saveAccountPhoto, updateAccount } from '../actions';
import { LinkForm } from './LinkForm';
import { readAccount } from './read-account';

type Props = PageProps<'/admin/comptes/[id]'>;

const SECONDARY_LINK = buttonClasses({ variant: 'outline', size: 'lg' });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readAccount((await params).id)).name };
}

export default async function AccountPage({ params }: Props) {
  const account = await readAccount((await params).id);
  const { id, name, email, role, status } = account;
  const path = `/admin/comptes/${encodeURIComponent(id)}`;
  const [people, { hasMandate, photo }] = await Promise.all([
    readAsAccount<Page<Guardian>>('/api/guardians?pageSize=100'),
    readAsAccount<AccountPhoto>(`/api/accounts/${encodeURIComponent(id)}/photo`),
  ]);

  return (
    <>
      <PageHeader
        title={name}
        back={{ href: '/admin/comptes', label: 'Comptes' }}
        summary={
          <>
            <Badge tone={status === 'active' ? 'success' : 'neutral'}>
              {labelOf(ACCOUNT_STATUSES, status)}
            </Badge>{' '}
            Créé le {formatDay(account.createdAt)}. Dernière connexion&nbsp;:{' '}
            {account.lastLoginAt ? formatMoment(account.lastLoginAt) : 'jamais'}.
          </>
        }
      />

      <PanelColumns
        aside={
          <>
            <Panel title="Photo">
              {hasMandate ? (
                <>
                  <p className="m-0">
                    La page «&nbsp;L’équipe&nbsp;» la montre avec l’accord d’affichage de la personne seulement. Elle peut aussi la changer
                    elle-même, dans «&nbsp;Mon compte&nbsp;».
                  </p>
                  <PhotoForm
                    key={photo?.id ?? ''}
                    name={name}
                    photo={photo}
                    save={saveAccountPhoto.bind(null, id)}
                    remove={removeAccountPhoto.bind(null, id)}
                  />
          </>
        ) : (
          <p className="m-0">
            La photo sert à la page «&nbsp;L’équipe&nbsp;». Liez ce compte à une personne qui a un mandat cette année pour en ajouter une.
          </p>
        )}
      </Panel>

      <Panel title="Historique et données personnelles">
        <p className="m-0">
          L’export contient tout ce que le site conserve sur cette personne. Il répond à une demande
          d’accès à ses données.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href={withQuery('/admin/journal', { auteur: id })} className={SECONDARY_LINK}>
            Voir ses actions
          </Link>
          <a
            href={`/api/accounts/${encodeURIComponent(id)}/export`}
            download={`donnees-personnelles-${id}.json`}
            className={SECONDARY_LINK}
          >
              Exporter ses données
            </a>
          </div>
        </Panel>

        <Panel title="Accès">
          {status === 'active' ? (
            <>
              <p className="m-0">
                Désactiver le compte empêche la personne de se connecter. Vous pourrez le réactiver.
              </p>
              <Link href={`${path}/desactiver`} className={`self-start ${SECONDARY_LINK}`}>
                Désactiver le compte
              </Link>
            </>
          ) : (
            <>
              <p className="m-0">
                Ce compte est désactivé&nbsp;: la personne ne peut plus se connecter. Vous pouvez le
                réactiver, ou le supprimer définitivement.
              </p>
              <div className="flex flex-wrap gap-3">
                <form action={enableAccount.bind(null, id)}>
                  <Button type="submit" variant="outline" size="lg">
                    Réactiver le compte
                  </Button>
                </form>
                <Link href={`${path}/supprimer`} className={SECONDARY_LINK}>
                  Supprimer le compte
                </Link>
              </div>
            </>
          )}
        </Panel>
            </>
          }
        >
        <Panel title="Identité et rôle">
          <AccountForm
            // A new form after each change, so that it starts from what is stored.
            key={[name, email, role].join()}
            action={updateAccount.bind(null, id)}
            initial={{ name, email, role }}
            submitLabel="Enregistrer"
          />
        </Panel>

        <Panel title="Personne de l’association">
          <LinkForm
            key={account.guardianId ?? ''}
            action={linkAccount.bind(null, id)}
            guardianId={account.guardianId ?? ''}
            people={people.items.map((person) => [
              person.id,
              `${person.lastName} ${person.firstName}`,
            ])}
          />
          {account.guardianId ? (
            <Link
              href={`/admin/mandats/personnes/${encodeURIComponent(account.guardianId)}`}
              className="self-start"
            >
              Voir la fiche et les mandats de cette personne
            </Link>
          ) : null}
        </Panel>
      </PanelColumns>
    </>
  );
}
