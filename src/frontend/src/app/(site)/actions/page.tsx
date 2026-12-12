import type { Metadata } from 'next';
import { PageHero } from '@/components/site/PageHero';
import { ActionCards } from '@/components/site/summaries';
import { readPublic } from '@/lib/public-api';
import { publicMetadata } from '@/lib/seo';
import type { ActionSummary, PublicList } from '@/lib/public-types';

const LEAD = 'Ce que nous organisons tout au long de l’année, avec les familles et les établissements.';

export const metadata: Metadata = publicMetadata({ title: 'Nos actions', description: LEAD, path: '/actions' });

export default async function ActionsPage() {
  const { items, files } = await readPublic<PublicList<ActionSummary>>('/api/public/actions');
  return (
    <>
      <PageHero title="Nos actions" trail={[]} lead={LEAD} />
      <div className="mx-auto w-full max-w-page px-gutter py-12">
        <ActionCards items={items} files={files} eagerFirst />
      </div>
    </>
  );
}
