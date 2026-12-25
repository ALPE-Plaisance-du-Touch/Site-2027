import { Callout } from '@/components/ui/Callout';
import { Button, buttonClasses } from '@/components/ui/Button';
import type { ContactMessage } from '@/lib/api-types';
import { formatMoment } from '@/lib/dates';
import { CONTACT_TOPICS, labelOf } from '@/lib/labels';
import { handleMessage } from './actions';

interface MessageDetailProps {
  message: ContactMessage;
  /** The filters of the list it was opened from; null on a page of its own. */
  list: string | null;
  /** h2 beside the list, h1 on a page of its own. */
  headingLevel: 1 | 2;
}

const TERM = 'text-sm font-bold text-strong';
const DEFINITION = 'm-0 mb-3 wrap-anywhere';

/** A message, what became of it, and what remains to do. */
export function MessageDetail({ message, list, headingLevel }: MessageDetailProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const { name, email, subject, topic, mailedTo, handledAt, handledBy } = message;
  const reply = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Votre message à l’ALPE\u00a0: ${subject}`)}`;

  return (
    <article
      aria-labelledby="message-title"
      className="flex flex-col gap-5 rounded-lg border border-line-subtle bg-card p-5 shadow-sm md:p-6"
    >
      <Heading id="message-title" className="font-heading text-xl leading-snug wrap-anywhere">
        Message de {name}
      </Heading>
      <dl className="m-0">
        <dt className={TERM}>Adresse e-mail</dt>
        <dd className={DEFINITION}>
          <a href={`mailto:${encodeURIComponent(email)}`}>{email}</a>
        </dd>
        <dt className={TERM}>Sujet</dt>
        <dd className={DEFINITION}>
          {subject}
          {topic === 'ACTION' || topic === 'SCHOOL' ? ` (${labelOf(CONTACT_TOPICS, topic).toLowerCase()})` : null}
        </dd>
        <dt className={TERM}>Reçu le</dt>
        <dd className={DEFINITION}>{formatMoment(message.receivedAt)}</dd>
      </dl>
      <div className="whitespace-pre-line wrap-anywhere">{message.message}</div>

      {mailedTo.length > 0 ? (
        <p className="m-0 text-sm text-muted wrap-anywhere">Envoyé par e-mail à&nbsp;: {mailedTo.join(', ')}</p>
      ) : (
        <Callout tone="warning" title="Personne n’a reçu ce message par e-mail">
          Aucune adresse ne pouvait le recevoir, ou l’envoi a échoué. Répondez depuis cette page.
        </Callout>
      )}

      {handledAt ? (
        <p className="m-0 font-bold">
          Traité le {formatMoment(handledAt)} par {handledBy?.name ?? 'un compte supprimé'}.
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <a href={reply} className={buttonClasses({ variant: 'outline', size: 'lg' })}>
            Répondre par e-mail
          </a>
          <form action={handleMessage.bind(null, message.id, list)}>
            <Button type="submit" size="lg">
              Marquer comme traité
            </Button>
          </form>
        </div>
      )}
    </article>
  );
}
