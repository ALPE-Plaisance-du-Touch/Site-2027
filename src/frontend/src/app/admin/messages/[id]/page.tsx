import type { Metadata } from 'next';
import Link from 'next/link';
import { MessageDetail } from '../MessageDetail';
import { PATH, readMessage } from '../read';

type Props = PageProps<'/admin/messages/[id]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Message de ${(await readMessage((await params).id)).name}` };
}

/** A message on a page of its own: where a phone opens it. */
export default async function MessagePage({ params }: Props) {
  const message = await readMessage((await params).id);
  return (
    <>
      <Link href={PATH} className="self-start py-2 font-bold">
        ← Messages de contact
      </Link>
      <div className="max-w-narrow">
        <MessageDetail message={message} list={null} headingLevel={1} />
      </div>
    </>
  );
}
