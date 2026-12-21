import { describe, expect, it } from 'vitest';
import { matchFamily, matchGuardian, type KnownGuardian } from './matching.js';
import type { OrderParent } from './orders.js';

const parent = (fields: Partial<OrderParent>): OrderParent => ({
  firstName: '',
  lastName: '',
  email: '',
  phone: null,
  occupation: '',
  ...fields,
});

const known = (id: string, familyId: string, fields: Partial<KnownGuardian> = {}): KnownGuardian => ({
  id,
  familyId,
  firstName: '',
  email: null,
  phone: null,
  ...fields,
});

describe('matching a family', () => {
  const guardians = [
    known('a', 'martin', { email: 'camille@example.org', phone: '+33612345678' }),
    known('b', 'durand', { phone: '+33698765432' }),
    known('c', 'ancienne', { email: 'camille@example.org' }),
  ];
  const lastJoined = new Map([['martin', 2026], ['ancienne', 2020]]);

  it('finds it by an address first, the family that joined last when several share it', () => {
    expect(matchFamily([parent({ email: 'camille@example.org', phone: '0698765432' })], guardians, lastJoined)).toBe('martin');
  });

  it('not by an address another family typed for its parent 2, while it is held elsewhere', () => {
    const typed = [known('x', 'martin', { email: 'jo@example.org', emailUnverified: true }), known('y', 'roux', { email: 'jo@example.org' })];
    expect(matchFamily([parent({ email: 'jo@example.org' })], typed, lastJoined)).toBe('roux');
    expect(matchFamily([parent({ email: 'jo@example.org' })], typed.slice(0, 1), lastJoined)).toBe('martin');
  });

  it('then by a phone, whatever its writing', () => {
    expect(matchFamily([parent({ email: 'autre@example.org', phone: '+33698765432' })], guardians, lastJoined)).toBe('durand');
  });

  it('finds none for people unknown', () => {
    expect(matchFamily([parent({ email: 'nouveau@example.org' })], guardians, lastJoined)).toBeNull();
  });
});

describe('matching a parent in the family', () => {
  const family = [
    { id: 'p1', firstName: 'Camille', email: 'camille@example.org', phone: '+33612345678' },
    { id: 'p2', firstName: 'Dominique', email: null, phone: '+33698765432' },
  ];

  it('by address with a compatible first name, then by phone, then by first name', () => {
    expect(matchGuardian(parent({ firstName: 'camille', email: 'camille@example.org' }), family)?.id).toBe('p1');
    expect(matchGuardian(parent({ firstName: 'Dominique', phone: '06 98 76 54 32' }), family)?.id).toBe('p2');
    expect(matchGuardian(parent({ firstName: 'Dominïque' }), family)?.id).toBe('p2');
  });

  it('not by an address shared under another first name', () => {
    expect(matchGuardian(parent({ firstName: 'Alex', email: 'camille@example.org' }), family)).toBeNull();
  });
});
