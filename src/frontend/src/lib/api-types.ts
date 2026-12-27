import type { PublicFile } from './public-types';
import type { RichContent } from './rich-content';

// Answers of the API that the administration reads. The reference is /api/openapi.json.

export type Role = 'READER' | 'EDITOR' | 'ADMIN';

interface Identity {
  name: string;
  email: string;
  role: Role;
}

export interface SignedInAccount extends Identity {
  /** The person this account belongs to. */
  guardianId: string | null;
  /** Holds a mandate of the bureau in force: opens the management screens, whatever the role. */
  isBureauMember: boolean;
  /** Treasurer or deputy treasurer this year: opens memberships and families. */
  isTreasurer: boolean;
  /** The schools whose ALPE list this person heads this year. */
  headOfListSchoolIds: string[];
  /** The family of this person: « Ma famille ». */
  familyId: string | null;
}

export interface Account extends Identity {
  id: string;
  status: 'active' | 'disabled';
  origin: 'ADMINISTRATOR' | 'MEMBER_SIGN_IN';
  guardianId: string | null;
  createdAt: string;
  disabledAt: string | null;
  lastLoginAt: string | null;
}

/** « Mon compte »: what the signed-in person reads about themselves. */
export interface MyAccount extends Identity {
  lastLoginAt: string | null;
  hasFamily: boolean;
  isBureauMember: boolean;
  isTreasurer: boolean;
  headOfListSchools: { id: string; shortName: string }[];
  /** Not ended, of this school year or already entered for the next. */
  mandates: {
    id: string;
    function: string;
    body: GoverningBody;
    school: string | null;
    schoolYear: string;
    isCurrent: boolean;
    displayConsent: boolean;
  }[];
  photo: PublicFile | null;
}

/** The photo of an account, which its mandates carry. */
export interface AccountPhoto {
  hasMandate: boolean;
  photo: PublicFile | null;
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
  photoId: string | null;
  information: RichContent | null;
}

export type GoverningBody = 'BUREAU' | 'BOARD';

export interface Mandate {
  id: string;
  schoolYear: { id: string; label: string };
  /** Null once the person has been deleted: the function stays in the archive. */
  guardian: { id: string; firstName: string; lastName: string } | null;
  function: string;
  body: GoverningBody;
  school: { id: string; shortName: string } | null;
  functionEmail: string | null;
  displayConsentAt: string | null;
  /** An image of the library, shown on the site with the display consent only. */
  photoId: string | null;
  endedAt: string | null;
  notes: string | null;
}

export interface Guardian {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  createdAt: string;
}

export interface GuardianDetails extends Guardian {
  /** Only an administrator may then change or delete the person. */
  isLinkedToAccount: boolean;
  mandates: Mandate[];
  /** The internal events the person came to, newest first. */
  attendances: { id: string; title: string; startsAt: string }[];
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

export type MediaKind = 'IMAGE' | 'DOCUMENT' | 'AUDIO';
export type ContentKind = 'PAGE' | 'ACTION' | 'NEWS' | 'EVENT' | 'SCHOOL' | 'MANDATE';

export interface Media {
  id: string;
  kind: MediaKind;
  fileName: string;
  contentType: string;
  /** In bytes. */
  size: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  /** What a recording says. */
  transcript: string | null;
  caption: string | null;
  credit: string | null;
  peopleConsent: boolean;
  uploadedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  /** Smaller WebP copies, at /api/media/{id}/{width}. */
  versions: { width: number; height: number }[];
}

export interface MediaDetail extends Media {
  /** The contents that show or offer it. A title of null: the content no longer exists. */
  uses: { kind: ContentKind; id: string; title: string | null }[];
}

export type PublicationStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';

interface Publication {
  state: 'DRAFT' | 'PUBLISHED';
  status: PublicationStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string } | null;
  updatedBy: { id: string; name: string } | null;
}

export interface ContentPage extends Publication {
  id: string;
  title: string;
  slug: string;
  /** The slugs of its ancestors and its own, as « /association/statuts ». */
  path: string;
  parentId: string | null;
  position: number;
  /** In the tree order of the list. */
  depth?: number;
  lead: string | null;
  seoDescription: string | null;
  shareImageId: string | null;
  body?: RichContent;
}

export interface KeyFigure {
  value: string;
  label: string;
  subLabel?: string | null;
}

export interface ContentAction extends Publication {
  id: string;
  name: string;
  slug: string;
  summary: string;
  imageId: string | null;
  position: number;
  body?: RichContent;
  keyFigures?: KeyFigure[];
  contactEmails?: string[];
}

export interface News extends Publication {
  id: string;
  title: string;
  slug: string;
  lead: string | null;
  coverImageId: string | null;
  actions: { id: string; name: string; slug: string }[];
  schools: { id: string; shortName: string; slug: string }[];
  body?: RichContent;
}

export type NewsCounts = Record<'ALL' | PublicationStatus, number>;

/** A former address of the site and where it leads. */
export interface RedirectRecord {
  id: string;
  /** Normalised: path only, decoded, lower case, without a final slash. */
  source: string;
  target: string;
  permanent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Place {
  id: string;
  name: string;
  postalAddress: string;
  /** Events there, past ones included. */
  events: number;
}

export type EventType = 'GENERAL_MEETING' | 'MEETING' | 'CAREERS_FORUM' | 'CLOTHES_SALE' | 'OTHER';
export type EventVisibility = 'PUBLIC' | 'INTERNAL';

export interface AgendaEvent extends Publication {
  id: string;
  title: string;
  slug: string;
  allDay: boolean;
  /** A day like 2027-03-14 when all day, an instant otherwise. */
  startsAt: string;
  /** The last day when all day, an instant otherwise. */
  endsAt: string | null;
  schoolYear: string;
  type: EventType;
  place: { id: string; name: string; postalAddress: string } | null;
  action: { id: string; name: string; slug: string } | null;
  imageId: string | null;
  visibility: EventVisibility;
  statusNote: string | null;
  externalUrl: string | null;
  body?: RichContent;
}

export interface Page<Item> {
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
}

export interface KeyFigure {
  value: string;
  label: string;
  subLabel?: string | null;
}

/** As an administrator sets them. */
export interface SiteSettings {
  contactEmail: string | null;
  /** The association's address for a function, by function. */
  roleEmails: Record<string, string>;
  keyFigures: KeyFigure[];
  facebookUrl: string | null;
  instagramUrl: string | null;
  linkedinUrl: string | null;
  helloAssoOrganization: string | null;
  /** The invitation to the members' group, shown to member families in « Ma famille ». */
  membersChannelUrl: string | null;
}

export type ContactTopic = 'ACTION' | 'SCHOOL' | 'ASSOCIATION' | 'MEMBERSHIP' | 'OTHER';
export type ContactMessageState = 'TO_HANDLE' | 'HANDLED';

export interface ContactMessageSummary {
  id: string;
  name: string;
  email: string;
  topic: ContactTopic;
  /** As the sender chose it. */
  subject: string;
  receivedAt: string;
  state: ContactMessageState;
}

export interface ContactMessage extends ContactMessageSummary {
  message: string;
  /** Copy included. Empty: nobody was mailed. */
  mailedTo: string[];
  handledAt: string | null;
  handledBy: { id: string; name: string } | null;
  action: { id: string; name: string } | null;
  school: { id: string; shortName: string } | null;
}

export interface Inbox extends Page<ContactMessageSummary> {
  /** Whatever the filter. */
  toHandle: number;
}

export type GuardianRank = 'FIRST' | 'SECOND';

export interface FamilyParent {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  /** Like +33612345678. */
  phone: string | null;
  occupation: string | null;
  careersForum: 'TO_CONTACT' | 'CONTACTED' | 'SPEAKS' | 'DECLINED' | null;
  channelInvitedAt: string | null;
  rank: GuardianRank;
  isLinkedToAccount: boolean;
}

export interface FamilyChild {
  id: string;
  rank: number;
  school: { id: string; shortName: string; type: string } | null;
  /** Typed in full: to handle. */
  otherSchool: string | null;
  level: string | null;
}

export type MembershipStatus = 'PENDING' | 'VALIDATED' | 'REFUNDED' | 'CANCELLED';
export type PaymentMeans = 'CARD' | 'CHEQUE' | 'CASH';
export type MembershipOrigin = 'HELLOASSO' | 'WORDPRESS' | 'MANUAL';

/** A membership as the family's record lists it. */
export interface FamilyMembership {
  id: string;
  firstYear: number;
  joinedAt: string;
  status: MembershipStatus;
  paymentMeans: PaymentMeans;
  feeCents: number;
  donationCents: number;
  paymentReceivedAt: string | null;
  origin: MembershipOrigin;
}

export interface Family {
  id: string;
  name: string;
  notes: string | null;
  createdAt: string;
  guardians: FamilyParent[];
  children: FamilyChild[];
  /** Newest first. */
  memberships: FamilyMembership[];
  /** Today, in Paris. */
  quality: 'MEMBER' | 'TO_RENEW' | 'NON_MEMBER';
  /** For the year families join today; null when it never joined. */
  path: 'NEW' | 'REJOINED' | 'RETURNING' | 'NOT_REJOINED' | 'FORMER' | null;
}

export interface Membership {
  id: string;
  family: { id: string; name: string };
  firstYear: number;
  joinedAt: string;
  helloAssoRef: string | null;
  status: MembershipStatus;
  paymentMeans: PaymentMeans;
  rate: string | null;
  feeCents: number;
  donationCents: number;
  paymentReceivedAt: string | null;
  paymentReceivedBy: { id: string; name: string } | null;
  payerEmail: string | null;
  origin: MembershipOrigin;
  comment: string | null;
  /** The family holds another membership of this year. */
  isDouble: boolean;
  createdAt: string;
}

export interface MembershipSummary {
  firstYear: number;
  exists: boolean;
  feeCents: number | null;
  validated: number;
  pending: number;
  /** Cheques and cash waiting to be received. */
  toReceive: number;
  /** Families holding several memberships of the year. */
  doubles: number;
  /** Member families with a school typed by hand. */
  otherSchools: number;
}

export interface Reminders extends Page<{
  id: string;
  name: string;
  guardians: { id: string; firstName: string; lastName: string; email: string | null; phone: string | null }[];
}> {
  /** Until 30 September, still to renew; afterwards, they did not rejoin. */
  period: 'TO_RENEW' | 'NOT_REJOINED';
}

export interface FamilySummary {
  id: string;
  name: string;
  guardians: { id: string; firstName: string; lastName: string }[];
  children: number;
}

export type NotificationResult = 'RECEIVED' | 'PROCESSED' | 'IGNORED' | 'ERROR';

export interface HelloAssoNotification {
  id: string;
  receivedAt: string;
  eventType: string | null;
  result: NotificationResult;
  /** Ours, in French: never a value of the notification. */
  message: string | null;
  processedAt: string | null;
  memberships: { id: string; family: { id: string; name: string } }[];
}

export interface HelloAssoNotificationDetail extends HelloAssoNotification {
  /** As HelloAsso sent it. */
  body: Record<string, unknown>;
}

export interface ProposedChange {
  id: string;
  field: 'firstName' | 'lastName' | 'phone' | 'occupation';
  currentValue: string | null;
  proposedValue: string;
  state: 'PENDING' | 'ACCEPTED' | 'REFUSED';
  createdAt: string;
  decidedAt: string | null;
  decidedBy: { id: string; name: string } | null;
  membership: { id: string; firstYear: number } | null;
  guardian: {
    id: string;
    firstName: string;
    lastName: string;
    rank: GuardianRank | null;
    family: { id: string; name: string } | null;
  };
}

export interface Reconciliations {
  /** False while the API credentials are not set: the reconciliation is skipped. */
  isConfigured: boolean;
  runs: {
    id: string;
    startedAt: string;
    endedAt: string | null;
    status: 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED';
    message: string | null;
    ordersCompared: number;
    differences: { kind: 'MISSING' | 'STATUS'; ref: string; membershipId: string | null }[];
  }[];
}

export interface DuplicateGroup {
  id: string;
  strength: 'STRONG' | 'NAME_ONLY';
  criteria: ('EMAIL' | 'PHONE' | 'NAME')[];
  isAcrossFamilies: boolean;
  /** A record without a first name may link two people. */
  hasSeveralFirstNames: boolean;
  proposedKeepId: string | null;
  state: 'PENDING' | 'MERGED' | 'DISMISSED' | 'FAILED';
  detectedAt: string;
  decidedAt: string | null;
  decidedBy: { id: string; name: string } | null;
  /** Identifiers only: what was kept and removed, or why it was not merged. */
  result: string | null;
  guardianIds: string[];
}

export interface DuplicateRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  occupation: string | null;
  createdAt: string;
  isLinkedToAccount: boolean;
  mandates: number;
  family: { id: string; name: string; memberships: number } | null;
}

export interface DuplicateGroupDetail extends DuplicateGroup {
  /** Those that still exist. */
  records: DuplicateRecord[];
}

/** The record a merge would give. */
export interface MergePreview {
  keepId: string;
  person: Record<'firstName' | 'lastName', string> & Record<'email' | 'phone' | 'occupation' | 'careersForum', string | null>;
  /** Every value found in the group, that of the record kept first. */
  choices: Record<'firstName' | 'lastName' | 'email' | 'phone' | 'occupation' | 'careersForum', string[]>;
  /** Then only an administrator may change the name and the address. */
  isLinkedToAccount: boolean;
  mandates: number;
  attendances: number;
  removedRecords: number;
  family: {
    id: string;
    name: string;
    names: string[];
    notes: string | null;
    removedFamilies: number;
    otherParents: { id: string; firstName: string; lastName: string }[];
    children: { school: string | null; otherSchool: string | null; level: string | null }[];
    memberships: { id: string; status: string; firstYear: number }[];
  } | null;
  /** Sent back with the merge: refused if anything shown has changed since. */
  fingerprint: string;
}

export type CandidateRole = 'HEAD_OF_LIST' | 'CANDIDATE';
export type ElectionResult = 'NOT_ELECTED' | 'TITULAR' | 'SUBSTITUTE';

export interface Candidate {
  id: string;
  firstName: string;
  lastName: string;
  role: CandidateRole;
  result: ElectionResult | null;
  notes: string | null;
  position: number;
  /** From the family's member quality. */
  feeStatus: 'UP_TO_DATE' | 'TO_REMIND' | 'UNKNOWN';
  guardian: { id: string; firstName: string; lastName: string; family: { id: string; name: string } | null } | null;
}

export interface ElectoralList {
  id: string;
  firstYear: number;
  school: { id: string; shortName: string; fullName: string; slug: string; type: string; town: string };
  registered: number | null;
  voters: number | null;
  blankOrInvalid: number | null;
  seats: number | null;
  seatsAlpe: number | null;
  seatsFcpe: number | null;
  seatsPeep: number | null;
  seatsOther: number | null;
  turnoutPercent: number | null;
  notes: string | null;
  shown: 'NOTHING' | 'HEAD_OF_LIST' | 'FULL_LIST';
  nameFormat: 'FULL' | 'INITIAL';
  contactEmails: string[];
  updatedAt: string;
  candidates: Candidate[];
  expressed: number | null;
  turnout: number | null;
  candidateCount: number;
  toRemind: number;
  missingTitulars: number | null;
}

export interface CandidateToRemind extends Candidate {
  list: { id: string; school: ElectoralList['school'] };
}

export interface InternalEvent {
  id: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  attendees: number;
}

export interface EventAttendance {
  id: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  attendees: { id: string; firstName: string; lastName: string; family: { id: string; name: string } | null }[];
}

export interface ArchiveCount {
  /** A school's short name, or a code: level, school type, path, payment means, or OTHERS. */
  key: string;
  count: number;
}

export interface ArchiveCounts {
  memberFamilies: number;
  byPath: ArchiveCount[];
  bySchool: ArchiveCount[];
  bySchoolType: ArchiveCount[];
  byLevel: ArchiveCount[];
  childrenBySchool: ArchiveCount[];
  childrenByLevel: ArchiveCount[];
  membershipsByMeans: ArchiveCount[];
  feesCents: number;
  donationsCents: number;
}

export interface AnnualArchive {
  firstYear: number;
  origin: 'GENERATED' | 'TYPED';
  generatedAt: string;
  counts: ArchiveCounts;
}

export interface MyFamily {
  id: string;
  name: string;
  membership: {
    /** The year families join today, as « 2026-2027 ». */
    schoolYear: string;
    quality: 'MEMBER' | 'TO_RENEW' | 'NON_MEMBER';
    /** For that year; never an amount. */
    state: 'VALIDATED' | 'PENDING' | 'NONE';
  };
  guardians: (Omit<FamilyParent, 'channelInvitedAt'>)[];
  children: { id: string; rank: number; otherSchool: string | null; level: string | null; school: { id: string; shortName: string } | null }[];
  /** The members' group, for a member family only. */
  membersChannelUrl: string | null;
  /** Until when the site keeps the record, as 2030-08-31. */
  keptUntil: string;
}
