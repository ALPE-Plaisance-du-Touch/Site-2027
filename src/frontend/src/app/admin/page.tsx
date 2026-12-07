import Link from 'next/link';
import { PageHeader } from '@/components/admin/PageHeader';
import { screensFor } from '@/components/admin/screens';
import { hasRole, requireRole } from '@/lib/session';

export default async function AdminHomePage() {
  const account = await requireRole('EDITOR');
  const screens = screensFor((role) => hasRole(account, role)).flatMap((group) => group.screens);

  return (
    <>
      <PageHeader title={`Bonjour ${account.name}`} />
      {screens.length > 0 ? (
        <ul className="m-0 grid list-none gap-4 p-0 lg:grid-cols-3">
          {screens.map(({ href, label, description }) => (
            <li
              key={href}
              className="flex flex-col gap-2 rounded-lg border border-line-subtle bg-card p-6 shadow-sm"
            >
              <h2 className="text-xl">
                <Link href={href}>{label}</Link>
              </h2>
              <p className="m-0">{description}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-md">
          Aucun écran n’est encore disponible pour votre rôle : la gestion du contenu arrivera ici.
        </p>
      )}
    </>
  );
}
