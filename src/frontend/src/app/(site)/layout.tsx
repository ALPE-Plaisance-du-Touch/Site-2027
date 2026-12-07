import type { ReactNode } from 'react';
import { Main } from '@/components/Main';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <Main>{children}</Main>;
}
