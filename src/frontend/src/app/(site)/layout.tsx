import type { ReactNode } from 'react';
import { Audience } from '@/components/site/Audience';
import { SiteChrome } from '@/components/site/SiteChrome';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteChrome>{children}</SiteChrome>
      {/* Public pages only: the administration is never measured. */}
      <Audience />
    </>
  );
}
