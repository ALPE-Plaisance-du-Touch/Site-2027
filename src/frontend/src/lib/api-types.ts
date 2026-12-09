// Answers of the API that the administration reads. The reference is /api/openapi.json.

export type Role = 'READER' | 'EDITOR' | 'ADMIN';

interface Identity {
  name: string;
  email: string;
  role: Role;
}

export interface SignedInAccount extends Identity {
  /** Holds a mandate of the bureau in force: opens the management screens, whatever the role. */
  isBureauMember: boolean;
}

export interface Account extends Identity {
  id: string;
  status: 'active' | 'disabled';
  origin: 'ADMINISTRATOR' | 'MEMBER_SIGN_IN';
  createdAt: string;
  disabledAt: string | null;
  lastLoginAt: string | null;
}

export interface ApiToken {
  id: string;
  label: string;
  prefix: string;
  scopes: string[];
  status: 'active' | 'expired' | 'revoked';
  owner: { id: string; name: string };
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export type SchoolYearStatus = 'upcoming' | 'current' | 'previous' | 'archived';

export interface SchoolYear {
  id: string;
  firstYear: number;
  label: string;
  startsOn: string;
  endsOn: string;
  status: SchoolYearStatus;
  feeCents: number | null;
  helloAssoFormSlug: string | null;
}

export type SchoolType = 'NURSERY' | 'ELEMENTARY' | 'PRIMARY' | 'MIDDLE' | 'HIGH';

export interface School {
  id: string;
  shortName: string;
  fullName: string;
  slug: string;
  type: SchoolType;
  town: string;
  active: boolean;
  attachedTo: { id: string; shortName: string } | null;
  helloAssoLabel: string | null;
  postalAddress: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  headName: string | null;
  hours: string | null;
  size: string | null;
}

export interface AuditLine {
  id: number;
  date: string;
  author: { type: 'ACCOUNT' | 'TOKEN' | 'SYSTEM'; id: string | null; name: string | null };
  action: string;
  object: { type: string; id: string; name: string | null };
  summary: string;
  changes: { field: string; from?: string | null; to?: string | null }[];
}

export interface Page<Item> {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
}
