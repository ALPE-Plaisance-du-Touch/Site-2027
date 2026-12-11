import type { Metadata } from 'next';
import Link from 'next/link';
import { MediaDetail } from '../MediaDetail';
import { PATH, readMedia } from '../read';

type Props = PageProps<'/admin/mediatheque/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await readMedia((await params).id)).fileName };
}

/** A file on a page of its own: where a phone opens it, and where a deletion refused leads. */
export default async function MediaPage({ params }: Props) {
  const media = await readMedia((await params).id);
  return (
    <>
      <Link href={PATH} className="self-start py-2 font-bold">
        ← Médiathèque
      </Link>
      <div className="max-w-narrow">
        <MediaDetail media={media} list={null} headingLevel={1} />
      </div>
    </>
  );
}
