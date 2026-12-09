const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

// Whole euros, then up to two decimals after a comma or a point. The euro sign may follow.
const TYPED_AMOUNT = /^(\d{1,7})(?:[.,](\d{1,2}))?\s*€?$/;

/** « 10,50 € ». */
export function formatEuros(cents: number): string {
  return EUROS.format(cents / 100);
}

/** As a person types it back in a field: « 10,50 », or « 10 » for a round amount. */
export function eurosForField(cents: number | null): string {
  if (cents === null) return '';
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');
}

/** Cents from « 10,50 », « 10.5 » or « 10 € »; null when it is not an amount. */
export function parseEuros(typed: string): number | null {
  const match = TYPED_AMOUNT.exec(typed.replace(/\s/g, ''));
  if (!match) return null;
  const [, euros = '0', decimals = ''] = match;
  return Number(euros) * 100 + Number(decimals.padEnd(2, '0'));
}
