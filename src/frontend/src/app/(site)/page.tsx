import type { Metadata } from 'next';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-narrow flex-col items-start gap-6 px-gutter py-20">
      <h1>
        Le bien-être de l&apos;élève, <span className="text-accent">depuis 1987</span>
      </h1>
      <p className="text-lg leading-normal">
        Le nouveau site de l&apos;association est en cours de construction.
      </p>
    </div>
  );
}
