# Modèle de données de gestion existant (NocoDB)

Relevé du 28 novembre 2026. L'association gère déjà ses adhésions, ses mandats, ses élections et ses canaux WhatsApp dans une base NocoDB auto-hébergée, alimentée par des workflows n8n. Ce document en décrit la **structure seule** : aucune donnée, aucun identifiant d'instance, aucun jeton.

**Cette base est appelée à disparaître** : tout son contenu sera intégré au site, qui en deviendra la seule source. Ce document sert de référence pour cette reprise, faite d'un coup à la mise en ligne, et pour ce que le site peut afficher publiquement.

Les tables WhatsApp décrivent des données que des workflows n8n externes lisent et écrivent. Le site ne pilote pas WhatsApp lui-même : il doit seulement offrir par son API de quoi permettre à ces workflows de continuer à fonctionner.

## Contexte

- **Alimentation** : n8n reçoit les notifications HelloAsso (commande, paiement) et écrit les adhésions, les familles et les responsables. D'autres workflows synchronisent WhatsApp (canaux, demandes, écarts).
- **Années scolaires** : du 1er septembre au 31 août. Une seule est « En cours » et une seule « Précédente » ; tout ce qui est « de l'année » se calcule à partir de ce référentiel.
- **Lien d'adhésion** : il se construit à partir du `formSlug` HelloAsso de l'année en cours.
- **Durées de conservation** déjà définies : 3 ans après la fin de la dernière année adhérée pour les familles, 12 mois pour les demandes et écarts WhatsApp, 1 an pour un candidat non rattaché à une famille.

## Ce qui peut être public

Les tables CRM, WhatsApp et Délégués contiennent des données personnelles et ne doivent jamais être exposées. Conviennent a priori à un affichage public :

- les établissements ;
- les années scolaires (libellé, cotisation, lien d'adhésion) ;
- les événements (titre, date, type), sans la liste des présents ;
- les résultats agrégés des élections par liste ;
- les mandats en tant que fonctions, avec le nom seulement si la personne l'accepte.

## Notation

`mo` = plusieurs vers un, `om` = un vers plusieurs, `mm` = plusieurs à plusieurs. Les types et les formules sont ceux de NocoDB.


## CRM - Responsables
Parents / contacts d'une famille. Le métier sert à trouver des intervenants pour le forum des métiers.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Prénom : SingleLineText
- Nom : SingleLineText
- Email : Email
- Téléphone : PhoneNumber — Pour les groupes WhatsApp
- Métier : SingleLineText — Pour le forum des métiers
- Forum des métiers : SingleSelect [À contacter | Contacté | Intervient | Ne souhaite pas]
- Famille : LinkToAnotherRecord → CRM - Familles (mo)
- Événements : LinkToAnotherRecord → CRM - Événements (mm)
- Nom complet : Formula = TRIM(CONCAT({Prénom}, " ", UPPER({Nom})))
- Famille adhérente cette année : Lookup via Famille → CRM - Familles.Adhérente cette année — Nombre d'adhésions de la famille sur l'année scolaire En cours (0 = pas à jour).
- Mandats : LinkToAnotherRecord → CRM - Mandats (om)
- Candidatures : LinkToAnotherRecord → Élections - Délégués (om)
- Demandes WhatsApp : LinkToAnotherRecord → WhatsApp - Demandes (om)
- Écarts WhatsApp : LinkToAnotherRecord → WhatsApp - Écarts (om)
- Doublons : LinkToAnotherRecord → CRM - Doublons (mm)
- Doublons (fiche gardée) : LinkToAnotherRecord → CRM - Doublons (om)
- Invitation WhatsApp : DateTime — Date d'envoi de l'invitation WhatsApp au canal Adhérents (n8n). Vide = jamais invité.

## CRM - Événements
AG, réunions, forum des métiers… avec la liste des présents (remplace l'onglet Émargement).
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Titre : SingleLineText
- Date : Date
- Type : SingleSelect [AG | Réunion | Forum des métiers | Bourse | Autre]
- Année scolaire : LinkToAnotherRecord → Réf - Années scolaires (mo)
- Présents : LinkToAnotherRecord → CRM - Responsables (mm)

## Réf - Établissements
Référentiel des écoles, collèges et lycées. Le nom doit correspondre exactement à la réponse HelloAsso.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Nom : SingleLineText
- Type : SingleSelect [Maternelle | Élémentaire | Collège | Lycée | Primaire]
- Commune : SingleLineText
- Actif : Checkbox
- Adhésions : LinkToAnotherRecord → CRM - Adhésions (mm)
- Rattaché à : LinkToAnotherRecord → Réf - Établissements (mo)
- Écoles rattachées : LinkToAnotherRecord → Réf - Établissements (om)
- Mandats : LinkToAnotherRecord → CRM - Mandats (om)
- Listes : LinkToAnotherRecord → Élections - Listes (om)
- Communautés WhatsApp : LinkToAnotherRecord → WhatsApp - Communautés (om)

## Réf - Années scolaires
Années scolaires (1er septembre - 31 août). Une seule au statut En cours. HelloAsso formSlug = campagne d'adhésion de l'année.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Libellé : SingleLineText — Ex. 2026-2027
- Début : Date
- Fin : Date
- Statut : SingleSelect [À venir | En cours | Archivée | Précédente] — Une seule année En cours et une seule Précédente (l'année juste avant, pour les statistiques de réadhésion). Au 1er septembre : Précédente → Archivée, En cours → Précédente, À venir → En cours.
- HelloAsso formSlug : SingleLineText — Slug de la campagne d'adhésion HelloAsso, ex. adhesion-2026-2027
- Cotisation : Currency
- Adhésions : LinkToAnotherRecord → CRM - Adhésions (om)
- Événements : LinkToAnotherRecord → CRM - Événements (om)
- Mandats : LinkToAnotherRecord → CRM - Mandats (om)
- Listes : LinkToAnotherRecord → Élections - Listes (om)

## CRM - Adhésions
Une adhésion par famille et par année scolaire. Réf. HelloAsso = id de l'item d'adhésion (clé d'upsert).
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Réf. HelloAsso : SingleLineText
- Date : DateTime
- Statut : SingleSelect [Validée | En attente | Remboursée | Annulée]
- Mode de règlement : SingleSelect [CB | Chèque | Espèces]
- Tarif HelloAsso : SingleLineText
- Payé en ligne : Currency
- Don : Currency
- Chèque reçu : Checkbox
- Date réception chèque : Date
- Email payeur : Email
- Source : SingleSelect [HelloAsso | WordPress | Saisie manuelle]
- Commentaire : LongText
- Famille : LinkToAnotherRecord → CRM - Familles (mo)
- Année scolaire : LinkToAnotherRecord → Réf - Années scolaires (mo)
- Établissements : LinkToAnotherRecord → Réf - Établissements (mm)
- Statut année : Lookup via Année scolaire → Réf - Années scolaires.Statut
- Année en cours : Formula = IF({Statut année} == "En cours", 1, 0) — 1 si l'adhésion porte sur l'année scolaire au statut En cours
- Fin année : Lookup via Année scolaire → Réf - Années scolaires.Fin
- Fin adhésion : Formula = DATEADD({Fin année}, 0, 'day') — Date de fin de l'année scolaire de cette adhésion
- Année précédente : Formula = IF({Statut année} == "Précédente", 1, 0) — 1 si l'adhésion porte sur l'année scolaire au statut Précédente

## CRM - Familles
Foyers adhérents, permanents d'une année scolaire à l'autre.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Nom du foyer : SingleLineText
- Notes : LongText
- Responsables : LinkToAnotherRecord → CRM - Responsables (om)
- Adhésions : LinkToAnotherRecord → CRM - Adhésions (om)
- Nb adhésions : Rollup via Adhésions → CRM - Adhésions.Id (countAll)
- Première adhésion : Rollup via Adhésions → CRM - Adhésions.Date (min)
- Dernière adhésion : Rollup via Adhésions → CRM - Adhésions.Date (max)
- Conservation jusqu'au : Formula = DATEADD({Fin dernière année}, 3, 'year') — RGPD : 3 ans après la fin de la dernière année scolaire adhérée. Au-delà, la famille et ses responsables sont à supprimer.
- Adhérente cette année : Rollup via Adhésions → CRM - Adhésions.Année en cours (sum) — Nombre d'adhésions sur l'année scolaire En cours (0 = pas encore ré-adhéré)
- Fin dernière année : Rollup via Adhésions → CRM - Adhésions.Fin adhésion (max) — Date de fin de la dernière année scolaire adhérée
- Doublons : LinkToAnotherRecord → CRM - Doublons (mm)
- Adhérente l'an dernier : Rollup via Adhésions → CRM - Adhésions.Année précédente (sum) — Nombre d'adhésions sur l'année scolaire au statut Précédente.
- Parcours : Formula = IF({Adhérente cette année} > 0, IF({Adhérente l'an dernier} > 0, "Réadhésion", IF({Nb adhésions} == {Adhérente cette année}, "Nouvelle", "Retour")), IF({Adhérente l'an dernier} > 0, "Non réadhérente", "Ancienne")) — Nouvelle : première adhésion cette année. Réadhésion : adhérente l'an dernier et cette année. Retour : adhérente cette année après une interruption. Non réadhérente : adhérente l'an dernier, pas encore cette année. Ancienne : dernière adhésion il y a 2 ans ou plus.

## CRM - Mandats
Fonctions au Bureau et au CA, une ligne par fonction et par année scolaire (désignées en AG). Sert aussi à vérifier la population des canaux WhatsApp Bureau, CA et têtes de liste.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Fonction : SingleSelect [Président | Secrétaire | Trésorier | Vice-président lycée | Vice-président collège | Vice-président école | Tête de liste | Trésorier adjoint | Webmaster | Délégué communication | Responsable Bourse | Responsable adjoint Bourse | Responsable Forum des métiers | Responsable adjoint Forum des métiers | Délégué commission technique | Délégué commission menu | Membre du CA]
- Instance : SingleSelect [Bureau | CA] — Bureau : fonctions du bureau (ses membres sont aussi au CA). CA : autres fonctions du conseil d'administration.
- Email de fonction : Email — Adresse de l'association attachée à la fonction (Google Workspace), pas l'adresse personnelle.
- Notes : LongText
- Responsable : LinkToAnotherRecord → CRM - Responsables (mo)
- Année scolaire : LinkToAnotherRecord → Réf - Années scolaires (mo)
- Établissement : LinkToAnotherRecord → Réf - Établissements (mo)
- Nom : Lookup via Responsable → CRM - Responsables.Nom complet
- Statut année : Lookup via Année scolaire → Réf - Années scolaires.Statut
- Famille adhérente cette année : Lookup via Responsable → CRM - Responsables.Famille adhérente cette année
- Libellé : Formula = CONCAT({Fonction}, " – ", {Nom})

## Élections - Listes
Listes ALPE aux élections des représentants de parents d'élèves : une par établissement et par année scolaire, avec les résultats de l'élection.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Inscrits : Number
- Votants : Number
- Blancs ou nuls : Number
- Sièges à pourvoir : Number
- Sièges ALPE : Number
- Sièges FCPE : Number
- Sièges PEEP : Number
- Sièges autres : Number
- Notes : LongText
- Établissement : LinkToAnotherRecord → Réf - Établissements (mo)
- Année scolaire : LinkToAnotherRecord → Réf - Années scolaires (mo)
- Nom établissement : Lookup via Établissement → Réf - Établissements.Nom
- Libellé année : Lookup via Année scolaire → Réf - Années scolaires.Libellé
- Fin année : Lookup via Année scolaire → Réf - Années scolaires.Fin
- Exprimés : Formula = IF({Votants}, {Votants} - IF({Blancs ou nuls}, {Blancs ou nuls}, 0), BLANK())
- Participation (%) : Formula = IF(AND({Votants}, {Inscrits}), ROUND({Votants} * 100 / {Inscrits}, 2), {Participation saisie (%)})
- Participation saisie (%) : Decimal — À remplir seulement quand inscrits / votants ne sont pas connus.
- Titre : Formula = CONCAT({Libellé année}, " – ", {Nom établissement})
- Délégués : LinkToAnotherRecord → Élections - Délégués (om)
- Candidats : Rollup via Délégués → Élections - Délégués.Id (countAll)
- Candidats à relancer : Rollup via Délégués → Élections - Délégués.À relancer (sum)
- Titulaires saisis : Rollup via Délégués → Élections - Délégués.Est titulaire (sum)
- Titulaires manquants : Formula = IF({Sièges ALPE}, {Sièges ALPE} - {Titulaires saisis}, BLANK()) — Sièges ALPE moins les élus titulaires saisis dans Délégués.

## Élections - Délégués
Candidats sur une liste ALPE (toute la liste), avec leur rôle et le résultat (élu titulaire / suppléant). L'adhésion est obligatoire pour être sur la liste : la colonne Cotisation indique qui relancer. Chaque tête de liste gère ses colistiers.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Prénom : SingleLineText
- Nom : SingleLineText
- Rôle : SingleSelect [Tête de liste | Candidat]
- Élu : SingleSelect [Non | Titulaire | Suppléant]
- Notes : LongText
- Liste : LinkToAnotherRecord → Élections - Listes (mo)
- Responsable : LinkToAnotherRecord → CRM - Responsables (mo)
- Responsable (nom) : Lookup via Responsable → CRM - Responsables.Nom complet
- Famille adhérente cette année : Lookup via Responsable → CRM - Responsables.Famille adhérente cette année
- Fin année liste : Lookup via Liste → Élections - Listes.Fin année
- Nom complet : Formula = TRIM(CONCAT({Prénom}, " ", UPPER({Nom})))
- Cotisation : Formula = IF(ISBLANK({Responsable (nom)}), "À relancer (absent du CRM)", IF({Famille adhérente cette année} > 0, "À jour", "À relancer (pas de cotisation)")) — À jour : famille adhérente sur l'année scolaire En cours. À relancer : pas de cotisation cette année, ou personne absente du CRM (pas de Responsable lié).
- À relancer : Formula = IF({Cotisation} == "À jour", 0, 1) — 1 si la cotisation n'est pas à jour (pour les compteurs de la liste).
- Est titulaire : Formula = IF({Élu} == "Titulaire", 1, 0)
- Conservation jusqu'au : Formula = IF(ISBLANK({Responsable (nom)}), DATEADD({Fin année liste}, 1, 'year'), BLANK()) — RGPD : candidat non rattaché au CRM, à supprimer 1 an après la fin de l'année scolaire de sa liste. Vide si rattaché (la règle du CRM s'applique).

## WhatsApp - Communautés
Communautés WhatsApp suivies par le bot : celle de l'association et, à terme, celles des établissements. Le numéro du bot doit en être admin.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Nom : SingleLineText
- Actif : Checkbox — Le bot synchronise ses canaux et traite les demandes selon les règles des canaux.
- JID WhatsApp : SingleLineText — Identifiant technique de la communauté (ne pas modifier).
- Notes : LongText
- Établissement : LinkToAnotherRecord → Réf - Établissements (mo)
- Canaux : LinkToAnotherRecord → WhatsApp - Canaux (om)

## WhatsApp - Demandes
Demandes pour rejoindre un canal WhatsApp à approbation, enregistrées par n8n. Les admins peuvent décider ici des demandes à traiter. RGPD : supprimées 12 mois après leur traitement.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Téléphone : PhoneNumber — Numéro du demandeur (fourni par WhatsApp).
- Date demande : DateTime
- Statut : SingleSelect [À traiter | Traitée | Retirée]
- Décision : SingleSelect [Acceptée | Refusée] — Remplie par le bot, ou par un admin sur une demande à traiter (le bot l'applique alors dans WhatsApp).
- Décidée par : SingleSelect [Bot | Admin]
- Date décision : DateTime
- Conforme : Checkbox — La personne correspondait à la Population attendue du canal au moment de la vérification.
- Motif : LongText
- Redemande après refus : Checkbox — Cette personne avait déjà été refusée sur ce canal : jamais de nouveau refus automatique.
- Demandes précédentes : Number — Nombre de demandes antérieures de cette personne pour ce canal.
- Identifiant WhatsApp : SingleLineText — Identifiant technique (@lid) du demandeur.
- Canal : LinkToAnotherRecord → WhatsApp - Canaux (mo)
- Responsable : LinkToAnotherRecord → CRM - Responsables (mo)
- Conservation jusqu'au : Formula = IF({Date décision}, DATEADD({Date décision}, 12, 'month'), DATEADD({Date demande}, 12, 'month')) — RGPD : 12 mois après la décision (ou la demande si elle n'a jamais été décidée).

## WhatsApp - Canaux
Canaux des communautés WhatsApp. Population attendue, Traitement des demandes, Contrôle des membres et Notes se pilotent ici ; les autres colonnes sont synchronisées depuis WhatsApp par n8n.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Nom : SingleLineText — Nom du canal dans WhatsApp (synchronisé).
- Traitement des demandes : SingleSelect [Libre | Manuelle | Accepter si conforme | Accepter ou refuser] — Ce que fait le bot quand quelqu'un demande à rejoindre le canal. Libre : rien (pas d'approbation). Manuelle : rien, les admins décident (dans WhatsApp ou dans WhatsApp - Demandes). Accepter si conforme : accepte si la personne correspond à la Population attendue, sinon laisse en attente et alerte Slack. Accepter ou refuser : accepte si conforme, refuse sinon (une redemande après refus n'est jamais refusée automatiquement).
- Contrôle des membres : Checkbox — Inclure le canal dans le rapport des participants qui ne correspondent pas (ou plus) à la Population attendue.
- Notes : LongText
- Type : SingleSelect [Communauté | Annonces | Canal] — Synchronisé.
- Approbation requise : Checkbox — Réglage WhatsApp « Approuver les nouveaux membres » (synchronisé).
- Participants : Number — Synchronisé.
- Demandes en attente : Number — Synchronisé.
- Dernière synchro : DateTime
- JID WhatsApp : SingleLineText — Identifiant technique du groupe (clé de synchronisation, ne pas modifier).
- Communauté : LinkToAnotherRecord → WhatsApp - Communautés (mo)
- Population attendue : SingleSelect [Tous | Adhérents | CA | Bureau | Têtes de liste] — Qui devrait être dans ce canal, pour l'année scolaire en cours. Adhérents : responsables d'une famille adhérente. CA : toute personne avec un mandat (CRM - Mandats). Bureau : mandats de l'instance Bureau. Têtes de liste : mandats Tête de liste.
- Demandes : LinkToAnotherRecord → WhatsApp - Demandes (om)
- Écarts : LinkToAnotherRecord → WhatsApp - Écarts (om)
- Participants adhérents : Number — Participants dont la famille est adhérente cette année (téléphone retrouvé dans le CRM). Mis à jour par le contrôle des canaux.

## WhatsApp - Écarts
Participants d'un canal WhatsApp qui ne correspondent pas à sa Population attendue (adhésion de l'année en cours ou mandat). Une ligne par personne et par canal, mise à jour par n8n à chaque contrôle ; le Statut se pilote ici. RGPD : supprimée 12 mois après la dernière détection.
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Téléphone : PhoneNumber
- Nom WhatsApp : SingleLineText — Nom affiché dans WhatsApp (peut être vide).
- Motif : SingleSelect [Inconnu du CRM | Famille non adhérente | Pas de mandat (CA) | Pas au Bureau | Pas tête de liste]
- Statut : SingleSelect [À traiter | Relancé | Toléré | Retiré | Régularisé] — À traiter : nouvel écart. Relancé : on a demandé à la personne de régulariser. Toléré : exception assumée (n'est plus signalé). Retiré : sorti du canal. Régularisé : est devenu conforme (posé automatiquement au contrôle suivant).
- Admin du canal : Checkbox — La personne est admin du canal.
- Toujours présent : Checkbox — Présent dans le canal lors du dernier contrôle.
- Première détection : DateTime
- Dernière détection : DateTime
- Notes : LongText
- Identifiant WhatsApp : SingleLineText — Identifiant technique (@lid) du participant.
- Clé : SingleLineText — JID du canal + identifiant du participant (clé de mise à jour, ne pas modifier).
- Canal : LinkToAnotherRecord → WhatsApp - Canaux (mo)
- Responsable : LinkToAnotherRecord → CRM - Responsables (mo)
- Conservation jusqu'au : Formula = DATEADD({Dernière détection}, 12, 'month') — RGPD : 12 mois après la dernière détection.
- Notifications : Number — Nombre de messages d'écart envoyés à la personne (0 à 4). Mis à jour par le workflow de notification, ne pas modifier.
- Dernière notification : DateTime — Date du dernier message d'écart envoyé.
- Notifier : Checkbox — À cocher pour envoyer la notification manuelle suivante (1 ou 2). Envoi dans les 15 minutes, puis la case est décochée.
- Prochaine étape : Formula = IF(OR({Statut} == "Régularisé", {Statut} == "Toléré", {Statut} == "Retiré"), "", IF(OR({Admin du canal}, AND({Motif} != "Inconnu du CRM", {Motif} != "Famille non adhérente")), "À la main", IF(OR(ISBLANK({Notifications}), {Notifications} == 0), "Notification 1 (manuelle)", IF({Notifications} == 1, "Notification 2 (manuelle)", IF({Notifications} == 2, CONCAT("Rappel 48h le ", DATETIME_FORMAT(DATEADD({Dernière notification}, 5, 'day'), 'DD/MM')), IF({Notifications} == 3, CONCAT("Exclusion le ", DATETIME_FORMAT(DATEADD({Dernière notification}, 2, 'day'), 'DD/MM')), "Exclu")))))) — Étape suivante du processus de notification (uniquement pour les écarts d'adhésion, hors admins).

## CRM - Doublons
Groupes de fiches qui désignent probablement la même personne, repérés par n8n (même email ou téléphone avec un prénom compatible, ou même prénom + nom). La colonne Décision se pilote ici ; le workflow de fusion traite les lignes « Fusionner ».
- Id : ID
- CreatedAt : CreatedTime
- UpdatedAt : LastModifiedTime
- Groupe : SingleLineText — Identifiants des fiches du groupe (clé technique, ne pas modifier).
- Décision : SingleSelect [À valider | Fusionner | Ne pas fusionner] — Fusionner : le workflow fusionne les fiches (et les familles si elles sont différentes). Ne pas fusionner : ce sont des personnes différentes, le groupe ne sera plus proposé.
- Type : SingleSelect [Même famille | Familles différentes]
- Force : SingleSelect [Forte | Nom seul] — Forte : même email ou même téléphone (prénoms compatibles). Nom seul : même prénom et nom uniquement, homonymes possibles.
- Correspondance : MultiSelect [Email | Téléphone | Nom]
- Statut : SingleSelect [À traiter | Fusionné | Erreur]
- Détecté le : DateTime
- Fusionné le : DateTime
- Résultat : LongText — Compte rendu de la fusion (fiche et famille gardées, liens déplacés).
- Notes : LongText
- Fiches : LinkToAnotherRecord → CRM - Responsables (mm)
- Familles : LinkToAnotherRecord → CRM - Familles (mm)
- Fiche à garder : LinkToAnotherRecord → CRM - Responsables (mo)

## Correspondances de la reprise

Ce que `pnpm --dir reprises nocodb` fait de chaque table, après la reprise du WordPress qui crée les établissements. La reprise ne lit NocoDB qu'avec des requêtes `GET`, s'arrête avant d'écrire si une table ou une colonne utilisée manque, et n'affiche que des comptes et des identifiants de ligne. Une seconde exécution ne change rien. Les lignes que les durées de conservation du site supprimeraient ne sont pas reprises.

| Table | Destination | Laissé de côté, ou signalé |
| --- | --- | --- |
| Réf - Années scolaires | Année scolaire : cotisation en centimes, formulaire HelloAsso. Le statut et les dates se calculent | Un `formSlug` illisible |
| Réf - Établissements | Libellé HelloAsso et rattachement des établissements existants, reconnus à leur nom. Aucun n'est créé | Un établissement absent du site : ses enfants gardent son nom en toutes lettres. Un second nom pour le même établissement |
| CRM - Familles | Famille : nom, notes | Dernière année adhérée terminée depuis plus de 3 ans, ou jamais adhérente et créée depuis plus de 3 ans |
| CRM - Responsables | Les deux premiers parents d'une famille gardée ; un troisième, ou une personne sans famille, devient une personne seule. Coordonnées, métier, forum des métiers, date d'invitation WhatsApp | Parents d'une famille non reprise, sauf mandat ou candidature de moins de 3 ans. Adresse ou téléphone illisible : la personne est reprise sans. Nom ou prénom manquant : un tiret |
| CRM - Adhésions | Adhésion : statut, origine, référence HelloAsso, montants, payeur, commentaire, date de réception. Un enfant par établissement de la dernière adhésion, sans niveau | Sans famille ou sans année. Une référence HelloAsso déjà sur le site n'est pas réécrite |
| CRM - Mandats | Mandat, sans accord d'affichage du nom : il reste à demander | « Tête de liste » se lit dans les listes. « Responsable (adjoint) Bourse » et « Forum des métiers » : à saisir dans les contacts de l'action. Instance absente : CA |
| Élections - Listes | Liste et résultats, toutes années | Établissement absent du site. Deux listes pour un même établissement du site : la seconde n'apporte que ses candidats |
| Élections - Délégués | Candidat : rôle, résultat, personne liée | Non rattaché à une personne reprise et liste terminée depuis plus d'un an |
| CRM - Événements | Événement interne d'une journée, publié, avec ses présents | Sans date. Présents non repris : leur nombre est signalé |
| CRM - Doublons | Les groupes « Ne pas fusionner » : fiches jamais fusionnées ni proposées | Les autres, que la détection du site retrouve |
| WhatsApp - Communautés | Communauté et son état | Sans identifiant WhatsApp |
| WhatsApp - Canaux | Canal, compteurs, population, traitement des demandes, contrôle | Sans identifiant WhatsApp |
| WhatsApp - Demandes | La dernière demande de chaque personne sur chaque canal | Les demandes précédentes, dont le nombre est gardé. Plus de 12 mois après la décision, ou la demande |
| WhatsApp - Écarts | Écart : première et dernière détection, état, notifications | Plus de 12 mois après la dernière détection |

Les colonnes calculées (lookup, rollup, formules) ne sont pas lues : le site les recalcule.
