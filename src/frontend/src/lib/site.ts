export const SITE_NAME = 'ALPE Plaisance du Touch';

export const SITE_DESCRIPTION =
  "Association locale, indépendante et apolitique de parents d'élèves de Plaisance du Touch, de la maternelle au lycée.";

export const SITE_LOCALE = 'fr';

export const MAIN_CONTENT_ID = 'contenu';

const DEFAULT_BASE_URL = 'http://localhost:3000';

/** Public origin of the site, without a trailing slash. */
export const BASE_URL = (process.env.BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');

/** Only production may be indexed: beta, dev and local tell crawlers to stay away. */
export const ALLOW_INDEXING = process.env.ALLOW_INDEXING === 'true';
