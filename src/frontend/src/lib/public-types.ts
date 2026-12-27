/** What the public routes under /api/public return. */

import type { KeyFigure, Media } from './api-types';
import type { RichContent } from './rich-content';

/** The settings the whole site shows: never an address, which the contact form replaces. */
export interface PublicSettings {
  keyFigures: KeyFigure[];
  facebookUrl: string | null;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  helloAssoOrganization: string | null;
}

/** A file of the library as a page shows it, without who sent it nor when. */
export type PublicFile = Pick<
  Media,
  'id' | 'kind' | 'contentType' | 'size' | 'width' | 'height' | 'altText' | 'transcript' | 'caption' | 'credit' | 'versions'
> & {
  /** The name it is downloaded under; null for an image. */
  fileName: string | null;
};

export type PublicFiles = Record<string, PublicFile>;

export interface WithFiles {
  files: PublicFiles;
}

export interface PublicList<Item> extends WithFiles {
  items: Item[];
}

export interface PublicPagedList<Item> extends PublicList<Item> {
  total: number;
  page: number;
  pageSize: number;
}

export interface PublicPage extends WithFiles {
  id: string;
  title: string;
  path: string;
  lead: string | null;
  body: RichContent;
  seoDescription: string | null;
  shareImageId: string | null;
  publishedAt: string;
  updatedAt: string;
  /** The pages above it, home page left out. */
  breadcrumb: { title: string; path: string }[];
  children: { title: string; path: string; lead: string | null }[];
}

export interface NewsSummary {
  id: string;
  title: string;
  slug: string;
  lead: string | null;
  coverImageId: string | null;
  publishedAt: string;
  actions: { name: string; slug: string }[];
  schools: { shortName: string; slug: string }[];
}

export type EventType = 'GENERAL_MEETING' | 'MEETING' | 'CAREERS_FORUM' | 'CLOTHES_SALE' | 'OTHER';

export interface EventSummary {
  id: string;
  title: string;
  slug: string;
  allDay: boolean;
  /** A day (YYYY-MM-DD) when all day, an instant otherwise. */
  startsAt: string;
  endsAt: string | null;
  type: EventType;
  statusNote: string | null;
  imageId: string | null;
  place: { name: string; postalAddress: string } | null;
  action: { name: string; slug: string } | null;
}

export interface ActionSummary {
  id: string;
  name: string;
  slug: string;
  summary: string;
  imageId: string | null;
}

export interface PublicAction extends ActionSummary, WithFiles {
  body: RichContent;
  keyFigures: KeyFigure[];
  nextEvents: EventSummary[];
  latestNews: NewsSummary[];
}

export type SchoolType = 'NURSERY' | 'ELEMENTARY' | 'PRIMARY' | 'MIDDLE' | 'HIGH';

export interface SchoolSummary {
  id: string;
  shortName: string;
  fullName: string;
  slug: string;
  type: SchoolType;
  town: string;
  photoId: string | null;
}

export interface PublicSchool extends SchoolSummary, WithFiles {
  postalAddress: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  headName: string | null;
  hours: string | null;
  size: string | null;
  information: RichContent | null;
  attachedTo: { shortName: string; slug: string } | null;
  attached: { shortName: string; slug: string }[];
  /** Its ALPE representatives this year, as its list chose: often nobody. */
  representatives: { name: string; isHeadOfList: boolean; result: 'TITULAR' | 'SUBSTITUTE' | null }[];
  latestNews: NewsSummary[];
}

export interface TeamMember {
  id: string;
  function: string;
  body: 'BUREAU' | 'BOARD';
  /** The association's address for this function. */
  functionEmail: string | null;
  /** Only with the consent given for this mandate. */
  name: string | null;
  photoId: string | null;
  school: { shortName: string; slug: string } | null;
}

export interface PublicTeam extends WithFiles {
  schoolYear: string;
  bureau: TeamMember[];
  board: TeamMember[];
}

export interface PublicMembership {
  /** « 2026-2027 »: until 30 June the current year, from 1 July the next. */
  schoolYear: string;
  firstYear: number;
  /** Null until decided. */
  feeCents: number | null;
  helloAssoFormSlug: string | null;
}
