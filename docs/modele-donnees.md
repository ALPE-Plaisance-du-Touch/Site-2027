# Modèle de données

Proposition du 29 novembre 2026, révisée le 30 novembre après relecture. Ce document décrit les données du site à sa mise en ligne : le contenu éditorial et la gestion de l'association dans un même schéma. Il ne fixe ni les noms techniques des tables ni les types exacts, qui relèvent de l'implémentation.

Sources : `site-actuel.md` et la structure réelle des pages du WordPress, `modele-donnees-existant.md` (base NocoDB), `regles-metier-workflows.md` et les décisions consignées dans `architecture.md`.

## Principes

1. **L'année scolaire est le pivot.** Cotisation, lien d'adhésion, mandats, élections et adhésions s'y rattachent. « Cette année » se calcule toujours à partir d'elle.
2. **Un seul référentiel.** Établissements, années scolaires et mandats servent à la fois au site public et à la gestion. Ils ne sont saisis qu'une fois.
3. **Ce qui se calcule ne se stocke pas.** Les colonnes calculées de NocoDB (adhérente cette année, parcours, participation, date de conservation) deviennent des valeurs calculées par le backend, pas des champs à tenir à jour.
4. **Minimisation.** Chaque donnée personnelle a une finalité et une durée de conservation, indiquées en fin de document.
5. **Le contenu riche est un arbre de blocs** (JSON Tiptap), jamais du HTML.
6. **Tout ce qui est écrit laisse une trace** dans le journal d'audit : qui, quoi, quand.

## Vue d'ensemble

```mermaid
erDiagram
    ANNEE_SCOLAIRE ||--o{ ADHESION : porte
    ANNEE_SCOLAIRE ||--o{ MANDAT : porte
    ANNEE_SCOLAIRE ||--o{ LISTE_ELECTORALE : porte
    ETABLISSEMENT ||--o{ ENFANT : accueille
    FAMILLE ||--o{ ENFANT : compte
    ETABLISSEMENT ||--o{ MANDAT : concerne
    ETABLISSEMENT ||--o{ LISTE_ELECTORALE : concerne
    ETABLISSEMENT }o--o{ ACTUALITE : illustre
    FAMILLE ||--o{ RESPONSABLE : regroupe
    FAMILLE ||--o{ ADHESION : souscrit
    RESPONSABLE ||--o{ MANDAT : exerce
    RESPONSABLE ||--o{ CANDIDAT : est
    RESPONSABLE |o--o| COMPTE : "se connecte par"
    LISTE_ELECTORALE ||--o{ CANDIDAT : compose
    NOTIFICATION_HELLOASSO }o--o{ ADHESION : concerne
    ACTION ||--o{ EVENEMENT : classe
    ACTION ||--o{ ACTUALITE : classe
    ACTION ||--o{ MESSAGE_CONTACT : recoit
    ACTION }o--o{ RESPONSABLE : "a pour membres"
    LIEU ||--o{ EVENEMENT : accueille
    MEDIA ||--o{ ACTUALITE : "image de"
```

## 1. Socle

### Compte

Une personne qui peut se connecter au site.

- e-mail (identifiant), nom affiché
- rôle enregistré : **lecteur**, **éditeur** ou **admin technique**. Lecteur par défaut, tout autre rôle attribué explicitement.
- lien facultatif vers un **responsable** (voir « Droits déduits »)
- origine : créé par un administrateur (bénévole), ou créé à la première connexion d'un parent dont l'e-mail est celui d'un responsable connu. Dans ce second cas, le lien vers le responsable est posé d'office.
- actif ou désactivé, date de dernière connexion

Les sessions, les liens magiques et les connexions Google sont gérés par la bibliothèque d'authentification.

### Droits déduits

Trois droits ne s'attribuent pas à la main : ils se déduisent des données de gestion, à travers le lien entre un compte et un responsable.

| Droit | Condition |
| --- | --- |
| **Adhérent** | Le compte est lié à un responsable dont la famille a la qualité d'adhérent (voir « Qualité d'adhérent ») |
| **Bureau** (années scolaires, personnes et mandats au lot 2, toute la gestion au lot 5) | Le compte est lié à un responsable qui porte un mandat du bureau en vigueur (voir « Mandat ») |
| **Trésorerie** (marquer un règlement comme reçu, suivre les adhésions) | Le compte est lié à un responsable qui porte un mandat de trésorier ou de trésorier adjoint sur l'année en cours |

Le lien compte ↔ responsable est posé par un admin technique, et un responsable n'a qu'un compte. Depuis le lot 5, il se fait aussi de lui-même, par l'e-mail, quand un parent connu se connecte pour la première fois : un lien de connexion part vers l'adresse de sa fiche si sa famille est encore conservée, et le compte, sans rôle d'administration, naît au premier clic. Toute autre adresse reçoit la même réponse, et aucun compte n'est créé. Une adresse saisie depuis « Ma famille » pour un parent qui ne s'est pas encore connecté reste « non vérifiée » jusqu'à sa première connexion : tant qu'elle l'est, la même adresse tenue par une autre famille passe avant elle, pour la connexion comme pour le rapprochement des adhésions HelloAsso. Une adresse posée par l'association ou par HelloAsso est vérifiée. Ce compte ouvre « Ma famille » et rien de l'administration. D'autres droits se déduisent de la même façon, sans nouveau rôle : depuis le lot 5, la tête de liste d'une liste de l'année ouvre cette liste, ses candidats et les messages sur son établissement, et les perd avec l'année ; plus tard, le responsable d'une action d'après l'action.

### Jeton d'API

Pour les clients non humains : workflows externes, agent chargé des reprises.

- libellé, propriétaire, date de création, date d'expiration (un an au plus), dernière utilisation (à la minute près), date de révocation
- **portée** : liste fermée des opérations autorisées
- seuls une empreinte et le début du jeton, qui sert à le reconnaître, sont stockés, jamais le jeton lui-même

### Journal d'audit

- date, auteur (compte ou jeton), action, objet concerné, résumé du changement
- en ajout seul : ni modification ni suppression par l'interface

## 2. Référentiel

### Année scolaire

- année civile de début (2026 pour « 2026-2027 »), unique et jamais modifiée ensuite
- montant de la cotisation
- identifiant de la campagne HelloAsso (`formSlug`), à partir duquel le lien d'adhésion public est construit

**Calculé** : le libellé (« 2026-2027 »), la date de début (1er septembre), la date de fin (31 août) et, d'après ces dates et l'heure de Paris, le statut (à venir, en cours, précédente, archivée). Deux années ne peuvent donc pas se chevaucher, et il n'y a ni champ à basculer ni tâche de rentrée à ne pas oublier, contrairement à la base actuelle.

### Établissement

Sert à la fiche publique, au rattachement des enfants, des mandats et des listes électorales.

- **nom court**, utilisé dans les menus et les listes (« Dissard-Françoise »), et **nom complet**, affiché en titre de la fiche (« Lycée Polyvalent Marie-Louise Dissard-Françoise »)
- adresse web (« slug »), commune, actif
- type : maternelle, élémentaire, **primaire** (une école qui réunit maternelle et élémentaire, comme La Rivière), collège, lycée. Une école primaire apparaît dans les listes filtrées sur « maternelle » comme dans celles filtrées sur « élémentaire ».
- établissement de rattachement : un collège pour une école, un lycée pour un collège, rien d'autre
- **libellé HelloAsso** : le texte exact de la réponse dans le formulaire d'adhésion, qui sert de clé de rapprochement. Séparé du nom affiché, pour qu'on puisse corriger l'un sans casser l'autre.
- fiche publique : photo, adresse postale, téléphone, e-mail, site web, nom de la direction, horaires, effectifs
- informations complémentaires en contenu riche (accueil périscolaire, réseau d'aide), présentes aujourd'hui sur une seule école

Un établissement auquel d'autres données se rattachent ne se supprime pas : il devient inactif.

**Calculé** : la tête de liste et les délégués affichés viennent des listes électorales de l'année en cours ; les dernières actualités viennent des actualités liées.

### Mandat

Une fonction exercée par une personne pour une année. Alimente la page « L'équipe » et les droits déduits.

- fonction (liste fermée reprise de la base actuelle : président, secrétaire et secrétaire adjoint, trésorier et trésorier adjoint, vice-présidences, délégués, webmaster, membre du CA…). Deux sortes de fonctions n'en font plus partie : les responsables d'une action (bourse, forum des métiers) se lisent sur l'action, et les têtes de liste sur la liste électorale (décidé le 8 décembre 2026).
- instance : bureau ou conseil d'administration
- responsable, année scolaire, établissement (pour une vice-présidence)
- adresse e-mail de fonction ; à défaut, celle que les réglages donnent à cette fonction
- **accord d'affichage public** du nom, par mandat. Sans accord, la fonction s'affiche sans nom, avec son adresse de fonction.
- **photo** facultative, une image de la médiathèque choisie par mandat : elle ne s'affiche qu'avec l'accord d'affichage, et la médiathèque la garde de la suppression tant que le mandat l'utilise (décidé le 11 décembre 2026). La reconduction ne la reprend pas.
- **par la personne elle-même** : dans « Mon compte », le titulaire donne ou retire son accord d'affichage, et envoie ou retire sa photo, sans validation du bureau ; un admin technique peut remplacer ou retirer la photo depuis « Comptes » (décidé le 27 décembre 2026). La photo envoyée est recadrée en carré, sans métadonnées, et vaut pour les mandats de l'année et ceux déjà saisis pour la suivante.
- ordre d'affichage, notes internes
- **fin anticipée** : un mandat peut s'arrêter avant la fin de l'année, tout de suite et jamais à une date future. Il reste dans l'archive, mais ne donne plus de droit et n'est plus affiché. La suppression ne sert qu'à corriger une erreur de saisie.

Un mandat est **en vigueur** pendant son année scolaire, tant qu'il n'a pas pris fin. Reconduire une année reprend les mandats qui n'ont pas pris fin et dont la personne existe encore, sans leur accord d'affichage ni leurs notes : l'accord se redemande chaque année.

## 3. Contenu éditorial

Tout contenu éditorial a un état (brouillon ou publié), une date de publication, un auteur et une date de dernière modification. L'auteur n'est pas affiché sur le site public : aujourd'hui, c'est une adresse e-mail qui apparaît sous les articles.

Décidé le 10 décembre 2026, pour les pages, les actions, les actualités et les événements :

- **Publication** : un contenu publié avec une date à venir est **programmé** ; il paraît à cette date. Repasser en brouillon efface la date.
- **Texte alternatif** : un contenu ne se publie pas tant qu'il montre une image sans texte alternatif dans la médiathèque, image de carte ou de partage comprise, sauf si le bloc image y est marqué décoratif. Un contenu publié reste soumis à cette règle à chaque enregistrement ; un brouillon, non.
- **Transcription** : un contenu ne se publie pas tant qu'il propose un enregistrement sonore sans transcription dans la médiathèque (décidé le 27 décembre 2026, critère 4.1 du RGAA).
- **Contenu riche** : JSON contrôlé par le serveur contre la liste fermée des blocs ; le Markdown est accepté et converti.
- **Journal** : une ligne par écriture, qui nomme les champs changés sans reprendre les textes.

### Média

- fichier, type, dimensions, poids
- **texte alternatif** (obligatoire pour publier une image informative), **transcription** (obligatoire pour publier un enregistrement sonore), légende, crédit
- téléversé par, le

Les images sont réencodées et leurs métadonnées retirées à l'arrivée.

Décidé le 10 décembre 2026 :

- **Fichiers acceptés** (liste élargie le 27 décembre 2026), reconnus à leur contenu et non à leur nom ; 10 Mo au plus :
  - images : JPEG, PNG, WebP, GIF, AVIF et TIFF ;
  - documents : PDF, Word, Excel et PowerPoint (`.docx`, `.xlsx`, `.pptx`), OpenDocument (`.odt`, `.ods`, `.odp`) ;
  - enregistrements sonores : MP3, M4A (AAC), Ogg (Vorbis ou Opus) et WAV.
- **Fichiers refusés avec leur raison** : photos HEIC, que la bibliothèque d'images ne sait pas lire (un iPhone les convertit de lui-même en JPEG à l'envoi), et documents qui contiennent des macros. Sont aussi refusés les SVG, qui peuvent contenir des programmes, les anciens formats de Microsoft Office (`.doc`, `.xls`, `.ppt`), dont le contenu se contrôle mal, et les vidéos.
- **Images** : l'orientation de la prise de vue est appliquée, puis toutes les métadonnées sont retirées (lieu, appareil, profil de couleur). Largeur ramenée à 2 400 px au plus, et copies WebP de 480, 960 et 1 600 px quand l'image est plus large. Une image GIF est gardée en PNG, sans son mouvement, qu'un visiteur ne pourrait pas arrêter ; une image AVIF devient WebP, une image TIFF devient JPEG.
- **Documents et enregistrements** : gardés tels quels. Leurs propriétés (auteur, logiciel) restent, l'écran le signale à l'envoi. Leur nom finit toujours par l'extension de leur format. Un document se télécharge, un enregistrement s'écoute dans la page.
- **Transcription** : champ propre aux enregistrements sonores, 20 000 caractères au plus.
- **Stockage** : dans la base, avec les copies, pour qu'une seule sauvegarde contienne tout. Un fichier ne change jamais : le remplacer, c'est en choisir un autre.
- **Accord des personnes reconnaissables** : une case par fichier.
- **Fichier utilisé** : chaque contenu note, à chaque enregistrement, les fichiers qu'il montre ou propose. Un fichier utilisé ne se supprime pas.
- **Accès** : chacun peut lire un fichier par son identifiant, que seul un contenu qui le montre révèle. La médiathèque elle-même est réservée aux éditeurs et aux admins techniques.

### Page

Les pages de fond : présentation, informations pratiques, pages légales.

- titre, adresse (unique parmi ses sœurs), page parente, ordre parmi ses sœurs, chapeau
- contenu riche, description pour les moteurs de recherche et le partage, image de partage

### Action

Bourse, forum des métiers, représentation des parents, commission cantine, actions éco-citoyennes : un type de données à part. Une action est à la fois une **page**, une **commission** et une **catégorie**.

- nom, adresse, résumé d'une phrase, image, ordre
- **page descriptive** en contenu riche, avec ses chiffres clés (valeur, libellé et sous-libellé facultatif ; quatre au plus) affichés en bandeau
- **membres de la commission** : des responsables, chacun avec son rôle dans l'action — **responsable** (un ou plusieurs), responsable adjoint ou membre. Ce rôle se saisit ici et nulle part ailleurs : la page « L'équipe » le lit sur l'action.
- **adresses de contact** : une ou plusieurs adresses e-mail, saisies séparées par des points-virgules
- **catégorie** : l'action sert de catégorie pour les actualités, les événements et le formulaire de contact

**Calculé** : prochains rendez-vous et dernières actualités de l'action.

Les membres d'une commission ne sont pas affichés publiquement par défaut ; l'accord d'affichage suit la même règle que pour les mandats.

### Actualité

- titre, adresse, chapeau, contenu riche, image à la une
- catégories : une ou plusieurs actions
- établissements concernés, un ou plusieurs

Actions et établissements remplacent les catégories du WordPress.

La liste du back-office compte les actualités par état (brouillon, programmée, publiée) dans les filtres en cours, et se cherche par action et par titre.

Les commentaires, ouverts aujourd'hui sans être utilisés, ne sont pas repris.

### Événement

Une seule notion pour l'agenda public et pour les réunions internes.

- titre, adresse, début, fin, journée entière ou non
- type : assemblée générale, réunion, forum des métiers, bourse, autre
- lieu, catégorie (une action, facultative), description en contenu riche, image
- **visibilité** : public (affiché dans l'agenda) ou interne (visible dans le back-office seulement)
- mention d'état facultative (« créneaux complets »), lien externe facultatif
- **présents** : les responsables ayant émargé. Jamais affichés publiquement.

  **En place** depuis le lot 5 : écran « Présences » du bureau, pour les événements internes de l'année ; la fiche d'une personne liste les réunions où elle est venue. Une fusion de doublons déplace ses présences.

**Calculé** : l'année scolaire, d'après la date. Un événement passé sort de lui-même de la liste « à venir ».

Décidé le 11 décembre 2026 :

- **Types** : assemblée générale, réunion, forum des métiers, bourse aux vêtements, autre.
- **Dates** : un événement d'une journée entière se saisit en jours (premier et dernier jour, le dernier facultatif) ; les autres en date et heure, la fin facultative. Une fin avant le début est refusée, une heure sur un événement d'une journée entière aussi.
- **À venir** : jusqu'à sa fin, ou jusqu'à son début s'il n'a pas de fin. Un événement d'une journée entière le reste jusqu'au soir de son dernier jour, heure de Paris.
- **Année scolaire** : celle de son début, heure de Paris : le 31 août à 23 h 30 appartient encore à l'année qui se termine.
- **Internes** : jamais montrés à un programme (jeton d'API, agent MCP), quelle que soit sa portée.
- **Lien externe** : en `https` seulement.

### Lieu

- nom, adresse. Réutilisable d'un événement à l'autre (« Espace Monestié »).

Un lieu où se tient un événement, même passé, ne se supprime pas.

### Redirection

- ancienne adresse, nouvelle adresse, permanente (301) ou temporaire (302)

Remplie lors de la reprise du WordPress, puis tenue par les admins techniques (écran « Redirections ») ; un programme l'écrit avec un jeton d'admin technique de portée `content:write`, jusqu'à 500 par appel, en une ligne du journal.

- **Ancienne adresse** : le chemin seul, sans le nom du site, la requête ni l'ancre, décodé, en minuscules, sans barre finale. `/LAssociation/Lequipe-ALPE/?utm=x` et `/lassociation/lequipe-alpe` sont la même adresse : une seule redirection par adresse.
- **Refusées** : l'accueil, `/connexion`, `/mon-compte` et `/ma-famille` (depuis le 27 décembre 2026 : la reprise du WordPress redirigeait `/mon-compte`, ce qui masquait la page « Mon compte »), et les adresses sous `/api`, `/_next` et `/admin`, qui doivent rester joignables quoi que contienne la liste.
- **Nouvelle adresse** : un chemin du site (sa requête est gardée), ou une adresse d'un autre site en `https` seulement.
- **Pas de chaîne** : une destination n'est jamais elle-même une ancienne adresse, et une ancienne adresse n'est la destination d'aucune autre redirection. Aucune boucle n'est donc possible ; pour déplacer une page déjà redirigée, on change la destination de la redirection existante.
- **Servie avant toute page** : une redirection l'emporte sur une page de même adresse. La requête de l'ancienne adresse est abandonnée. Le site relit la liste toutes les 5 minutes, ou aussitôt après une modification faite dans l'administration ; si l'API ne répond pas, la dernière liste connue continue de répondre.

### Message de contact

- nom, e-mail, message, date de réception
- **sujet** : une action, un établissement, ou un sujet général (l'association, l'adhésion, autre)
- état : à traiter, traité ; traité par

**Acheminement** :

| Sujet choisi | Destinataires | Copie |
| --- | --- | --- |
| Une action | Les adresses de contact de l'action | L'adresse de contact générale de l'association |
| Un établissement | Les adresses de contact de la liste ALPE de cet établissement pour l'année en cours | L'adresse de contact générale de l'association |
| Un sujet général | L'adresse de contact générale | — |
| Une action ou un établissement sans adresse de contact | L'adresse de contact générale | — |

L'adresse de contact générale est un réglage du site. Le message est enregistré avant d'être envoyé : si personne ne peut le recevoir (aucune adresse, envoi en échec), il attend dans la boîte de l'administration, qui le signale. La réponse va directement à l'expéditeur.

**Protection** : un champ caché que seuls les robots remplissent, un temps minimal de saisie de 3 secondes, 5 messages par adresse et 20 par visiteur toutes les 15 minutes. Un message refusé n'est ni enregistré ni envoyé.

**Traitement** : les éditeurs et les membres du bureau lisent les messages et les marquent traités ; le site retient qui et quand. Un message traité le reste. Conservation : 12 mois après traitement, purge avec les autres règles de conservation au lot 5.

### Réglages

Un seul enregistrement, modifié par un admin technique et journalisé champ par champ, sans les adresses :

- adresse de contact générale
- adresses de fonction, par fonction du bureau et des commissions, valables d'une année sur l'autre
- chiffres clés de l'association pour l'accueil (quatre au plus : valeur, libellé, précision facultative)
- liens Facebook, Instagram et LinkedIn, vers ces réseaux seulement
- organisation HelloAsso

Le site public en lit les chiffres clés et les réseaux, jamais les adresses : le formulaire de contact les remplace. Le lien d'invitation du groupe WhatsApp des adhérents s'y ajoutera avec l'espace « Ma famille ».

## 4. Gestion

### Famille

Un foyer, permanent d'une année à l'autre. Il porte ses responsables (parent 1, parent 2) et ses enfants.

- nom du foyer, notes internes

**En place** depuis le lot 5 : écran « Familles » de la gestion, ouvert au bureau et à la trésorerie de l'année (mandat de trésorier ou de trésorier adjoint en cours). Une famille se retrouve par son nom, ou le nom, l'adresse ou le téléphone d'un parent, quelle que soit l'écriture du numéro. Supprimer une famille efface ses enfants ; ses parents restent connus, sans famille, avec leurs mandats. Le journal nomme les champs modifiés, jamais leurs valeurs.

**Calculé** : nombre d'adhésions, première et dernière adhésion, qualité d'adhérent, parcours (nouvelle, réadhésion, retour, non réadhérente, ancienne), établissements fréquentés (d'après les enfants), date limite de conservation.

### Qualité d'adhérent

Elle se calcule à partir des adhésions de la famille et de la date du jour. Ces règles sont notées dès maintenant parce qu'elles déterminent le modèle, même si le parcours de renouvellement n'est pas encore conçu.

| Situation de la famille | Qualité |
| --- | --- |
| Adhésion sur l'année scolaire en cours | **Adhérente** |
| Adhésion prise par anticipation pour l'année suivante (possible à partir du 1er juillet) | **Adhérente** dès la prise d'adhésion, donc pendant l'été, même sans adhésion sur l'année qui se termine |
| Adhésion sur l'année précédente, pas encore sur l'année en cours, entre le 1er et le 30 septembre | **À renouveler** : elle garde ses accès d'adhérente pendant ce mois, le temps de réadhérer |
| Aucun des cas ci-dessus | Non adhérente |

Deux règles de calendrier en découlent :

- **À partir du 1er juillet**, on ne peut plus adhérer pour l'année en cours : seule l'adhésion pour l'année suivante est proposée.
- **Au 1er septembre**, les adhérents de l'année qui vient de finir passent « à renouveler » ; au 1er octobre, ceux qui n'ont pas réadhéré ne sont plus adhérents.

Une adhésion reste rattachée à une seule année scolaire : l'adhésion d'été n'est pas une adhésion à part, c'est l'adhésion de l'année suivante qui prend effet tout de suite.

**En place** depuis le lot 5, calculée à la lecture à l'heure de Paris, à partir des adhésions validées. La fiche de la famille l'affiche avec son parcours pour l'année des adhésions en cours ; l'écran « Relances » liste les familles adhérentes l'année précédente sans adhésion (même en attente) sur l'année en cours, « à renouveler » jusqu'au 30 septembre, « non réadhérentes » ensuite.

### Responsable

Un parent ou un contact d'une famille. La fiche existe dès le lot 2, avec prénom, nom et e-mail, pour porter les mandats ; le lot 5 y ajoute la famille et les autres champs.

- prénom, nom, e-mail
- téléphone, enregistré sous une forme normalisée unique (`+33612345678`), affiché par paires ; un numéro de moins de 9 chiffres est refusé. Aujourd'hui il est stocké tel que saisi et renormalisé à chaque comparaison.
- métier et suivi pour le forum des métiers (à contacter, contacté, intervient, ne souhaite pas)
- famille, et rang dans la famille : parent 1 ou parent 2. Deux responsables au plus par famille pour l'instant. Quand le parent 1 quitte la famille, le parent 2 prend sa place.
- date d'invitation au canal des adhérents, tenue par les workflows externes

**Reprise** (lot 6) : une personne sans famille, par exemple un titulaire de mandat, reçoit aussi son téléphone, son métier et son suivi du forum, d'un jeton portant `import:write` seulement (403 `import_only` sinon). Sans ce téléphone, les canaux ne la reconnaîtraient plus.

### Adhésion

Une adhésion d'une famille pour une année scolaire.

- famille, année scolaire, date
- **référence HelloAsso**, unique : la clé qui rend le traitement des notifications rejouable sans doublon
- statut : en attente, validée, remboursée, annulée
- mode de règlement : carte, chèque, espèces
- tarif choisi, montant de la cotisation, montant du don
- **règlement reçu** : oui ou non, date, et par qui il a été marqué. Pour un chèque ou des espèces, c'est ce geste de la trésorière qui valide l'adhésion.
- e-mail du payeur, conservé sur l'adhésion seulement
- origine : HelloAsso, reprise du WordPress, saisie manuelle
- commentaire interne

L'adhésion ne porte plus d'établissements : ils se lisent sur les enfants de la famille.

**Reprise** (lot 6) : un jeton portant `import:write` donne l'origine, la référence HelloAsso (409 si une autre adhésion la porte), le statut (annulée et remboursée comprises) et la date du règlement reçu, sans compte qui l'a marqué. Une adhésion reprise n'envoie aucun e-mail : sa double adhésion se voit au tableau de bord. Les années remontent à 1987, comme les années scolaires. Ces champs sont refusés à tout autre appelant (403 `import_only`).

**Calculé** : la double adhésion (plus d'une adhésion ni annulée ni remboursée pour la même famille et la même année), mise en avant dans le back-office et signalée par e-mail aux administrateurs.

**En place** depuis le lot 5 : écran « Adhésions de l'année » (validées, en attente, règlements à recevoir, doubles, établissements à traiter), saisie manuelle et fiche d'une adhésion, ouverts au bureau et à la trésorerie. Un chèque ou des espèces attendent en « en attente » jusqu'à ce qu'on marque le règlement reçu : l'adhésion est alors validée, avec la date et le compte qui l'a marqué. Une adhésion en attente ne fait pas encore une adhérente. Une double adhésion est signalée une seule fois, par un e-mail aux comptes administrateurs actifs qui ne nomme personne et renvoie à la fiche de la famille. Seule une adhésion saisie à la main se supprime ; les autres s'annulent ou se remboursent. Une famille qui a adhéré ne se supprime plus. Le journal nomme les champs modifiés, jamais leurs valeurs.

### Enfant

Rattaché à la famille. Aucune identité.

- famille
- rang : « enfant 1 », « enfant 2 »…
- établissement, ou **saisie libre** quand l'option « Autre » a été choisie, alors signalée dans le back-office
- niveau (de la petite section à la terminale), facultatif

Le rang se resserre quand un enfant est retiré : « enfant 3 » devient « enfant 2 ». Un établissement saisi à la main est signalé sur la fiche de la famille jusqu'à ce qu'il soit choisi dans la liste.

Au renouvellement de l'adhésion, le parcours proposera de faire avancer chaque enfant d'un niveau, de changer son établissement, ou de le retirer quand il quitte le lycée.

Tant que le formulaire d'adhésion actuel est en service, il ne demande qu'un établissement par type d'école : le site crée ou met à jour une ligne par réponse, sans niveau.

Les enfants décrivent la situation présente de la famille. L'historique année par année est conservé autrement, sous forme anonyme : voir « Archive annuelle ».

### Archive annuelle

Fin juin, avant l'ouverture des adhésions de l'année suivante, le site fige une **photographie anonymisée** de l'année scolaire qui s'achève. Elle sert aux statistiques et à la mémoire de l'association, et survit aux purges de conservation.

- année scolaire, date de génération
- des **décomptes**, jamais des personnes : familles adhérentes, par parcours (nouvelle, réadhésion, retour), par établissement, par type d'établissement et par niveau ; enfants par établissement et par niveau ; adhésions par mode de règlement ; total des cotisations et des dons
- aucun nom, aucune coordonnée, aucun identifiant de famille

Les années antérieures au site pourront être saisies dans le même format, à partir des données que l'association reconstituera.

Point de vigilance : un décompte très faible (une seule famille dans un établissement) peut suffire à reconnaître quelqu'un. Les décomptes inférieurs à **5** sont regroupés dans une ligne « autres » (décidé le 2 décembre 2026 ; 5 est le seuil le plus courant pour ce type de statistique, et il pourra être relevé).

**En place** depuis le lot 5, avec la liste de décomptes ci-dessus arrêtée telle quelle : les familles comptées sont celles dont l'adhésion de l'année est validée ; parcours, établissements, types et niveaux se lisent sur ces familles et leurs enfants. Générée par le site à partir du 25 juin à Paris, une fois par an ; le bureau peut la générer à nouveau depuis l'écran « Archive annuelle », et saisir une année d'avant le site, au même format, les décomptes sous 5 étant regroupés de la même façon. Une année générée n'est jamais remplacée par une saisie, ni l'inverse.

### Modification proposée

Règle décidée le 1er décembre 2026, pour faire confiance aux adhérents et alléger le travail des bénévoles :

- si l'e-mail du payeur est celui d'un parent déjà enregistré sur la fiche, les différences apportées par l'adhésion s'appliquent directement, comme si le parent les avait saisies depuis « Ma famille ». L'ancienne et la nouvelle valeur sont inscrites au journal d'audit ;
- sinon (famille rapprochée par un nom ou un téléphone), l'adhésion ne modifie aucun champ déjà rempli : chaque différence devient une proposition, à accepter ou refuser.

Dans les deux cas, un champ vide est rempli sans proposition.

Cette file ne concerne que les différences apportées par une notification d'adhésion. Un parent connecté modifie directement sa fiche et ses enfants depuis « Ma famille » : la modification s'applique tout de suite et laisse une trace dans le journal d'audit.

- responsable concerné, champ, valeur actuelle, valeur proposée
- adhésion d'origine
- état : à traiter, acceptée, refusée ; décidée par, le

**En place** depuis le lot 5 : écran « Modifications proposées », ouvert au bureau et à la trésorerie. Une différence porte sur le prénom, le nom, le téléphone ou le métier ; l'adresse e-mail d'un parent n'est jamais remplacée par une notification, seulement remplie quand elle est vide. Le nom d'une personne liée à un compte n'est jamais changé directement par une notification : la différence est proposée. Une même proposition n'est pas faite deux fois. Le journal nomme le champ, jamais ses valeurs (décision du 13 décembre 2026, qui remplace « l'ancienne et la nouvelle valeur » ci-dessus).

### Notification HelloAsso

L'archive de tout ce que HelloAsso envoie, traité ou non.

- date de réception, type d'événement, corps complet tel que reçu
- résultat : traitée, ignorée, en erreur, avec le message d'erreur
- adhésions concernées

Une notification en erreur peut être rejouée depuis le back-office. Purgée après 12 mois.

**En place** depuis le lot 5 : écran « HelloAsso », ouvert au bureau et à la trésorerie. L'adresse de notification porte un secret, créé par un admin technique et gardé haché ; une adresse sans le bon secret est refusée et rien n'est archivé. Le site répond aussitôt, puis traite, une notification à la fois. Le message de résultat est rédigé par le site et ne cite jamais la notification. Une erreur est signalée sur le tableau de bord et par un e-mail aux administrateurs actifs, qui ne donne que le lien vers la notification. La purge à 12 mois arrive avec les autres règles de conservation.

### Rapprochement HelloAsso

Le contrôle hebdomadaire des commandes de la campagne par l'API HelloAsso.

- date d'exécution, nombre de commandes comparées
- écarts trouvés et corrigés : commande absente, statut différent

**En place** depuis le lot 5 : chaque semaine, à partir du lundi 2 h à Paris, le site lit les commandes des campagnes de l'année en cours et de l'année d'adhésion par l'API HelloAsso (identifiants en variables d'environnement, organisation dans les réglages). Une commande absente ou d'un autre statut est appliquée par les règles des notifications ; un second passage ne trouve plus rien. L'exécution garde le nombre de commandes comparées et, pour chaque écart, son type, l'identifiant HelloAsso et l'adhésion : aucun nom ni adresse. Sans identifiants, le rapprochement est sauté et l'écran « HelloAsso » le dit.

### Doublon

Un groupe de fiches qui désignent probablement la même personne.

- fiches et familles concernées
- force (forte : même e-mail ou même téléphone ; faible : même nom seulement), critères de correspondance
- **fiche proposée à garder**, c'est-à-dire le sens de fusion
- décision : fusion automatique (cas forts), à valider, fusionner, ne pas fusionner
- résultat de la fusion, date

**En place** depuis le lot 5 : écran « Doublons », ouvert au bureau et à la trésorerie. Le site cherche chaque jour (et sur demande) : même adresse ou même téléphone avec des prénoms compatibles, ou même prénom et même nom ; deux prénoms différents sur une même adresse sont un couple, jamais un doublon. Un groupe fort d'un seul prénom est fusionné d'office ; les autres attendent une décision. La fiche gardée est d'abord celle qui a un compte, puis le plus de mandats, puis le plus de champs remplis, puis la plus ancienne ; la famille gardée, celle qui a adhéré cette année, puis le plus d'adhésions, puis la plus ancienne. La fusion complète les champs vides, déplace mandats, compte, modifications proposées, parents, enfants (sans doubler un enfant identique), adhésions et notes, en une seule transaction : un échec ne laisse rien à moitié fait. Elle est refusée, avec la raison sur le groupe, quand deux fiches ont un compte, quand la famille gardée aurait plus de deux parents, ou quand deux fiches du groupe ont déjà été jugées différentes. Une décision humaine passe par la fiche finale, calculée par le même code que la fusion et modifiable (personne, nom du foyer et notes) ; si une fiche a changé entre-temps, rien n'est fusionné et la fiche finale se relit. Le nom et l'adresse d'une personne liée à un compte ne s'y corrigent que par un admin technique (décidé le 27 décembre 2026). Des fiches écartées ne sont plus jamais reliées entre elles. Le journal nomme les fiches par leur identifiant. Les présences et les candidats suivront le même chemin quand ils existeront.

**Reprise** (lot 6) : `POST /api/duplicates/dismissed`, jeton `import:write` seulement, enregistre des fiches jugées différentes dans l'ancien outil (« Ne pas fusionner ») : un groupe écarté, décrit comme la détection le ferait (force, critères, familles), « nom seulement » quand elles ne partagent rien d'autre. La détection ne les relie plus jamais ; l'envoyer deux fois ne change rien.

### Liste électorale

Une liste ALPE par établissement et par année, avec le résultat de l'élection.

- établissement, année scolaire
- inscrits, votants, blancs ou nuls, sièges à pourvoir
- sièges obtenus : ALPE, FCPE, PEEP, autres
- participation saisie, quand inscrits et votants ne sont pas connus ; notes
- **publication sur le site**, réglée liste par liste : rien, la tête de liste seulement, ou la liste complète
- **format des noms publiés**, réglé liste par liste : « Prénom NOM », ou prénom et initiale du nom (« Camille M. »)
- **adresses de contact** de la liste : une ou plusieurs adresses e-mail, séparées par des points-virgules. Elles reçoivent les messages du formulaire de contact qui concernent l'établissement.

**Calculé** : exprimés, participation, nombre de candidats, candidats à relancer, titulaires manquants.

**En place** depuis le lot 5 : écran « Élections », ouvert au bureau pour toutes les listes et à la tête de liste de l'année pour la sienne. Le bureau crée la liste d'un établissement pour une année et en nomme la tête de liste : une tête de liste ajoute et modifie ses colistiers, jamais une autre tête de liste, puisque ce rôle ouvre les messages de l'établissement (depuis le lot 7) ; la liste règle ce que montre la page publique (personne, la tête de liste, ou la tête de liste et les élus titulaires et suppléants), le format des noms et ses adresses de contact. Les messages du formulaire sur un établissement vont aux adresses de sa liste de l'année, l'adresse générale en copie. La cotisation d'un candidat se lit sur la famille de la fiche liée : à jour si elle est adhérente, à relancer sinon, inconnue sans fiche ; les candidats à relancer figurent dans « Relances ». Le journal nomme les champs modifiés et le rang du candidat, jamais un nom.

### Candidat

- liste, prénom, nom
- rôle : tête de liste ou candidat ; résultat : non élu, titulaire, suppléant
- responsable lié, quand la personne est connue de la gestion ; notes

**Calculé** : cotisation à jour ou à relancer.

## 5. Données des canaux de messagerie

Le site les stocke pour remplacer la base actuelle dans les workflows externes, sans leur appliquer de règle ni leur offrir d'écran. Quatre notions, reprises de l'existant : **communauté**, **canal**, **demande** d'accès à un canal, **écart** entre les participants d'un canal et la population attendue.

Leurs champs sont ceux décrits dans `modele-donnees-existant.md`. L'API qui les expose est adaptée à ce modèle : elle n'imite pas celle de NocoDB, et les workflows seront ajustés en conséquence.

**En place** depuis le lot 5, sous `/api/channels`, ouverte aux jetons qui portent les portées `channels:read` et `channels:write`, dans les droits d'un admin technique, et sans écran. Communautés, canaux, demandes et écarts s'enregistrent par lots, par leur clé : l'identifiant de la messagerie pour une communauté ou un canal, le canal et le demandeur pour une demande, la clé du canal et du participant pour un écart ; deux envois identiques donnent les mêmes lignes. La population d'un numéro se lit pour l'année en cours : adhérents (famille adhérente, « à renouveler » compris), CA (un mandat, ou la tête d'une liste de l'année), bureau, têtes de liste ; la réponse ne donne que le numéro, la conformité, le motif, l'identifiant, le prénom et le nom de la fiche. Les notifications d'écart sont des données : le workflow écrit l'étape atteinte et le résultat de chaque message et de chaque retrait, le site n'en calcule aucune. Une fusion de doublons déplace demandes et écarts avec le reste. La conservation (12 mois) arrive avec les autres règles.

## Ce qui disparaît par rapport à l'existant

| Aujourd'hui | Demain |
| --- | --- |
| Statut de l'année scolaire, basculé à la main à la rentrée | Calculé d'après les dates |
| Colonnes calculées de NocoDB | Calculées par le backend à la demande |
| Lien direct adhésion ↔ établissements | Déduit des enfants de la famille |
| Colonnes « Conservation jusqu'au » | Règles de conservation appliquées par une tâche de purge |
| Catégories et étiquettes du WordPress | Les actions servent de catégories ; les établissements se rattachent à part |
| Sujets du formulaire de contact saisis en dur | Les actions, plus quelques sujets généraux |
| Équipe et élus saisis en dur dans des pages | Mandats et listes électorales |
| Commentaires d'articles | Supprimés |
| Comptes et foyers de l'espace adhérent du WordPress | Non repris : les familles viennent de la gestion |
| Tableur des adhésions | Supprimé |

## Conservation des données personnelles

| Donnée | Durée | Origine de la règle |
| --- | --- | --- |
| Famille, responsables, adhésions, enfants | 3 ans après la fin de la dernière année adhérée | Base actuelle |
| Responsable sans famille | 3 ans après la fin de la dernière année où il a eu un mandat, ou après sa création s'il n'en a jamais eu. Ses mandats restent, sans nom, notes ni adresse | Lot 2 |
| Candidat non rattaché à un responsable | 1 an après la fin de l'année de sa liste | Base actuelle |
| Demandes et écarts des canaux | 12 mois | Base actuelle |
| Archive des notifications HelloAsso | 12 mois après réception | Décision du 29 novembre 2026 |
| Messages de contact | 12 mois après traitement | Décision du 2 décembre 2026 |
| Présence aux événements | Avec la fiche du responsable | Validé le 30 novembre 2026 |
| Compte inactif | Désactivé après 2 ans sans connexion, supprimé un an plus tard | Validé le 30 novembre 2026 |
| Jeton d'API | 1 an après son expiration ou sa révocation, ou avec le compte de son propriétaire | Lot 1 |
| Photo envoyée depuis « Mon compte » ou « Comptes » | Jusqu'à son remplacement ou son retrait, au plus tard à la fin du mandat ou de son année. Une image choisie dans la médiathèque suit la médiathèque | Décision du 27 décembre 2026 |
| Nom de la direction d'un établissement | Jusqu'à son remplacement, ou avec la fiche de l'établissement. Finalité : dire aux parents à qui s'adresser | Lot 2 |
| Journal d'audit | 3 ans | Validé le 30 novembre 2026 |
| Résultats des élections, mandats (fonctions) | Sans limite : archive de l'association, sans donnée de contact | Validé |
| Archive annuelle anonymisée | Sans limite : ne contient aucune donnée personnelle | Décision du 30 novembre 2026 |
| Exécutions des tâches planifiées | 12 mois | Lot 5 |

Ces durées sont appliquées chaque jour par le site depuis le lot 5. Une famille part avec ses adhésions, ses enfants et ses parents, sauf un parent qui a encore un mandat ou mène une liste des trois dernières années : il reste, sans famille, jusqu'au terme de sa propre durée. Le journal d'audit compte, une ligne par sorte, ce qui a été supprimé.

## Validé le 30 novembre 2026

- Statut de l'année scolaire calculé d'après les dates.
- Droit « adhérent » déduit, selon les règles de « Qualité d'adhérent » ; la période « à renouveler » s'arrête le 1er octobre.
- Un seul type d'événement, public ou interne.
- Accord d'affichage du nom sur les mandats.
- Pas d'objet « édition » pour la bourse et le forum à ce stade.
- Durées de conservation proposées.
- Deux parents au plus par famille pour l'instant.
- Rôle de responsable d'une action saisi une seule fois, sur l'action.
- Messages de contact concernant un établissement acheminés aux adresses de sa liste ALPE.
- Archive annuelle anonymisée générée fin juin.
- Type « Primaire » conservé, pour une école qui réunit maternelle et élémentaire.
- Le lycée s'appelle « Lycée Polyvalent Marie-Louise Dissard-Françoise ». Le design system écrivait « Dissart » avec un t : corrigé dans sa version 1.2.

## Points encore ouverts

1. ~~Navigation~~ : décidé le 2 décembre 2026, le menu principal est fixé dans le code.
2. ~~Fiches à fusionner en type « Primaire »~~ : décidé le 2 décembre 2026, les deux fiches de La Rivière deviennent une seule fiche primaire, de même pour Marcel Pagnol. Elles ressortent dans les listes des maternelles comme dans celles des élémentaires.
3. **Archive annuelle** : le seuil de regroupement est fixé à 5. Reste à arrêter la liste exacte des décomptes à conserver.

## Source pour la reprise du WordPress

Le script `reprises/src/wordpress/` ne lit que ce qui est public, sans compte ni mot de passe : les pages, articles, catégories, étiquettes et fichiers par `wp/v2`, les événements et les lieux par `tribe/events/v1`, les adresses par les plans du site. L'API dédiée `/wp-json/cpt/v1/` exige un accès, mais la fiche publique de chaque établissement montre déjà ses coordonnées, sous des intitulés fixes : c'est elle qui est lue.

- **Établissements** : les 12 fiches deviennent 10 établissements. La Rivière et Marcel Pagnol réunissent leurs deux écoles ; les coordonnées de l'élémentaire l'emportent et le rapport demande de les vérifier.
- **Actions et pages** : la table `tables.ts` donne la destination de chacune. Une action sans texte sur le WordPress est créée avec son seul résumé.
- **Actualités et événements** : même dernière partie d'adresse et même date de publication. Un contenu dont une image n'a pas de texte alternatif reste un brouillon, et le rapport nomme l'image.
- **Fichiers** : seuls ceux qu'un contenu utilise sont copiés. Les fichiers absents de la médiathèque du WordPress, déjà introuvables sur le site actuel, sont signalés.
- **Redirections** : toutes les adresses des plans du site. Tant qu'un contenu est un brouillon, son ancienne adresse mène à sa liste par une redirection temporaire, qu'une nouvelle exécution rend définitive après sa publication. Les pages individuelles des élus (`/elu/…`) n'en ont pas : leur adresse est un nom, et la liste des redirections est publique.

Relevé de la répétition locale du 15 décembre 2026 : 10 établissements, 4 lieux, 5 actions, 3 pages, 105 actualités dont 24 en brouillon, 32 événements dont 20 en brouillon, 66 fichiers et 1 044 redirections. Les 230 adresses des plans du site aboutissent à une page qui répond.
