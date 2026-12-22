import { nameKey, phoneKey, sameFirstName } from '../management/normalize.js';
import type { OrderParent } from './orders.js';

/** A known person, as matching needs them. */
export interface KnownGuardian {
  id: string;
  familyId: string;
  firstName: string;
  email: string | null;
  /** Typed in « Ma famille » and not yet confirmed by a sign-in. */
  emailUnverified?: boolean;
  phone: string | null;
}

/** When a family last joined, to choose between families sharing an address or a phone. */
export type LastJoined = ReadonlyMap<string, number>;

/**
 * Rule 8: the family of an address of the order's parents, then of a phone. When a key belongs to
 * several families, an address no family typed for someone else wins, then the family that joined
 * last; the others are left to duplicate detection.
 * Null when nobody is known: the family is to create.
 */
export function matchFamily(parents: OrderParent[], known: KnownGuardian[], lastJoined: LastJoined): string | null {
  const latest = (families: string[]) =>
    [...new Set(families)].sort((a, b) => (lastJoined.get(b) ?? 0) - (lastJoined.get(a) ?? 0) || a.localeCompare(b))[0] ?? null;

  const emails = new Set(parents.map(({ email }) => email).filter(Boolean));
  const byEmail = known.filter(({ email }) => email && emails.has(email.toLowerCase()));
  // An address another family typed for its parent 2 yields to the same address held elsewhere.
  const verified = byEmail.filter(({ emailUnverified }) => !emailUnverified);
  if (byEmail.length > 0) return latest((verified.length > 0 ? verified : byEmail).map(({ familyId }) => familyId));

  const phones = new Set(parents.map(({ phone }) => phoneKey(phone)).filter(Boolean));
  const byPhone = known.filter(({ phone }) => phones.has(phoneKey(phone)));
  return byPhone.length > 0 ? latest(byPhone.map(({ familyId }) => familyId)) : null;
}

/**
 * Rule 9: a parent of the order within the family found: the same address with a compatible first
 * name, then the same phone with a compatible first name, then the same first name.
 */
export function matchGuardian<Guardian extends Omit<KnownGuardian, 'familyId'>>(
  parent: OrderParent,
  family: Guardian[],
): Guardian | null {
  const phone = phoneKey(parent.phone);
  return (
    family.find(({ email, firstName }) => parent.email && email?.toLowerCase() === parent.email && sameFirstName(firstName, parent.firstName)) ??
    family.find(({ phone: known, firstName }) => phone && phoneKey(known) === phone && sameFirstName(firstName, parent.firstName)) ??
    family.find(({ firstName }) => nameKey(parent.firstName) !== '' && nameKey(firstName) === nameKey(parent.firstName)) ??
    null
  );
}
