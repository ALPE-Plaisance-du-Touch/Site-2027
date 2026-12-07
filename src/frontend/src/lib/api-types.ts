// Answers of the API that the administration reads. The reference is /api/openapi.json.

export type Role = 'READER' | 'EDITOR' | 'ADMIN';

export interface SignedInAccount {
  name: string;
  email: string;
  role: Role;
}

export interface Account extends SignedInAccount {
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
