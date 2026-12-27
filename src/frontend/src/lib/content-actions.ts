import 'server-only';
import { redirect } from 'next/navigation';
import { contentRefusal, filesOf, readBody, type ContentFormState } from './content-form';
import { parisInstant } from './dates';
import { callAsAccount } from './session';

/**
 * The steps every content screen takes, from its Server Actions: pages and actions now, news and
 * events next. `screen` is the address of the list, `api` the one of the resource.
 */

interface SaveRequest<Field extends string> {
  values: ContentFormState<Field>['values'];
  /** Already found wrong by the screen, before asking the API. */
  errors: ContentFormState<Field>['errors'];
  /** What the API receives, besides the content. */
  fields: Record<string, unknown>;
  form: FormData;
  method: 'POST' | 'PATCH';
  api: `/api/${string}`;
  /** Where to go once saved by hand, from the identifier of the content. */
  then: (id: string) => string;
}

export async function saveContent<Field extends string>(
  request: SaveRequest<Field>,
): Promise<ContentFormState<Field>> {
  const { values, form } = request;
  const autosave = form.get('autosave') === '1';
  const body = readBody(form);
  const errors = { ...request.errors, ...(body.error && { body: body.error }) };
  if (Object.keys(errors).length > 0) return { values, errors, autosave };

  const result = await callAsAccount<{ id: string }>(request.api, {
    method: request.method,
    body: { ...request.fields, ...(body.body !== undefined && { body: body.body }) },
    refreshPublic: !autosave,
  });
  if (result.ok) {
    if (autosave) return { values, errors: {}, autosave, savedAt: new Date().toISOString() };
    redirect(request.then(result.data.id));
  }
  const [field, message] = contentRefusal(result.error, result.message) ?? [
    'form',
    'Le site n’a pas accepté ces valeurs. Vérifiez chaque champ.',
  ];
  return { values, errors: { [field]: message } as ContentFormState<Field>['errors'], autosave };
}

/** Where the address lists the files that kept a content from being published, by refusal. */
const UNDESCRIBED = new Map([
  ['missing_alt_text', 'fichiers'],
  ['missing_transcript', 'enregistrements'],
]);

/** Publishes now, or at the date typed in Paris. Refusals come back in the address. */
export async function publishContent(screen: string, api: string, id: string, form: FormData) {
  const record = `${screen}/${encodeURIComponent(id)}`;
  const typed = String(form.get('publishedAt') ?? '').trim();
  const publishedAt = typed ? parisInstant(typed) : null;
  if (typed && !publishedAt) redirect(`${record}?erreur=invalid_date`);

  const result = await callAsAccount(`/api/${api}/${encodeURIComponent(id)}/publish`, {
    method: 'POST',
    body: publishedAt ? { publishedAt } : {},
  });
  if (result.ok) redirect(`${record}?fait=publie`);
  const list = UNDESCRIBED.get(result.error);
  const files = list ? `&${list}=${filesOf(result.message).join(',')}` : '';
  redirect(`${record}?erreur=${result.error}${files}`);
}

export async function unpublishContent(screen: string, api: string, id: string) {
  const record = `${screen}/${encodeURIComponent(id)}`;
  const result = await callAsAccount(`/api/${api}/${encodeURIComponent(id)}/unpublish`, { method: 'POST' });
  redirect(`${record}?${result.ok ? 'fait=depublie' : `erreur=${result.error}`}`);
}

/** Up or down by one place among its sisters, back to the list. */
export async function moveContent(screen: string, api: string, id: string, direction: 'up' | 'down') {
  const result = await callAsAccount(`/api/${api}/${encodeURIComponent(id)}/move`, {
    method: 'POST',
    body: { direction },
  });
  redirect(`${screen}?${result.ok ? 'fait=ordre-enregistre' : `erreur=${result.error}`}`);
}

export async function deleteContent(screen: string, api: string, id: string) {
  const result = await callAsAccount(`/api/${api}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (result.ok) redirect(`${screen}?fait=contenu-supprime`);
  redirect(`${screen}/${encodeURIComponent(id)}?erreur=${result.error}`);
}

/** A text field: trimmed, cut to what the API accepts, with its error. */
export function checkText(
  value: string,
  { maxLength, required, label }: { maxLength: number; required?: boolean; label: string },
): string | undefined {
  if (required && !value) return `Saisissez ${label}.`;
  if (value.length > maxLength) return `${maxLength} caractères au plus.`;
  return undefined;
}
