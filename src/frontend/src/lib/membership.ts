import type { PublicMembership, PublicSettings } from './public-types';

/** The HelloAsso form of the year joined, once both the association and the form are set. */
export function helloAssoForm(membership: PublicMembership, settings: PublicSettings): string | null {
  const { helloAssoFormSlug: form } = membership;
  const { helloAssoOrganization: organization } = settings;
  if (!form || !organization) return null;
  return `https://www.helloasso.com/associations/${encodeURIComponent(organization)}/adhesions/${encodeURIComponent(form)}`;
}
