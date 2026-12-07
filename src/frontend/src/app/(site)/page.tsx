import type { Metadata } from 'next';
import Image from 'next/image';
import logo from '@/assets/logo-alpe.png';

const LOGO_WIDTH = 280;

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-narrow flex-col items-start gap-6 px-gutter py-20">
      <Image
        src={logo}
        alt="ALPE — Association Locale de Parents d'Élèves, Plaisance du Touch"
        width={LOGO_WIDTH}
        preload
        fetchPriority="high"
      />
      <h1>
        Le bien-être de l&apos;élève, <span className="text-accent">depuis 1987</span>
      </h1>
      <p className="text-lg leading-normal">
        Le nouveau site de l&apos;association est en cours de construction.
      </p>
    </div>
  );
}
