export type Outcome = 'read' | 'created' | 'updated' | 'skipped' | 'refused';

const OUTCOMES: readonly Outcome[] = ['read', 'created', 'updated', 'skipped', 'refused'];

const EMAIL = /[^\s@]+@[^\s@]+/;
// French numbers, written with or without separators, and international ones.
const PHONE = /(?:\+|00)\d[\d\s.-]{7,}\d|(?<!\d)0[1-9](?:[\s.-]?\d{2}){4}(?!\d)/;

// The site's identifiers: some hold a run of digits that reads like a phone number.
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export class UnsafeReportError extends Error {
  override name = 'UnsafeReportError';
}

/**
 * Refuses a value that looks like an address or a phone number. Source identifiers, slugs and
 * error codes are all a report may hold; anything else is a bug of the script that passed it,
 * and is never printed, even in the error.
 */
export function safe(value: string | number): string {
  const text = String(value);
  if (UUID.test(text)) return text;
  if (EMAIL.test(text) || PHONE.test(text)) {
    throw new UnsafeReportError('a report value looks like an e-mail address or a phone number');
  }
  return text;
}

interface Listed {
  sourceId: string;
  reason: string;
}

/** What a run did, per kind of record: counts, and the source ids of what needs a person. */
export class Report {
  readonly #counts = new Map<string, Record<Outcome, number>>();
  readonly #listed = new Map<string, Listed[]>();
  readonly #left = new Map<string, Map<string, number>>();

  count(kind: string, outcome: Outcome, by = 1): void {
    const counts = this.#countsOf(safe(kind));
    counts[outcome] += by;
  }

  /** A row the site refused, with the code of its answer; the run goes on. */
  refused(kind: string, sourceId: string | number, code: string): void {
    this.list(kind, sourceId, code);
    this.count(kind, 'refused');
  }

  /** A row read and left out by a rule: counted by reason, too many to be listed. */
  leave(kind: string, reason: string): void {
    const reasons = this.#left.get(safe(kind)) ?? new Map<string, number>();
    reasons.set(safe(reason), (reasons.get(reason) ?? 0) + 1);
    this.#left.set(kind, reasons);
    this.count(kind, 'read');
  }

  leftOut(kind: string): Readonly<Record<string, number>> {
    return Object.fromEntries(this.#left.get(kind) ?? []);
  }

  /** A row written, or left out, that an editor should look at. */
  list(kind: string, sourceId: string | number, reason: string): void {
    // Checked before anything is kept, so that a refused value leaves no trace.
    const entry = { sourceId: safe(sourceId), reason: safe(reason) };
    const entries = this.#listed.get(safe(kind)) ?? [];
    entries.push(entry);
    this.#listed.set(kind, entries);
  }

  /** Counts per kind, in the order of `OUTCOMES`. */
  counts(kind: string): Readonly<Record<Outcome, number>> {
    return { ...this.#countsOf(kind) };
  }

  listed(kind: string): readonly Listed[] {
    return this.#listed.get(kind) ?? [];
  }

  render(): string {
    const kinds = [...new Set([...this.#counts.keys(), ...this.#listed.keys()])];
    const lines: string[] = [];
    for (const kind of kinds) {
      const counts = this.#countsOf(kind);
      lines.push(`${kind}: ${OUTCOMES.map((outcome) => `${outcome} ${counts[outcome]}`).join(', ')}`);
      for (const [reason, times] of this.#left.get(kind) ?? []) lines.push(`  ${times} left out: ${reason}`);
      for (const { sourceId, reason } of this.listed(kind)) lines.push(`  ${sourceId}: ${reason}`);
    }
    return lines.join('\n');
  }

  #countsOf(kind: string): Record<Outcome, number> {
    let counts = this.#counts.get(kind);
    if (!counts) {
      counts = { read: 0, created: 0, updated: 0, skipped: 0, refused: 0 };
      this.#counts.set(kind, counts);
    }
    return counts;
  }
}
