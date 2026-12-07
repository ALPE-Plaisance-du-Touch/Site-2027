// How the values of the API read in French. Maps: they also fill the lists of filters and forms.

export const ROLES = new Map([
  ['READER', 'Lecteur'],
  ['EDITOR', 'Éditeur'],
  ['ADMIN', 'Admin technique'],
]);

export const ACCOUNT_STATUSES = new Map([
  ['active', 'Actif'],
  ['disabled', 'Désactivé'],
]);

export const TOKEN_STATUSES = new Map([
  ['active', 'Actif'],
  ['expired', 'Expiré'],
  ['revoked', 'Révoqué'],
]);

export const SCOPES = new Map([
  ['accounts:read', 'Lire les comptes'],
  ['audit:read', 'Lire le journal d’audit'],
]);

export const AUDIT_ACTIONS = new Map([
  ['SIGN_IN', 'Connexion'],
  ['SIGN_OUT', 'Déconnexion'],
  ['CREATE', 'Création'],
  ['UPDATE', 'Modification'],
  ['DISABLE', 'Désactivation'],
  ['ENABLE', 'Réactivation'],
  ['DELETE', 'Suppression'],
  ['REVOKE', 'Révocation'],
]);

export const AUDIT_OBJECTS = new Map([
  ['ACCOUNT', 'Compte'],
  ['API_TOKEN', 'Jeton d’API'],
]);

export const AUDIT_AUTHORS = new Map([
  ['ACCOUNT', 'Un compte'],
  ['TOKEN', 'Un jeton d’API'],
  ['SYSTEM', 'Le site, automatiquement'],
]);

export const FIELDS = new Map([
  ['name', 'Nom'],
  ['email', 'Adresse e-mail'],
  ['role', 'Rôle'],
]);

/** The French label, or the value itself when the API is ahead of this file. */
export function labelOf(labels: Map<string, string>, value: string): string {
  return labels.get(value) ?? value;
}
