import type { Role, SignedInAccount } from './api-types';

/** What opens a screen: a minimum role, a seat on the bureau of the current year, or its treasury. */
export type Access = Role | 'BUREAU' | 'TREASURY';

// Each role includes the previous one, as in the backend, which has the last word.
const ROLE_RANK: Record<Role, number> = { READER: 1, EDITOR: 2, ADMIN: 3 };

export function hasRole(account: SignedInAccount, role: Role): boolean {
  return ROLE_RANK[account.role] >= ROLE_RANK[role];
}

/** As the API decides it: an administrator opens everything. */
export function canOpen(account: SignedInAccount, access: Access | readonly Access[]): boolean {
  if (account.role === 'ADMIN') return true;
  return [access]
    .flat()
    .some((each) =>
      each === 'BUREAU' ? account.isBureauMember : each === 'TREASURY' ? account.isTreasurer : hasRole(account, each),
    );
}
