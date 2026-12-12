/** What the public routes under /api/public return. */

import type { KeyFigure } from './api-types';

/** The settings the whole site shows: never an address, which the contact form replaces. */
export interface PublicSettings {
  keyFigures: KeyFigure[];
  facebookUrl: string | null;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  helloAssoOrganization: string | null;
}
