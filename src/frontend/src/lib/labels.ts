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

export const YEAR_STATUSES = new Map([
  ['upcoming', 'À venir'],
  ['current', 'En cours'],
  ['previous', 'Précédente'],
  ['archived', 'Archivée'],
]);

export const SCHOOL_TYPES = new Map([
  ['NURSERY', 'Maternelle'],
  ['ELEMENTARY', 'Élémentaire'],
  ['PRIMARY', 'Primaire'],
  ['MIDDLE', 'Collège'],
  ['HIGH', 'Lycée'],
]);

/** The state filter of the schools, as the address writes it. */
export const SCHOOL_STATES = new Map([
  ['actif', 'Actif'],
  ['inactif', 'Inactif'],
]);

export const FUNCTIONS = new Map([
  ['PRESIDENT', 'Présidence'],
  ['VICE_PRESIDENT_HIGH', 'Vice-présidence lycée'],
  ['VICE_PRESIDENT_MIDDLE', 'Vice-présidence collège'],
  ['VICE_PRESIDENT_PRIMARY', 'Vice-présidence école'],
  ['TREASURER', 'Trésorerie'],
  ['DEPUTY_TREASURER', 'Trésorerie adjointe'],
  ['SECRETARY', 'Secrétariat'],
  ['DEPUTY_SECRETARY', 'Secrétariat adjoint'],
  ['WEBMASTER', 'Site web'],
  ['COMMUNICATION', 'Communication'],
  ['TECHNICAL_COMMISSION', 'Commission technique'],
  ['MENU_COMMISSION', 'Commission menus'],
  ['BOARD_MEMBER', 'Membre du conseil d’administration'],
]);

/** From the first year of nursery school to the last year of high school. */
export const SCHOOL_LEVELS = new Map([
  ['PS', 'Petite section'],
  ['MS', 'Moyenne section'],
  ['GS', 'Grande section'],
  ['CP', 'CP'],
  ['CE1', 'CE1'],
  ['CE2', 'CE2'],
  ['CM1', 'CM1'],
  ['CM2', 'CM2'],
  ['SIXIEME', 'Sixième'],
  ['CINQUIEME', 'Cinquième'],
  ['QUATRIEME', 'Quatrième'],
  ['TROISIEME', 'Troisième'],
  ['SECONDE', 'Seconde'],
  ['PREMIERE', 'Première'],
  ['TERMINALE', 'Terminale'],
]);

export const CAREERS_FORUM = new Map([
  ['TO_CONTACT', 'À contacter'],
  ['CONTACTED', 'Contacté'],
  ['SPEAKS', 'Intervient'],
  ['DECLINED', 'Ne souhaite pas'],
]);

export const GUARDIAN_RANKS = new Map([
  ['FIRST', 'Parent 1'],
  ['SECOND', 'Parent 2'],
]);

export const MEMBERSHIP_STATUSES = new Map([
  ['VALIDATED', 'Validée'],
  ['PENDING', 'En attente'],
  ['REFUNDED', 'Remboursée'],
  ['CANCELLED', 'Annulée'],
]);

export const PAYMENT_MEANS = new Map([
  ['CARD', 'Carte'],
  ['CHEQUE', 'Chèque'],
  ['CASH', 'Espèces'],
]);

export const MEMBERSHIP_ORIGINS = new Map([
  ['HELLOASSO', 'HelloAsso'],
  ['WORDPRESS', 'Reprise du site WordPress'],
  ['MANUAL', 'Saisie manuelle'],
]);

export const MEMBER_QUALITIES = new Map([
  ['MEMBER', 'Adhérente'],
  ['TO_RENEW', 'À renouveler'],
  ['NON_MEMBER', 'Non adhérente'],
]);

export const FAMILY_PATHS = new Map([
  ['NEW', 'Nouvelle'],
  ['REJOINED', 'Réadhésion'],
  ['RETURNING', 'Retour'],
  ['NOT_REJOINED', 'Non réadhérente'],
  ['FORMER', 'Ancienne'],
]);

export const NOTIFICATION_RESULTS = new Map([
  ['RECEIVED', 'Reçue, pas encore traitée'],
  ['PROCESSED', 'Traitée'],
  ['IGNORED', 'Ignorée'],
  ['ERROR', 'En erreur'],
]);

export const RUN_STATUSES = new Map([
  ['RUNNING', 'En cours'],
  ['SUCCEEDED', 'Fait'],
  ['FAILED', 'En échec'],
  ['SKIPPED', 'Sauté'],
]);

export const DUPLICATE_STRENGTHS = new Map([
  ['STRONG', 'Forte'],
  ['NAME_ONLY', 'Nom seul'],
]);

export const DUPLICATE_CRITERIA = new Map([
  ['EMAIL', 'adresse e-mail'],
  ['PHONE', 'téléphone'],
  ['NAME', 'prénom et nom'],
]);

export const DUPLICATE_STATES = new Map([
  ['PENDING', 'À valider'],
  ['MERGED', 'Fusionné'],
  ['DISMISSED', 'Écarté'],
  ['FAILED', 'Fusion impossible'],
]);

export const REPRESENTATIVES_SHOWN = new Map([
  ['NOTHING', 'Personne'],
  ['HEAD_OF_LIST', 'La tête de liste'],
  ['FULL_LIST', 'La tête de liste et les élus'],
]);

export const NAME_FORMATS = new Map([
  ['INITIAL', 'Prénom et initiale\u00a0: Camille M.'],
  ['FULL', 'Prénom et nom\u00a0: Camille MARTIN'],
]);

export const CANDIDATE_ROLES = new Map([
  ['HEAD_OF_LIST', 'Tête de liste'],
  ['CANDIDATE', 'Candidat'],
]);

export const ELECTION_RESULTS = new Map([
  ['TITULAR', 'Titulaire'],
  ['SUBSTITUTE', 'Suppléant'],
  ['NOT_ELECTED', 'Non élu'],
]);

export const FEE_STATUSES = new Map([
  ['UP_TO_DATE', 'À jour'],
  ['TO_REMIND', 'À relancer'],
  ['UNKNOWN', 'Inconnue'],
]);

export const CHANGE_STATES = new Map([
  ['PENDING', 'À traiter'],
  ['ACCEPTED', 'Acceptée'],
  ['REFUSED', 'Refusée'],
]);

export const BODIES = new Map([
  ['BUREAU', 'Bureau'],
  ['BOARD', 'Conseil d’administration'],
]);

export const SCOPES = new Map([
  ['accounts:read', 'Lire les comptes'],
  ['audit:read', 'Lire le journal d’audit'],
  ['channels:read', 'Lire les canaux de messagerie et leurs populations'],
  ['channels:write', 'Enregistrer les canaux, écarts, demandes et invitations'],
  ['content:read', 'Lire les contenus du site'],
  ['content:write', 'Modifier les contenus du site'],
  ['import:write', 'Reprendre l’historique\u00a0: adhésions, mandats, événements internes, décisions (migration seulement)'],
  ['management:read', 'Lire les familles et la gestion'],
  ['management:write', 'Modifier les familles et la gestion'],
  ['media:write', 'Envoyer et décrire des fichiers de la médiathèque'],
  ['reference:read', 'Lire les années scolaires et les établissements'],
  ['reference:write', 'Modifier les années scolaires, les établissements et les responsables sans famille'],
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
  ['END', 'Fin'],
]);

export const AUDIT_OBJECTS = new Map([
  ['ACCOUNT', 'Compte'],
  ['API_TOKEN', 'Jeton d’API'],
  ['SCHOOL_YEAR', 'Année scolaire'],
  ['SCHOOL', 'Établissement'],
  ['GUARDIAN', 'Personne'],
  ['FAMILY', 'Famille'],
  ['MEMBERSHIP', 'Adhésion'],
  ['PROPOSED_CHANGE', 'Modification proposée'],
  ['HELLOASSO_NOTIFICATION', 'Notification HelloAsso'],
  ['WEBHOOK_SECRET', 'Adresse de notification HelloAsso'],
  ['DUPLICATE_GROUP', 'Doublons'],
  ['ELECTORAL_LIST', 'Liste électorale'],
  ['CHANNEL', 'Canaux de messagerie'],
  ['ATTENDANCE', 'Présences'],
  ['ANNUAL_ARCHIVE', 'Archive annuelle'],
  ['RETENTION', 'Conservation des données'],
  ['MANDATE', 'Mandat'],
  ['MEDIA', 'Fichier'],
  ['PAGE', 'Page'],
  ['ACTION', 'Action'],
  ['NEWS', 'Actualité'],
  ['PLACE', 'Lieu'],
  ['REDIRECT', 'Redirection'],
  ['EVENT', 'Événement'],
  ['SETTINGS', 'Réglages'],
  ['CONTACT_MESSAGE', 'Message de contact'],
]);

/** The types HelloAsso gives its notifications. */
export const NOTIFICATION_TYPES = new Map([
  ['Order', 'Commande'],
  ['Payment', 'Paiement'],
  ['Form', 'Formulaire'],
]);

export const CONTENT_KINDS = new Map([
  ['PAGE', 'Page'],
  ['ACTION', 'Action'],
  ['NEWS', 'Actualité'],
  ['EVENT', 'Événement'],
  ['SCHOOL', 'Établissement'],
  ['MANDATE', 'Mandat'],
]);

export const EVENT_TYPES = new Map([
  ['GENERAL_MEETING', 'Assemblée générale'],
  ['MEETING', 'Réunion'],
  ['CAREERS_FORUM', 'Forum des métiers'],
  ['CLOTHES_SALE', 'Bourse aux vêtements'],
  ['OTHER', 'Autre'],
]);

export const VISIBILITIES = new Map([
  ['PUBLIC', 'Public\u00a0: dans l’agenda du site'],
  ['INTERNAL', 'Interne\u00a0: dans l’administration seulement'],
]);

export const AUDIT_AUTHORS = new Map([
  ['ACCOUNT', 'Un compte'],
  ['TOKEN', 'Un jeton d’API'],
  ['SYSTEM', 'Le site, automatiquement'],
]);

export const FIELDS = new Map([
  ['source', 'Ancienne adresse'],
  ['target', 'Destination'],
  ['permanent', 'Type'],
  ['name', 'Nom'],
  ['email', 'Adresse e-mail'],
  ['role', 'Rôle'],
  ['feeCents', 'Cotisation'],
  ['helloAssoFormSlug', 'Campagne HelloAsso'],
  ['shortName', 'Nom court'],
  ['fullName', 'Nom complet'],
  ['slug', 'Adresse de la page'],
  ['type', 'Type'],
  ['town', 'Commune'],
  ['active', 'État'],
  ['attachedToId', 'Établissement de rattachement'],
  ['helloAssoLabel', 'Libellé HelloAsso'],
  ['postalAddress', 'Adresse postale'],
  ['phone', 'Téléphone'],
  ['website', 'Site web'],
  ['headName', 'Direction'],
  ['hours', 'Horaires'],
  ['size', 'Effectifs'],
  ['firstName', 'Prénom'],
  ['lastName', 'Nom de famille'],
  ['altText', 'Texte alternatif'],
  ['transcript', 'Transcription'],
  ['caption', 'Légende'],
  ['credit', 'Crédit'],
  ['peopleConsent', 'Accord des personnes'],
  ['title', 'Titre'],
  ['startsAt', 'Début'],
  ['endsAt', 'Fin'],
  ['allDay', 'Journée entière'],
  ['visibility', 'Visibilité'],
  ['placeId', 'Lieu'],
  ['actionId', 'Catégorie'],
  ['imageId', 'Image'],
  ['coverImageId', 'Image à la une'],
  ['shareImageId', 'Image de partage'],
  ['photoId', 'Photo'],
  ['parentId', 'Page parente'],
  ['externalUrl', 'Lien externe'],
  ['publishedAt', 'Date de publication'],
  ['guardianId', 'Personne'],
  ['function', 'Fonction'],
  ['body', 'Instance'],
  ['schoolId', 'Établissement'],
  ['functionEmail', 'Adresse de fonction'],
  ['displayConsent', 'Accord d’affichage'],
  ['notes', 'Notes internes'],
  ['contactEmail', 'Adresse de contact générale'],
  ['roleEmails', 'Adresses de fonction'],
  ['keyFigures', 'Chiffres clés'],
  ['facebookUrl', 'Facebook'],
  ['instagramUrl', 'Instagram'],
  ['linkedinUrl', 'LinkedIn'],
  ['helloAssoOrganization', 'Organisation HelloAsso'],
  ['occupation', 'Métier'],
  ['careersForum', 'Suivi du forum des métiers'],
  ['level', 'Niveau'],
  ['guardian', 'Parent'],
  ['child', 'Enfant'],
]);

const BOOLEANS = new Map([
  ['true', 'Oui'],
  ['false', 'Non'],
]);

const ACTIVE = new Map([
  ['true', 'Actif'],
  ['false', 'Inactif'],
]);

/** How the values of each field read, where they are codes rather than text. */
export const VALUES_OF_FIELD = new Map([
  ['role', ROLES],
  // School and event types never share a value.
  ['type', new Map([...SCHOOL_TYPES, ...EVENT_TYPES])],
  ['visibility', new Map([['PUBLIC', 'Public'], ['INTERNAL', 'Interne']])],
  ['allDay', BOOLEANS],
  ['active', ACTIVE],
  ['function', FUNCTIONS],
  ['body', BODIES],
  ['displayConsent', BOOLEANS],
  ['permanent', new Map([['true', 'Permanente'], ['false', 'Temporaire']])],
]);

/** The French label, or the value itself when the API is ahead of this file. */
export function labelOf(labels: Map<string, string>, value: string): string {
  return labels.get(value) ?? value;
}

/** What a contact message is about, as the inbox filter names it. */
export const CONTACT_TOPICS = new Map([
  ['ACTION', 'Une action'],
  ['SCHOOL', 'Un établissement'],
  ['ASSOCIATION', 'L’association'],
  ['MEMBERSHIP', 'L’adhésion'],
  ['OTHER', 'Autre sujet'],
]);

/** The tabs of the inbox, as the address writes them. */
export const CONTACT_STATES = new Map([
  ['a-traiter', 'À traiter'],
  ['traites', 'Traités'],
]);
