import type { Metadata } from 'next';
import { PageHeader } from '@/components/admin/PageHeader';
import { Panel } from '@/components/admin/Panel';
import type { SiteSettings } from '@/lib/api-types';
import { readAsAccount, requireRole } from '@/lib/session';
import { SettingsForm } from './SettingsForm';
import { updateSettings } from './actions';
import { formValuesOf } from './fields';

export const metadata: Metadata = { title: 'Réglages' };

export default async function SettingsPage() {
  await requireRole('ADMIN');
  const settings = await readAsAccount<SiteSettings>('/api/settings');
  const values = formValuesOf(settings);

  return (
    <>
      <PageHeader
        title="Réglages"
        summary="Ce que tout le site utilise&nbsp;: où vont les messages, les chiffres de l’accueil, les réseaux sociaux."
      />
      <Panel>
        <SettingsForm
          // A new form after each change, so that it starts from what is stored.
          key={Object.values(values).join('\u0000')}
          action={updateSettings}
          initial={values}
        />
      </Panel>
    </>
  );
}
