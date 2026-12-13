import type { MembershipStatus, PaymentMeans } from '../generated/prisma/client.js';
import { fold, low, norm, storedPhone } from '../management/normalize.js';

/**
 * What the site reads of a HelloAsso notification: the fields listed in
 * `docs/regles-metier-workflows.md`, workflow 1, and nothing else.
 */

/** The questions of the membership form, by their exact wording at HelloAsso. */
export const QUESTIONS = {
  phone: ['Numéro de téléphone (pour les groupes WhatsApp)', 'Numéro de téléphone'],
  occupation: ['Métier (pour le forum des métiers)'],
  paymentMeans: ['Mode de règlement'],
  firstName: ['Prénom du parent'],
  lastName: ['Nom du parent'],
  email: ['Email du parent'],
  schools: ['Enfant(s) en maternelle ?', 'Enfant(s) en élémentaire ?', 'Enfant(s) au collège ?', 'Enfant(s) au lycée ?'],
} as const;

export interface OrderParent {
  firstName: string;
  lastName: string;
  /** In lower case; empty when not given. */
  email: string;
  /** As stored, +33612345678; null when none or not a phone. */
  phone: string | null;
  occupation: string;
}

export interface OrderMembership {
  /** The item's identifier at HelloAsso: the key that makes a replay harmless. */
  ref: string;
  /** The rate, as worded at HelloAsso. */
  rate: string;
  amountCents: number;
  state: string;
  paymentMeans: PaymentMeans;
  /** Parent 1 first, with the payer's address; then the parents of the options. */
  parents: OrderParent[];
  /** The answers naming a school, one per question at most. */
  schools: string[];
}

export interface Order {
  formSlug: string;
  date: Date;
  payerEmail: string;
  memberships: OrderMembership[];
  /** The sum of the donation items, carried by the first membership of the order. */
  donationCents: number;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const amount = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0);

/** The answers of an item or an option, by question. */
function answersOf(holder: Json): Map<string, string> {
  return new Map(objects(holder.customFields).map((field) => [norm(field.name), norm(field.answer)]));
}

const answer = (answers: Map<string, string>, names: readonly string[]): string =>
  names.map((name) => answers.get(name) ?? '').find(Boolean) ?? '';

/** Rule 13: cash or cheque when the answer or the rate says so, the card otherwise. */
function paymentMeansOf(answers: Map<string, string>, rate: string): PaymentMeans {
  const means = fold(answer(answers, QUESTIONS.paymentMeans));
  if (means.includes('espece')) return 'CASH';
  return means.includes('cheque') || fold(rate).includes('cheque') ? 'CHEQUE' : 'CARD';
}

function parentOf(answers: Map<string, string>, names: { firstName: unknown; lastName: unknown; email: unknown }): OrderParent {
  return {
    firstName: norm(names.firstName),
    lastName: norm(names.lastName),
    email: low(names.email),
    phone: storedPhone(answer(answers, QUESTIONS.phone)),
    occupation: answer(answers, QUESTIONS.occupation),
  };
}

/** The identifiers of the items a notification names, Order or Payment. */
export function itemRefsOf(body: unknown): string[] {
  const data = isObject(body) && isObject(body.data) ? body.data : {};
  return objects(data.items)
    .map((item) => item.id)
    .filter((id) => typeof id === 'number' || typeof id === 'string')
    .map(String);
}

export function eventTypeOf(body: unknown): string | null {
  return isObject(body) && typeof body.eventType === 'string' ? body.eventType.slice(0, 40) : null;
}

/** The form a notification belongs to: an Order carries it, a Payment through its order. */
export function formSlugOf(body: unknown): string {
  const data = isObject(body) && isObject(body.data) ? body.data : {};
  return norm(data.formSlug) || norm(isObject(data.order) ? data.order.formSlug : '');
}

/** Rules 2 to 13 of workflow 2, part A. Throws on a body that is not an order. */
export function readOrder(body: unknown): Order {
  const data = isObject(body) && isObject(body.data) ? body.data : null;
  if (!data) throw new Error('Commande illisible : pas de données');
  const date = new Date(norm(data.date));
  if (Number.isNaN(date.getTime())) throw new Error('Commande illisible : date absente');
  const payerEmail = low(isObject(data.payer) ? data.payer.email : '');
  const items = objects(data.items);

  const memberships = items
    .filter((item) => item.type === 'Membership' && (typeof item.id === 'number' || typeof item.id === 'string'))
    .map((item): OrderMembership => {
      const answers = answersOf(item);
      const rate = norm(item.name);
      const user = isObject(item.user) ? item.user : {};
      const first = parentOf(answers, { firstName: user.firstName, lastName: user.lastName, email: payerEmail });
      const others = objects(item.options).map((option) => {
        const optionAnswers = answersOf(option);
        return parentOf(optionAnswers, {
          firstName: answer(optionAnswers, QUESTIONS.firstName),
          lastName: answer(optionAnswers, QUESTIONS.lastName),
          email: answer(optionAnswers, QUESTIONS.email),
        });
      });
      return {
        ref: String(item.id),
        rate,
        amountCents: amount(item.amount),
        state: norm(item.state),
        paymentMeans: paymentMeansOf(answers, rate),
        parents: [first, ...others.filter(({ firstName, lastName, email }) => firstName || lastName || email)],
        schools: QUESTIONS.schools.map((question) => answers.get(question) ?? '').filter((text) => text && fold(text) !== 'non'),
      };
    });

  return {
    formSlug: norm(data.formSlug),
    date,
    payerEmail,
    memberships,
    donationCents: items.filter((item) => item.type === 'Donation').reduce((sum, item) => sum + amount(item.amount), 0),
  };
}

/**
 * The status an item's state gives. Paid online, a processed item is validated; a cheque or cash
 * waits for the treasury to receive it, whatever HelloAsso says.
 */
export function statusOfItem(state: string, means: PaymentMeans): MembershipStatus {
  if (state === 'Refunded' || state === 'Refunding') return 'REFUNDED';
  if (state === 'Canceled' || state === 'Contested') return 'CANCELLED';
  return state === 'Processed' && means === 'CARD' ? 'VALIDATED' : 'PENDING';
}

/** The status a payment's state gives, or null when it changes nothing. */
export function statusOfPayment(state: string): MembershipStatus | null {
  if (state === 'Authorized') return 'VALIDATED';
  return state === 'Refunded' ? 'REFUNDED' : null;
}

/**
 * Whether a notification may move a membership: never back to « pending », never out of a refund
 * or a cancellation, so that a late or replayed notification cannot undo a newer one.
 */
export function canMove(from: MembershipStatus, to: MembershipStatus): boolean {
  if (from === to || to === 'PENDING') return false;
  return from === 'PENDING' || (from === 'VALIDATED' && (to === 'REFUNDED' || to === 'CANCELLED'));
}
