interface Failure {
  title: string;
  text: string;
}

const LINK_EXPIRED: Failure = {
  title: 'Ce lien n’est plus valable',
  text: 'Un lien de connexion sert une seule fois, pendant 15 minutes. Demandez-en un nouveau ci-dessous.',
};

const NO_GOOGLE_ACCOUNT: Failure = {
  title: 'Ce compte Google n’a pas accès au site',
  text: 'Choisissez un autre compte Google, ou recevez un lien de connexion par e-mail.',
};

const UNKNOWN: Failure = {
  title: 'La connexion n’a pas abouti',
  text: 'Réessayez, ou demandez un nouveau lien ci-dessous.',
};

/** Codes set by the pages of this folder, then those the backend adds to its redirections. */
const FAILURES = new Map<string, Failure>([
  ['too_many_requests', { title: 'Trop de demandes', text: 'Patientez 15 minutes, puis réessayez.' }],
  [
    'unavailable',
    { title: 'La connexion est indisponible', text: 'Réessayez dans quelques minutes.' },
  ],
  ['INVALID_TOKEN', LINK_EXPIRED],
  ['access_denied', { title: 'Connexion avec Google annulée', text: 'Vous pouvez réessayer.' }],
  ['signup_disabled', NO_GOOGLE_ACCOUNT],
  ['account_not_linked', NO_GOOGLE_ACCOUNT],
  ['email_not_verified', NO_GOOGLE_ACCOUNT],
]);

/** Shown under the field rather than above the form. */
export const INVALID_EMAIL = 'invalid_email';

export function describeFailure(code: string): Failure {
  return FAILURES.get(code) ?? UNKNOWN;
}
