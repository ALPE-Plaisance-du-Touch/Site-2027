import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/admin/PageHeader';
import { screensFor } from '@/components/admin/screens';
import { requireAccount } from '@/lib/session';

export default async function AdminHomePage() {
  const account = await requireAccount();
  const screens = screensFor(account).flatMap((group) => group.screens);
  if (screens.length === 0) redirect('/admin/acces-refuse');

  return (
    <>
      <PageHeader title={`Bonjour ${account.name}`} />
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
    </>
  );
}
