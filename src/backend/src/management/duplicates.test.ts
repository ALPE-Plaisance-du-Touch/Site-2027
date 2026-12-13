import { describe, expect, it } from 'vitest';
import { findGroups, isMergedAutomatically, type Person } from './duplicates.js';

const person = (id: string, fields: Partial<Person>): Person => ({
  id,
  firstName: '',
  lastName: '',
  email: null,
  phone: null,
  familyId: null,
  ...fields,
});

describe('finding duplicates', () => {
  const people = [
    // The same person twice, by address: strong, one first name.
    person('a1', { firstName: 'Camille', lastName: 'Martin', email: 'camille@example.org', familyId: 'f1' }),
    person('a2', { firstName: 'camille', lastName: 'Martin-Durand', email: 'Camille@Example.org', familyId: 'f2' }),
    // By a phone, one first name unknown.
    person('b1', { firstName: 'Sam', lastName: 'Roux', phone: '+33612345678', familyId: 'f3' }),
    person('b2', { firstName: '', lastName: 'Roux', phone: '06 12 34 56 78', familyId: 'f3' }),
    // The same name only.
    person('c1', { firstName: 'Lou', lastName: 'Bernard', familyId: 'f4' }),
    person('c2', { firstName: 'Lou', lastName: 'Bernard', familyId: 'f5' }),
    // A couple sharing one address: not a duplicate.
    person('d1', { firstName: 'Alex', lastName: 'Noa', email: 'famille.noa@example.org', familyId: 'f6' }),
    person('d2', { firstName: 'Jo', lastName: 'Noa', email: 'famille.noa@example.org', familyId: 'f6' }),
  ];

  it('finds the groups by address, phone or name, and never a couple', () => {
    const groups = findGroups(people);
    expect(groups.map(({ ids, strength, criteria, isAcrossFamilies }) => [ids.join(' '), strength, criteria, isAcrossFamilies])).toEqual([
      ['a1 a2', 'STRONG', ['EMAIL'], true],
      ['b1 b2', 'STRONG', ['PHONE'], false],
      ['c1 c2', 'NAME_ONLY', ['NAME'], true],
    ]);
    expect(groups.map(isMergedAutomatically)).toEqual([true, true, false]);
  });

  it('joins groups by transitivity, and says when they hold several first names', () => {
    const chained = [
      person('x1', { firstName: 'Lou', email: 'lou@example.org' }),
      person('x2', { firstName: '', email: 'lou@example.org', phone: '0698765432' }),
      person('x3', { firstName: 'Sacha', phone: '+33698765432' }),
    ];
    const [group] = findGroups(chained);
    expect(group).toMatchObject({ ids: ['x1', 'x2', 'x3'], strength: 'STRONG', hasSeveralFirstNames: true });
    expect(isMergedAutomatically(group!)).toBe(false);
  });

  it('never links again a pair judged to be two people', () => {
    expect(findGroups(people, new Set(['c1|c2'])).map(({ key }) => key)).toEqual(['a1-a2', 'b1-b2']);
  });
});
