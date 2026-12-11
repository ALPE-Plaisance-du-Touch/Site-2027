export type SearchParams = Record<string, string | string[] | undefined>;

/** A parameter of the address as plain text; empty when absent. */
export function textParam(params: SearchParams, name: string): string {
  return ([params[name]].flat()[0] ?? '').trim();
}

/** A parameter limited to known values; empty otherwise, as if the filter were not set. */
export function choiceParam(
  params: SearchParams,
  name: string,
  choices: Map<string, string>,
): string {
  const value = textParam(params, name);
  return choices.has(value) ? value : '';
}

export function pageParam(params: SearchParams): number {
  const page = Number(textParam(params, 'page'));
  return Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1;
}

/** An address with its parameters, without the empty ones. */
export function withQuery<Path extends string>(
  path: Path,
  params: Record<string, string | number | null>,
): Path | `${Path}?${string}` {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== '' && value !== null) query.set(name, String(value));
  }
  return query.size > 0 ? `${path}?${query}` : path;
}

/** Identifiers given in the address as a list, such as the files a refused publication named. */
export function idsParam(params: SearchParams, name: string): string[] {
  return textParam(params, name)
    .split(',')
    .filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id));
}
