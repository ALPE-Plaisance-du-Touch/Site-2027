/**
 * What the forms of pages, actions, news and events share: their content, sent as the editor's
 * JSON or as Markdown, their image fields, and the refusals of the API, said in French.
 */

export interface ContentFormState<Field extends string> {
  values: Record<Field, string> & { bodyMarkdown: string };
  errors: Partial<Record<Field | 'body' | 'form', string>>;
  /** Set on what an autosave answers, whether it went through or not. */
  autosave?: boolean;
  /** When an autosave went through. */
  savedAt?: string;
}

export type BodyRead = { body?: object | string; error?: string };

/** The content as the form sends it, or nothing when it is to stay as stored. */
export function readBody(form: FormData): BodyRead {
  const json = String(form.get('bodyJson') ?? '');
  if (json) {
    try {
      return { body: JSON.parse(json) as object };
    } catch {
      return { error: 'Le contenu n’a pas pu être lu. Rechargez la page et recommencez.' };
    }
  }
  const markdown = String(form.get('bodyMarkdown') ?? '');
  if (markdown.trim()) return { body: markdown };
  // Markdown could not hold the stored content: an empty field keeps it.
  if (form.get('bodyKept')) return {};
  return { body: '' };
}

/** The identifiers at the end of a refusal for a missing alt text or transcript, as the API lists them. */
export function filesOf(message: string): string[] {
  const list = message.slice(message.lastIndexOf(':') + 1);
  return list
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id));
}

/** A refusal of the API about a content, as [field, French message]. */
export function contentRefusal(error: string, message: string): [string, string] | null {
  switch (error) {
    case 'slug_taken':
      return ['slug', 'Un autre contenu utilise déjà cette adresse. Choisissez-en une autre.'];
    case 'invalid_parent':
      return ['parentId', 'Cette page parente n’existe plus, ou c’est la page elle-même ou l’une de ses sous-pages.'];
    case 'invalid_dates':
      // The event form gives its dates as a day and a time.
      return message.startsWith('endsAt')
        ? ['endDate', 'La fin vient après le début.']
        : ['startDate', 'Ce début n’est pas valide\u00a0: un jour, et une heure sauf pour une journée entière.'];
    case 'invalid_link': {
      // « actionIds: unknown action », « placeId: unknown place »…
      const field = message.split(':')[0] ?? 'form';
      return [field, 'Ce choix n’existe plus\u00a0: il a peut-être été supprimé entre-temps. Choisissez-en un autre.'];
    }
    case 'invalid_image': {
      const field = message.split(':')[0] ?? 'form';
      return [field, 'Ce fichier n’est plus une image de la médiathèque. Choisissez-en une autre.'];
    }
    case 'missing_alt_text':
      return [
        'form',
        `Ce contenu est publié\u00a0: il ne peut pas montrer une image sans texte alternatif (${filesOf(message).join(', ')}). Écrivez-le dans la médiathèque, ou marquez l’image décorative.`,
      ];
    case 'missing_transcript':
      return [
        'form',
        `Ce contenu est publié\u00a0: il ne peut pas proposer un enregistrement sonore sans transcription (${filesOf(message).join(', ')}). Écrivez-la dans la médiathèque.`,
      ];
    case 'invalid_content':
      if (message.includes('.href')) {
        return [
          'body',
          'Une adresse de lien ou de bouton n’est pas acceptée\u00a0: utilisez https://, mailto: ou une page du site qui commence par /.',
        ];
      }
      if (/media library|this file is an? /.test(message)) {
        return ['body', 'Un fichier du contenu n’est plus dans la médiathèque, ou n’est pas du bon type.'];
      }
      return ['body', 'Le contenu contient un élément que le site n’accepte pas. Vérifiez les derniers blocs ajoutés.'];
    default:
      return null;
  }
}
