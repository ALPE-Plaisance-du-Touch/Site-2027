# Règles métier des workflows n8n existants

Relevé du 29 novembre 2026. Ce document extrait les règles métier contenues dans les huit workflows n8n qui alimentent aujourd'hui la base NocoDB de l'association (adhésions HelloAsso, doublons, canaux WhatsApp). C'est une source de spécification pour le nouveau backend : il décrit ce que font les workflows, pas ce qu'ils devraient faire.

Méthode : lecture de la définition des workflows uniquement (aucune exécution lue ni lancée). Aucun secret, identifiant d'instance, chemin de webhook, identifiant de canal ni donnée personnelle n'est reproduit. Les noms de tables et de champs sont ceux de `docs/modele-donnees-existant.md`. Le service qui pilote WhatsApp est appelé « le service de messagerie ».

Normalisations communes à plusieurs workflows (citées ensuite par leur nom) :

- **`norm`** : conversion en texte et suppression des espaces de début et de fin. `null` devient une chaîne vide.
- **`low`** : `norm` puis passage en minuscules.
- **`fold`** : `low` puis suppression des accents (décomposition NFD).
- **Clé de téléphone** : on ne garde que les chiffres et `+` ; on retire un `+` initial, puis un `00` initial ; un numéro de 10 chiffres commençant par `0` devient `33` + les 9 chiffres suivants ; le résultat n'est retenu que s'il compte au moins 9 chiffres, sinon le numéro est considéré comme absent. Dans les workflows WhatsApp, tout ce qui suit un `@` est retiré avant ce traitement.

---

## 1. ALPE - Notif API HelloAsso v2026-2027

### Déclenchement

Webhook HTTP appelé par HelloAsso à chaque notification. Workflow actif, 8 nœuds. Pas de planification.

### Contrat du webhook

| Élément | Comportement constaté |
|---|---|
| Méthode | `POST` uniquement. |
| Chemin | Un chemin fixe, lisible, sans jeton ni partie aléatoire. Il porte encore le millésime de la saison précédente alors que le workflow traite 2026-2027 : il n'a pas été changé au changement de saison. |
| Authentification | **Aucune.** Pas d'en-tête attendu, pas de signature vérifiée, pas de secret, pas de filtre d'adresse IP. Quiconque connaît l'URL peut créer des adhésions. |
| Corps attendu | JSON. Seuls `eventType` et `data` sont lus à la racine. Le champ `metadata` éventuel de HelloAsso n'est pas lu. |
| Réponse | Immédiate, **avant** tout traitement : code 200 et corps JSON `{"message":"Workflow got started."}` (réponse par défaut de la plateforme). |
| Résultat du traitement | Jamais communiqué à HelloAsso : une erreur de traitement ne change pas la réponse, donc HelloAsso ne rejoue pas une notification mal traitée. |
| `eventType` reconnus | `Order`, `Payment`, `Form`. Comparaison stricte, sensible à la casse. |
| `eventType` inconnu ou absent | Réponse 200 quand même, puis message Slack contenant la notification complète (voir Effets de bord). Rien n'est écrit en base. |
| `Form` | Reconnu et ignoré volontairement (aucune action). |
| Livraisons en double | Pas de déduplication au niveau du webhook. L'écriture en base est idempotente grâce à `Réf. HelloAsso` ; le tableur et Slack ne le sont pas (ligne et message en double). |
| Filtre par formulaire | Aucun à l'entrée : toute commande de n'importe quel formulaire HelloAsso de l'association suit la branche `Order`. |

Champs de la notification effectivement lus (tableur et sous-workflow confondus) :

- `eventType`
- `data.date`, `data.formSlug`, `data.state` (pour `Payment`)
- `data.payer.email`
- `data.items[]` : `id`, `type` (`Membership`, `Donation`), `state`, `name`, `amount` (en centimes), `user.firstName`, `user.lastName`, `customFields[]` (`name`, `answer`), `options[].customFields[]` (`name`, `answer`)
- `data.payments[0].paymentMeans` (tableur seulement)
- `data.order.formSlug` (lu uniquement pour une statistique, sans effet)

Questions du formulaire HelloAsso lues, par leur libellé exact :

- sur l'adhésion : `Numéro de téléphone (pour les groupes WhatsApp)` (repli sur `Numéro de téléphone` côté base), `Métier (pour le forum des métiers)`, `Enfant(s) en maternelle ?`, `Enfant(s) en élémentaire ?`, `Enfant(s) au collège ?`, `Enfant(s) au lycée ?`, `Mode de règlement` (côté base seulement) ;
- sur l'option « second parent » : `Prénom du parent`, `Nom du parent`, `Email du parent`, `Numéro de téléphone (pour les groupes WhatsApp)`, `Métier (pour le forum des métiers)`.

Tout changement de libellé dans le formulaire HelloAsso casse silencieusement la correspondance (le champ arrive vide).

### Règles

1. Aiguillage sur `eventType` :
   - `Payment` : appel du sous-workflow « Enregistrer adhésion NocoDB » (workflow 2), rien d'autre.
   - `Order` : deux branches indépendantes, l'ajout d'une ligne dans le tableur puis un message Slack d'une part, l'appel du sous-workflow d'autre part. L'échec de l'une n'empêche pas l'autre.
   - `Form` : rien.
   - autre : alerte Slack.
2. Le sous-workflow est appelé une fois, en attendant sa fin. S'il échoue, l'erreur est interceptée et envoyée sur Slack ; le workflow ne s'arrête pas en erreur.
3. Les compteurs renvoyés par le sous-workflow (établissements inconnus, famille déjà adhérente, références inconnues) ne sont lus par personne.

### Effets de bord

Chacun est à reproduire ou à abandonner consciemment.

| Effet | Quand | Contenu |
|---|---|---|
| Ligne ajoutée dans un tableur Google « Adhésions » de la saison | Chaque `Order` | Voir ci-dessous. Ajout pur, sans clé : un rejeu crée une ligne en double. Jusqu'à 3 tentatives espacées de 5 s. Le compte Google utilisé est un compte personnel, pas un compte de l'association. |
| Message Slack « Nouvelle adhésion ALPE » | Après l'ajout de la ligne | Prénom et nom de l'adhérent, référence, lien vers le tableur et lien vers la base. |
| Message Slack « Notification HelloAsso inconnue » | `eventType` non reconnu | **La notification entière en JSON**, plus un lien vers l'exécution. Des données personnelles peuvent donc partir dans Slack. |
| Message Slack « non enregistrée dans NocoDB » | Erreur du sous-workflow | Texte de l'erreur et lien vers l'exécution. |
| Écritures en base | `Order` et `Payment` | Voir workflow 2. |

Aucun e-mail n'est envoyé, aucun appel à WordPress n'est fait. Les trois messages Slack vont dans le même canal.

Colonnes du tableur (toutes tirées du **premier** article `data.items[0]` et de sa **première** option `options[0]`) : `Référence commande` (= `items[0].id`, c'est-à-dire l'identifiant de l'article, pas celui de la commande), `Prénom adhérent`, `Nom adhérent`, `Date de la commande` (`data.date` convertie en heure de Paris, format `dd/MM/yyyy HH:mm`), `Statut de la commande` (`Validé` si `items[0].state` vaut `Processed`, sinon `En attente`), `Moyen de paiement` (`payments[0].paymentMeans`), `Tarif` (`items[0].name`), `Email adhérent` (`payer.email`), `Numéro de téléphone (adhérent)`, `Prénom du parent 2`, `Nom du parent 2`, `Email du parent 2`, `Numéro de téléphone Parent 2`, les quatre questions « Enfant(s) … ? », `Métier (Parent 1)`, `Métier (parent 2)`.

### Lectures et écritures

Ce workflow ne lit ni n'écrit directement dans la base : tout passe par le workflow 2. Il écrit dans le tableur Google et dans Slack.

### Points d'attention

- **Aucune vérification d'authenticité.** Décidé pour le site : un jeton dans l'URL de notification, généré côté backend.
- **Aucun filtre sur le formulaire.** Une commande d'un autre formulaire HelloAsso (bourse, don, événement) produit une ligne dans le tableur et un message « Nouvelle adhésion », puis une alerte d'erreur, le sous-workflow refusant un `formSlug` inconnu.
- Une commande composée seulement d'un don produit aussi une ligne et un message « Nouvelle adhésion » (le tableur lit `items[0]` sans regarder son `type`), alors que rien n'est écrit en base.
- Une commande de plusieurs adhésions ne donne qu'une ligne dans le tableur (la première), mais autant d'adhésions en base.
- Le tableur lit `items[0].options[0]` sans garde : le comportement quand l'adhésion n'a pas d'option « second parent » n'est pas déterminable à la lecture (valeur vide ou échec de l'ajout).
- Le statut du tableur (`Processed` seul = validé) diverge de celui de la base (`Processed` et `Registered` = `Validée`). Le tableur n'est jamais mis à jour par un `Payment`.
- Aucun workflow d'erreur n'est déclaré : un échec de l'ajout dans le tableur n'alerte personne.
- La réponse 200 étant donnée avant traitement, une panne de la base fait perdre la notification (seule trace : l'alerte Slack et l'historique d'exécution).

---

## 2. ALPE - Enregistrer adhésion NocoDB

### Déclenchement

Sous-workflow appelé par le workflow 1 pour chaque `Order` et chaque `Payment`. Il possède aussi un déclencheur manuel qui injecte une fausse commande avec `dryRun = true`. Actif, 16 nœuds.

`dryRun` n'est vrai que si l'appelant le passe explicitement à `true` ; le workflow 1 ne le passe pas, donc les écritures sont réelles. En `dryRun`, le plan d'écriture est calculé et renvoyé, rien n'est écrit.

### Règles

**Préparation.** À chaque notification, quatre tables sont lues en entier : `Réf - Années scolaires`, `Réf - Établissements`, `CRM - Responsables`, `CRM - Adhésions` (pages de 1 000, 20 pages au plus, soit un plafond silencieux de 20 000 lignes par table ; 3 tentatives espacées de 3 s).

**A. Notification `Order`**

1. **Année scolaire** : celle dont `HelloAsso formSlug` est strictement égal à `data.formSlug`. Si aucune ne correspond, le traitement s'arrête en erreur (« Aucune année scolaire NocoDB pour le formulaire HelloAsso … »).
2. **Don** : somme des `amount` des articles de `type` `Donation`, divisée par 100. Le total est porté par la **première** adhésion de la commande ; les suivantes reçoivent `Don` = 0.
3. Seuls les articles de `type` `Membership` créent une adhésion. Une adhésion par article.
4. **Clé d'idempotence** : `Réf. HelloAsso` = `id` de l'article, en texte.
5. **Statut** tiré de `state` de l'article :

   | `state` HelloAsso | `Statut` |
   |---|---|
   | `Processed`, `Registered` | `Validée` |
   | `Refunded`, `Refunding` | `Remboursée` |
   | `Canceled`, `Contested` | `Annulée` |
   | toute autre valeur, ou absente | `En attente` |

6. **Adhésion déjà connue** (même `Réf. HelloAsso`) : seul `Statut` est mis à jour, s'il diffère, **dans n'importe quel sens**. Aucun autre champ de l'adhésion n'est touché. Les responsables sont tout de même traités (étapes 8 à 10) avec la famille de cette adhésion.
7. **Parents de l'adhésion** :
   - parent 1 : prénom et nom de `item.user`, e-mail = **e-mail du payeur** (`data.payer.email`, en minuscules), téléphone et métier tirés des questions de l'adhésion ;
   - un parent supplémentaire par option, à partir des questions de l'option, retenu seulement si un prénom, un nom ou un e-mail est renseigné. E-mail en minuscules.
8. **Recherche de la famille**, dans cet ordre, la première réponse gagne :
   1. la famille de l'adhésion déjà connue ;
   2. la famille d'un responsable existant dont l'`Email` (en minuscules) est égal à celui d'un des parents ;
   3. la famille d'un responsable existant dont la clé de téléphone est égale à celle d'un des parents (cas d'un parent qui change d'e-mail d'une année à l'autre) ;
   4. sinon, création d'une famille avec `Nom du foyer` = nom du parent 1, à défaut son prénom.

   Les responsables sans famille sont ignorés dans cette recherche. Si un e-mail ou un téléphone existe dans plusieurs familles, c'est la dernière fiche lue qui l'emporte. Les parents d'une commande alimentent la recherche pour les articles suivants de la même commande.
9. **Recherche du responsable dans la famille trouvée**, dans cet ordre :
   1. même e-mail et prénoms compatibles (égaux, ou l'un des deux vide) ;
   2. même clé de téléphone et prénoms compatibles ;
   3. même prénom.

   Le prénom est comparé après `fold` et suppression de tout ce qui n'est pas lettre ou chiffre.
10. **Responsable trouvé** : `Nom`, `Téléphone` et `Métier` sont **remplacés** si la nouvelle valeur est non vide et différente ; `Prénom` et `Email` ne sont renseignés que s'ils étaient **vides** (jamais remplacés). **Responsable non trouvé** : création avec `Prénom`, `Nom`, `Email`, `Téléphone`, `Métier`, `Famille`. Un responsable ne change jamais de famille.
11. **Formats enregistrés** : e-mail en minuscules ; prénom et nom tels que saisis (espaces retirés, casse inchangée) ; **téléphone tel que saisi**, la clé de téléphone ne servant qu'à comparer.
12. **Établissements** : pour chacune des quatre questions « Enfant(s) … ? », la réponse est ignorée si elle est vide ou vaut « non » (sans tenir compte de la casse) ; sinon elle est rapprochée du `Nom` d'un établissement après `fold` (égalité insensible à la casse et aux accents). Une réponse non reconnue n'est ni enregistrée ni signalée : elle part dans un compteur que personne ne lit. Une réponse par question au plus. `Actif` n'est pas consulté.
13. **Mode de règlement** : `Espèces` si la réponse à `Mode de règlement` contient « espèce » ; sinon `Chèque` si cette réponse **ou le libellé du tarif** contient « chèque » ; sinon `CB`. Le moyen de paiement réel de HelloAsso (`payments[].paymentMeans`) n'est pas utilisé.
14. **Adhésion créée** avec : `Réf. HelloAsso`, `Année scolaire`, `Établissements`, `Date` (= `data.date`, date de la commande), `Statut`, `Mode de règlement`, `Tarif HelloAsso` (= `item.name`), `Payé en ligne` (= `item.amount` / 100), `Don`, `Email payeur`, `Source` = `HelloAsso`, `Famille`. `Chèque reçu`, `Date réception chèque` et `Commentaire` ne sont jamais renseignés.
15. **Une famille déjà adhérente sur l'année** : l'adhésion est **créée quand même** ; seul un avertissement part dans le compteur non lu. La règle « une adhésion par famille et par année » du modèle n'est donc pas appliquée.

**B. Notification `Payment`**

1. Statut cible selon `data.state` : `Authorized` donne `Validée`, `Refunded` donne `Remboursée`. Tout autre état est ignoré.
2. Pour chaque article de `data.items`, l'adhésion est cherchée par `Réf. HelloAsso`. Référence inconnue : ignorée (compteur non lu).
3. `Validée` n'est posé que si l'adhésion est `En attente`. `Remboursée` est posé depuis n'importe quel statut.
4. Seul `Statut` est modifié. `Payé en ligne` et `Don` ne bougent pas, y compris après remboursement.

**Ordre d'écriture** : familles créées, puis responsables créés, responsables modifiés, adhésions créées, adhésions modifiées. Une requête par ligne, sans transaction et sans nouvelle tentative.

### Lectures et écritures

- Lit en entier : `Réf - Années scolaires` (`HelloAsso formSlug`), `Réf - Établissements` (`Nom`), `CRM - Responsables` (`Prénom`, `Nom`, `Email`, `Téléphone`, `Métier`, `Famille`), `CRM - Adhésions` (`Réf. HelloAsso`, `Statut`, `Famille`, `Année scolaire`).
- Écrit : `CRM - Familles` (création), `CRM - Responsables` (création, modification), `CRM - Adhésions` (création, modification de `Statut`).
- Ne supprime jamais rien.

### Points d'attention

- **Pas de transaction** : un échec en cours de route laisse une famille sans adhésion ; le rejeu peut alors créer une seconde famille.
- **Pas de verrou** : deux notifications simultanées pour la même famille peuvent créer deux familles ou deux fiches. Un `Payment` arrivé avant que l'`Order` soit écrit est perdu sans alerte.
- **E-mail du payeur attribué au parent 1** : si le payeur n'est pas l'adhérent (grand-parent, autre parent), son e-mail est rangé sous le nom de l'adhérent et sert ensuite de clé de famille.
- Le rapprochement par prénom seul dans une famille (règle 9.3) fusionne deux homonymes d'un même foyer.
- `Nom` est remplacé à la moindre différence, casse comprise : la dernière saisie HelloAsso gagne.
- L'e-mail n'est jamais remplacé : un parent qui change d'e-mail garde l'ancien en base.
- Un rejeu d'une ancienne notification `Order` peut faire régresser un statut (règle A.6 sans garde), par exemple de `Remboursée` vers `Validée`.
- `Registered` donne `Validée` dans le workflow actuel. Décidé pour le site : pour un chèque ou des espèces, c'est la trésorière qui valide l'adhésion en marquant le règlement comme reçu.
- `Payé en ligne` reçoit le montant de l'article même quand le mode de règlement déduit est `Chèque` ou `Espèces`.
- Remboursement partiel et remboursement du don seul ne sont pas distingués.
- Le plafond de 20 000 lignes et la lecture intégrale de quatre tables à chaque notification sont des contraintes de l'outil, pas des règles à reprendre.

---

## 3. ALPE - Analyse doublons CRM

### Déclenchement

Manuel uniquement. Workflow **inactif**, 8 nœuds. Pas de mode `dryRun` : chaque lancement écrit.

### Règles

1. Lecture intégrale de `CRM - Responsables`, `CRM - Adhésions`, `CRM - Familles`, `CRM - Doublons`.
2. Clés de comparaison d'une fiche : e-mail en minuscules ; clé de téléphone ; prénom et nom après `fold` et suppression de tout ce qui n'est pas une lettre (chiffres compris).
3. Deux fiches sont liées si :
   - elles ont le **même e-mail** et des prénoms compatibles (égaux, ou l'un des deux vide) ;
   - ou le **même téléphone** et des prénoms compatibles ;
   - ou le **même prénom et le même nom**, tous deux renseignés.

   Deux prénoms différents sur un même e-mail ou téléphone sont un couple, pas un doublon.
4. Les liens sont transitifs : un groupe est l'ensemble des fiches reliées de proche en proche, familles confondues.
5. Clé du groupe : `Groupe` = identifiants des fiches triés et joints par un tiret. Un groupe dont la clé existe déjà dans `CRM - Doublons` n'est pas recréé, quels que soient sa `Décision` et son `Statut`.
6. Champs posés à la création :
   - `Force` : `Nom seul` si le seul lien du groupe est le nom, sinon `Forte` ;
   - `Type` : `Familles différentes` si les fiches appartiennent à plus d'une famille, sinon `Même famille` ;
   - `Correspondance` : liste parmi `Email`, `Téléphone`, `Nom` ;
   - `Décision` : **`Fusionner` d'office** si le groupe est `Forte` et ne contient qu'un seul prénom distinct ; sinon `À valider` ;
   - `Statut` = `À traiter`, `Détecté le` = maintenant, liens `Fiches` et `Familles` ;
   - `Notes` : avertissement automatique si le groupe contient plusieurs prénoms (une fiche sans prénom relie probablement deux personnes ; à séparer avant de fusionner).
7. Le workflow calcule aussi des compteurs (fiches sans prénom, sans e-mail, sans téléphone, familles sans responsable, contacts partagés, familles à fusionner) qui ne sont écrits nulle part.

### Lectures et écritures

- Lit : `CRM - Responsables` (`Prénom`, `Nom`, `Email`, `Téléphone`, `Métier`, `Famille`, `Mandats`), `CRM - Adhésions` (`Famille`, `Année scolaire`), `CRM - Familles` (`Adhérente cette année`), `CRM - Doublons` (`Groupe`).
- Écrit : création de lignes dans `CRM - Doublons` uniquement.

### Points d'attention

- La décision `Fusionner` est posée automatiquement sur les groupes forts : la validation humaine est facultative pour eux. Le garde-fou réel est le `dryRun` du workflow 4.
- La clé du groupe change dès qu'une fiche s'y ajoute : un groupe marqué `Ne pas fusionner` est reproposé sous une nouvelle clé, et l'ancienne ligne reste.
- Par transitivité, un groupe peut être `Forte` alors qu'une de ses fiches n'y est rattachée que par le nom.
- Les lignes de `CRM - Doublons` dont les fiches ont disparu ne sont jamais nettoyées.

---

## 4. ALPE - Fusion doublons CRM

### Déclenchement

Manuel uniquement. Workflow **inactif**, 16 nœuds. `dryRun` vaut `true` dans la définition : il faut modifier le workflow pour qu'il écrive.

### Règles

1. Lecture intégrale de `CRM - Doublons`, `CRM - Responsables`, `CRM - Familles`, `CRM - Adhésions`, `CRM - Mandats`, `Élections - Délégués`, `WhatsApp - Demandes`, `WhatsApp - Écarts`, `CRM - Événements`.
2. Lignes traitées : `Décision` = `Fusionner` **et** `Statut` = `À traiter`.
3. Une ligne dont moins de deux fiches existent encore passe en `Statut` = `Erreur`, `Résultat` = « Moins de 2 fiches existantes : rien à fusionner. »
4. **Fiche gardée** : celle qui a le meilleur score, dans cet ordre de priorité :
   1. la fiche désignée dans `Fiche à garder`, si elle fait partie du groupe ;
   2. le plus grand nombre de liens entrants (`CRM - Mandats`, `Élections - Délégués`, `WhatsApp - Demandes`, `WhatsApp - Écarts`) ;
   3. le plus grand nombre de champs renseignés parmi `Prénom`, `Nom`, `Email`, `Téléphone`, `Métier`, `Forum des métiers` ;
   4. le plus petit identifiant (la fiche la plus ancienne).
5. **Blocage** : si une fiche à supprimer figure dans les `Présents` d'un événement, la ligne passe en `Erreur` avec « Une fiche à supprimer est présente dans un événement : fusion manuelle. » La présence aux événements n'est donc jamais déplacée automatiquement.
6. Les groupes qui se recoupent sont fusionnés entre eux avant traitement ; la fiche gardée est recalculée sur le groupe final.
7. **Familles** : toutes les familles des fiches d'un groupe sont fusionnées. Famille gardée : d'abord celle qui est adhérente cette année (`Adhérente cette année` > 0), puis celle qui a le plus d'adhésions (`Nb adhésions`), puis le plus petit identifiant.
8. Opérations, dans l'ordre :
   - la fiche gardée reçoit, pour chacun des six champs ci-dessus, la valeur d'une fiche supprimée **seulement si le sien est vide** ;
   - tous les responsables d'une famille supprimée (doublons ou non) sont rattachés à la famille gardée ;
   - les adhésions d'une famille supprimée sont rattachées à la famille gardée ;
   - les liens `Responsable` de `CRM - Mandats`, `Élections - Délégués`, `WhatsApp - Demandes`, `WhatsApp - Écarts` sont déplacés vers la fiche gardée ;
   - les `Notes` des familles supprimées sont ajoutées à la suite de celles de la famille gardée ;
   - suppression des fiches en double, puis des familles en double ;
   - la ligne de `CRM - Doublons` passe en `Statut` = `Fusionné`, `Fusionné le` = maintenant, `Résultat` = compte rendu (fiche gardée, fiches supprimées, famille gardée, familles supprimées).
9. Cadence : une écriture à la fois, 200 ms entre deux. Sans transaction.

### Lectures et écritures

- Lit les neuf tables citées en 1.
- Écrit : `CRM - Responsables` (modification, suppression), `CRM - Familles` (`Notes`, suppression), `CRM - Adhésions` (`Famille`), `CRM - Mandats`, `Élections - Délégués`, `WhatsApp - Demandes`, `WhatsApp - Écarts` (`Responsable`), `CRM - Doublons` (`Statut`, `Fusionné le`, `Résultat`).
- C'est le seul workflow qui **supprime** des fiches et des familles.

### Points d'attention

- Après fusion de deux familles, la famille gardée peut avoir deux adhésions sur la même année : le cas est compté (`adhesionsMemeAnneeApresFusion`) mais pas résolu.
- `Invitation WhatsApp` n'est pas repris de la fiche supprimée : la personne peut être invitée une seconde fois par le workflow 7.
- Une interruption en cours de route laisse une fusion à moitié faite (liens déplacés, fiches pas encore supprimées, ligne toujours `À traiter`).
- Aucune trace des valeurs écrasées ou supprimées n'est conservée, hors le compte rendu.

---

## 5. ALPE - Contrôle des canaux WhatsApp

### Déclenchement

Appelé chaque jour à 10 h par le workflow 8, avant les notifications. Lancement manuel possible. Pas de déclencheur propre. Actif, 12 nœuds. `dryRun` = `false` dans la définition. Côté WhatsApp, ce workflow ne fait que lire.

### Règles

1. Lecture intégrale de `WhatsApp - Canaux`, `CRM - Responsables`, `CRM - Mandats`, `WhatsApp - Écarts`, puis de la liste des groupes et de leurs participants auprès du service de messagerie.
2. **Qui est qui** : chaque participant est rapproché des responsables par la clé de téléphone. Plusieurs responsables peuvent partager un numéro. Un participant dont le service ne fournit pas le numéro n'a aucune correspondance.
3. Un responsable est **adhérent** si `Famille adhérente cette année` > 0. Ses **mandats** sont ceux dont `Statut année` vaut `En cours`.
4. **Synchronisation des compteurs**, pour chaque canal de la base retrouvé dans le service par son `JID WhatsApp` : `Participants`, `Participants adhérents`, `Approbation requise`, `Dernière synchro`. `Nom`, `Type` et `Demandes en attente` ne sont pas mis à jour ici, et aucun canal n'est créé.
5. **Contrôle** seulement si `Contrôle des membres` est coché et si `Population attendue` vaut l'une de ces valeurs :

   | `Population attendue` | Conforme si un responsable du numéro… | `Motif` sinon |
   |---|---|---|
   | `Adhérents` | est adhérent | `Famille non adhérente` |
   | `CA` | a au moins un mandat de l'année | `Pas de mandat (CA)` |
   | `Bureau` | a un mandat dont `Instance` = `Bureau` | `Pas au Bureau` |
   | `Têtes de liste` | a un mandat dont `Fonction` = `Tête de liste` | `Pas tête de liste` |

   `Tous` n'est jamais contrôlé. Un numéro absent du CRM, ou un participant sans numéro, donne le motif `Inconnu du CRM`.
6. **Clé d'un écart** : `Clé` = identifiant du canal + `|` + identifiant du participant (identifiant anonymisé s'il existe, sinon identifiant classique).
7. **Participant conforme** ayant déjà un écart dont le `Statut` n'est pas `Régularisé` : `Statut` = `Régularisé`, `Toujours présent` = vrai, `Dernière détection` = maintenant. Cela vaut **aussi pour `Toléré` et `Retiré`**.
8. **Participant non conforme** :
   - nouvel écart : `Clé`, `Canal`, `Statut` = `À traiter`, `Première détection`, `Identifiant WhatsApp`, plus les champs ci-dessous ;
   - écart existant : mise à jour de `Motif`, `Admin du canal`, `Toujours présent` = vrai, `Dernière détection`, `Nom WhatsApp`, `Téléphone` (clé de téléphone précédée de `+`), `Responsable` (première correspondance) ; le `Statut` repasse à `À traiter` s'il valait `Régularisé` ou `Retiré`, et reste inchangé s'il valait `À traiter`, `Relancé` ou `Toléré`.
9. **Participant qui n'est plus vu** (écart existant, canal toujours présent dans le service) : `Toujours présent` = faux ; `Statut` = `Retiré` s'il valait `À traiter` ou `Relancé`.
10. Cadence : une écriture à la fois, 150 ms entre deux.

### Lectures et écritures

- Lit : `WhatsApp - Canaux` (`JID WhatsApp`, `Nom`, `Population attendue`, `Contrôle des membres`), `CRM - Responsables` (`Téléphone`, `Famille adhérente cette année`), `CRM - Mandats` (`Statut année`, `Responsable`, `Fonction`, `Instance`), `WhatsApp - Écarts` (`Clé`, `Statut`, `Canal`).
- Écrit : `WhatsApp - Canaux` (4 compteurs), `WhatsApp - Écarts` (création, modification).
- Service de messagerie : lecture de la liste des groupes et de leurs participants (numéro, identifiants, nom affiché, rôle d'admin, réglage d'approbation).

### Points d'attention

- **« Adhérent » ne regarde pas le `Statut` de l'adhésion** : `Famille adhérente cette année` compte toutes les adhésions de l'année en cours, y compris `En attente`, `Remboursée` et `Annulée`. Une famille remboursée reste conforme. Cette définition est partagée par les workflows 5 à 8.
- Décocher `Contrôle des membres` sur un canal fait passer au contrôle suivant tous ses écarts actifs en `Retiré` (règle 9 appliquée à un canal qui n'est plus parcouru).
- Si le service renvoie un canal sans participants (panne partielle), tous ses écarts passent en `Retiré`. Le workflow 7 a un garde-fou pour ce cas, celui-ci non.
- Un écart qui repasse à `À traiter` garde son compteur `Notifications` : une personne déjà exclue (4) qui revient n'est plus jamais notifiée ni retirée (voir workflow 8).
- Un écart `Toléré` devient `Régularisé` dès que la personne est conforme, puis `À traiter` si elle ne l'est plus : l'exception assumée est perdue.
- La clé dépend de l'identifiant fourni par le service : si un même participant est vu tantôt sous un identifiant, tantôt sous l'autre, il produit deux écarts.
- Le rapprochement ne repose que sur le téléphone : un adhérent sans numéro, ou avec un autre numéro que celui de WhatsApp, est `Inconnu du CRM`.

---

## 6. ALPE - Demandes WhatsApp (temps réel)

### Déclenchement

Trois entrées, actif, 22 nœuds :

- **webhook** appelé par le service de messagerie à chaque événement (`POST`, authentifié par un jeton dans un en-tête dédié, réponse immédiate avant traitement) ;
- **balayage toutes les 15 minutes** ;
- lancement manuel d'un balayage.

`dryRun` = `false` dans la définition.

### Règles

1. **Événements retenus du webhook** : une demande pour rejoindre un groupe, avec son action (`created` par défaut, `revoked`, `rejected`), et l'arrivée de participants dans un groupe (action interne `joined`, une par participant). Tout autre événement est ignoré.
2. **Balayage** : canaux ayant un `JID WhatsApp`, `Approbation requise` = vrai et un `Traitement des demandes` renseigné et différent de `Libre`. Leurs demandes en attente sont lues dans le service (500 ms entre deux canaux) et traitées comme des `created`.
3. **Numéro du demandeur** : celui fourni avec la demande, sinon celui obtenu du service à partir de l'identifiant anonymisé, sinon aucun.
4. Lecture intégrale de `WhatsApp - Canaux`, `CRM - Responsables`, `CRM - Mandats`, `WhatsApp - Demandes` à chaque exécution.
5. Une demande dont le canal est inconnu de la base est ignorée. Valeurs par défaut : `Traitement des demandes` = `Manuelle`, `Population attendue` = `Tous`.
6. **Historique** : les demandes de la même personne sur le même canal, identifiées par `Canal` + `Identifiant WhatsApp`. La demande **en cours** est la première au `Statut` `À traiter`.
7. **Clôture venue de WhatsApp** (seulement s'il existe une demande en cours, sinon rien) :

   | Action | Écriture |
   |---|---|
   | `revoked` | `Statut` = `Retirée`, `Date décision` |
   | `rejected` | `Statut` = `Traitée`, `Décision` = `Refusée`, `Décidée par` = `Admin`, `Date décision` |
   | `joined` | `Statut` = `Traitée`, `Décision` = `Acceptée`, `Décidée par` = `Admin`, `Date décision` |

   Une ligne datée est ajoutée à `Motif`. Pas d'alerte.
8. **Conformité** d'une nouvelle demande : mêmes règles que le workflow 5 (tableau de la règle 5), appliquées aux responsables qui ont ce numéro. Pour `Tous`, tout responsable trouvé est conforme, **mais un numéro absent du CRM ne l'est pas**.
9. **`Motif`** : « Conforme (population) », ou « Numéro non fourni par WhatsApp », ou « Numéro inconnu du CRM », ou le motif de la population (« Famille non adhérente cette année », « Pas de mandat cette année (CA) », « Pas au Bureau », « Pas tête de liste »), suivi du nom complet du responsable trouvé. Les motifs s'accumulent, horodatés.
10. **Décision**, dans cet ordre :
    1. la demande en cours porte déjà une `Décision` (posée par un admin dans la base) : elle est appliquée dans WhatsApp, `Décidée par` = `Admin` ;
    2. `Traitement des demandes` = `Accepter si conforme` ou `Accepter ou refuser`, et la personne est conforme : acceptation, `Décidée par` = `Bot` ;
    3. `Accepter ou refuser`, personne non conforme et **jamais refusée auparavant sur ce canal** : refus, `Décidée par` = `Bot` ;
    4. sinon : aucune action, la demande attend un humain.
11. « Déjà refusée » = une demande antérieure `Traitée` + `Refusée` sur ce canal, que le refus vienne du bot ou d'un admin. Une redemande après refus n'est jamais refusée automatiquement.
12. Une demande qui attend déjà un humain n'est ni réécrite ni réannoncée.
13. **Écriture** : action réussie dans WhatsApp, alors `Statut` = `Traitée`, `Décision`, `Décidée par`, `Date décision` ; sinon `Statut` = `À traiter`. Toujours `Conforme` et `Motif`. À la création s'ajoutent `Téléphone`, `Date demande` (horodatage de la demande, à défaut maintenant), `Identifiant WhatsApp`, `Canal`, `Responsable`, `Redemande après refus`, `Demandes précédentes`.
14. **Alerte Slack** « Demande WhatsApp à vérifier » quand aucune action automatique n'est prise, ou quand l'action échoue dans WhatsApp. Elle contient le nom du canal, sa population, son mode de traitement, **le numéro du demandeur**, le motif (avec le nom du responsable trouvé) et un lien vers la table.
15. Cadence : 1 s entre deux acceptations ou refus, 200 ms entre deux écritures.

### Lectures et écritures

- Lit : `WhatsApp - Canaux` (`JID WhatsApp`, `Nom`, `Traitement des demandes`, `Population attendue`, `Approbation requise`), `CRM - Responsables` (`Téléphone`, `Nom complet`, `Famille adhérente cette année`), `CRM - Mandats` (comme au workflow 5), `WhatsApp - Demandes` (`Canal`, `Identifiant WhatsApp`, `Statut`, `Décision`, `Motif`).
- Écrit : `WhatsApp - Demandes` (création, modification).
- Service de messagerie : lecture des demandes en attente d'un groupe, résolution d'un identifiant en numéro, acceptation ou refus d'une demande.
- Slack : alerte.

### Points d'attention

- Une décision posée par un admin dans la base n'est appliquée que si la demande est encore en attente dans WhatsApp au balayage suivant. Une demande disparue de WhatsApp sans événement reçu reste `À traiter` indéfiniment.
- En cas d'échec de l'action dans WhatsApp, la demande reste `À traiter` et l'action est retentée toutes les 15 minutes, avec une alerte Slack à chaque fois, sans limite.
- Pas de clé d'unicité : le webhook et le balayage, s'ils traitent la même demande au même moment, peuvent créer deux lignes.
- `Approbation requise`, dont dépend le balayage, n'est rafraîchie qu'une fois par jour par le workflow 5.
- `Décidée par` vaut `Admin` pour toute arrivée constatée, y compris si la personne est entrée par un autre moyen (ajout direct par un admin, par exemple).
- Le cas `Tous` avec numéro inconnu (règle 8) ressemble à un effet de bord plus qu'à une intention.
- Le numéro de téléphone et le nom d'une personne partent dans Slack.

---

## 7. ALPE - Inviter les adhérents au canal (WhatsApp)

### Déclenchement

Chaque jour à 18 h, et lancement manuel. Actif, 11 nœuds. `dryRun` = `false` dans la définition, alors que la description du workflow annonce « dryRun par défaut ».

Paramètres en dur dans la définition : taille du lot (`max` = 25), identifiant du canal « Adhérents », texte du message (qui contient le millésime 2026-2027 et le lien d'invitation du canal).

### Règles

1. Lecture intégrale de `CRM - Responsables` et de la liste des groupes du service de messagerie.
2. **Garde-fou** : si le canal cible est introuvable ou sans participant, arrêt en erreur, rien n'est envoyé.
3. **Destinataires** : responsables dont `Famille adhérente cette année` > 0, avec une clé de téléphone valide, dont le numéro n'est pas déjà dans le canal, et dont `Invitation WhatsApp` est vide.
4. Un seul message par numéro : les autres fiches portant le même numéro sont marquées en même temps.
5. **Lot** : les 25 premiers numéros par passage, dans l'ordre de lecture de la table. **45 secondes** entre deux messages.
6. **Message** : remerciement pour l'adhésion, présentation du canal réservé aux adhérents, lien d'invitation, et précision que la demande sera acceptée automatiquement si le numéro est celui de l'adhésion (c'est le workflow 6 qui tient cette promesse). Envoi en message privé, avec aperçu du lien.
7. Après un envoi réussi : `Invitation WhatsApp` = maintenant sur toutes les fiches du numéro. Après un échec : rien n'est écrit, le numéro sera retenté au passage suivant.

### Lectures et écritures

- Lit : `CRM - Responsables` (`Téléphone`, `Famille adhérente cette année`, `Invitation WhatsApp`).
- Écrit : `CRM - Responsables` (`Invitation WhatsApp`).
- Service de messagerie : lecture des participants du canal, envoi d'un message privé.

### Points d'attention

- **Une seule invitation à vie** : `Invitation WhatsApp` n'est jamais remis à zéro. Une famille invitée une année ne le sera plus les suivantes, même si elle a quitté le canal.
- Le millésime, le lien d'invitation et le canal sont en dur : à modifier à la main chaque année.
- Un numéro qui échoue toujours (pas de compte WhatsApp, numéro mal saisi) est retenté chaque jour sans limite et occupe une place dans le lot.
- La clé de téléphone suppose un numéro français ou déjà international : un numéro étranger saisi sans indicatif est envoyé tel quel, vers un mauvais destinataire possible.
- Même définition large de « adhérent » qu'au workflow 5 (adhésions non validées comprises).
- Le message part sans autre consentement que la question du formulaire (« pour les groupes WhatsApp ») : la finalité est à confirmer.

---

## 8. ALPE - Notifier les écarts WhatsApp

### Déclenchement

- **Chaque jour à 10 h** : lance d'abord le workflow 5 (contrôle des canaux), attend sa fin, puis s'exécute en mode `auto`.
- **Lancement manuel** depuis l'éditeur : mode `manuel`, sans contrôle préalable.

Actif, 17 nœuds. `dryRun` = `false` dans la définition. Aucun déclencheur périodique court n'existe : voir Points d'attention.

### Règles

1. Lecture intégrale de `Réf - Années scolaires` et de `WhatsApp - Écarts`.
2. **Lien d'adhésion** : valeur forcée si elle est renseignée dans les paramètres ; sinon adresse publique HelloAsso construite avec l'identifiant de l'association et le `HelloAsso formSlug` de l'année au `Statut` `En cours`. Sans lien, arrêt en erreur. Le `Libellé` de cette année est inséré dans les messages.
3. **Écart éligible** : `Statut` = `À traiter` ou `Relancé`, `Toujours présent` = vrai, `Motif` = `Inconnu du CRM` ou `Famille non adhérente`, `Admin du canal` non coché, `Téléphone` renseigné. Les écarts de mandat (`CA`, `Bureau`, `Têtes de liste`) et les admins ne sont jamais notifiés automatiquement.
4. Un écart non éligible dont `Notifier` est coché est simplement décoché.
5. **Regroupement par personne** (numéro de téléphone) : une personne reçoit un seul message, qui cite tous ses canaux. Son niveau est le plus grand `Notifications` de ses écarts ; sa dernière notification est la plus récente.
6. **Séquence en quatre étapes** :

   | Étape | Déclenchement | Action |
   |---|---|---|
   | 1 | Mode `manuel`, `Notifier` coché, niveau 0 | Message 1 : explication, deux issues (répondre avec le nom et l'e-mail de l'adhésion pour être rattaché, ou adhérer via le lien), annonce du retrait à défaut |
   | 2 | Mode `manuel`, `Notifier` coché, niveau 1 | Message 2 : rappel, délai de 7 jours |
   | 3 | Mode `auto`, niveau 2, dernière notification vieille d'au moins **5 jours moins 12 h** | Message 3 : dernier rappel, 48 h |
   | 4 | Mode `auto`, niveau 3, dernière notification vieille d'au moins **48 h moins 1 h** | Retrait de la personne de chacun de ses canaux, puis message 4 l'en informant |

   Les marges de 12 h et de 1 h compensent le passage à heure fixe. Le message 1 a deux formulations selon que la personne est connue du CRM (`Famille non adhérente`) ou non. Les messages 1 et 4 précisent que la personne reste dans la communauté et son canal d'annonces.
7. En mode `manuel`, `Notifier` coché sur une personne de niveau 2 ou plus : la case est décochée, rien n'est envoyé. En mode `auto`, `Notifier` est ignoré.
8. **Écritures après envoi**, sur chaque écart de la personne : `Notifier` = faux ; si le message est parti : `Notifications` = étape, `Dernière notification` = maintenant, `Statut` = `Relancé` (ou `Retiré` à l'étape 4 si le retrait a réussi, avec `Toujours présent` = faux). Toute erreur est ajoutée, horodatée, à `Notes`.
9. Cadence : 4 s entre deux appels au service de messagerie.
10. La sortie du processus par régularisation n'est pas ici : c'est le workflow 5 qui pose `Régularisé` quand la personne devient conforme.

### Lectures et écritures

- Lit : `Réf - Années scolaires` (`Statut`, `Libellé`, `HelloAsso formSlug`), `WhatsApp - Écarts` (`Statut`, `Toujours présent`, `Motif`, `Admin du canal`, `Téléphone`, `Notifications`, `Dernière notification`, `Notifier`, `Clé`, `Identifiant WhatsApp`, `Notes`, et le `Nom` du `Canal` lié).
- Écrit : `WhatsApp - Écarts` (`Notifier`, `Notifications`, `Dernière notification`, `Statut`, `Toujours présent`, `Notes`).
- Service de messagerie : envoi d'un message privé, retrait d'un participant d'un groupe.

### Points d'attention

- **Écart avec le modèle de données** : la description du champ `Notifier` promet un « envoi dans les 15 minutes ». Rien ne le fait : les étapes 1 et 2 ne partent que si quelqu'un lance le workflow à la main dans l'éditeur.
- **Retrait raté, message parti** : la personne reçoit « vous avez été retiré(e) », reste dans le canal, son écart passe à `Notifications` = 4 et `Statut` = `Relancé`, et plus rien ne se passe ensuite.
- **Message raté, retrait fait** : la personne est retirée sans être prévenue ; les compteurs ne bougent pas.
- **Retour après exclusion** : si la personne revient, le workflow 5 remet l'écart à `À traiter` mais `Notifications` reste à 4 ; elle n'est plus jamais notifiée ni retirée.
- Un nouvel écart sur un autre canal rejoint la séquence au niveau déjà atteint par la personne, sans repasser par le message 1.
- L'exclusion est entièrement automatique à partir de l'étape 2, sans confirmation humaine, sur une définition de « adhérent » qui dépend du seul numéro de téléphone.
- L'identifiant de l'association sur HelloAsso est en dur dans les paramètres.

---

## Synthèse pour le site

### a. Règles à reprendre dans le backend

| # | Règle | Source | Remarque pour la reprise |
|---|---|---|---|
| 1 | Point d'entrée `POST` recevant `eventType` + `data`, répondant 200 sans dépendre du traitement | 1 | Ajouter une vérification d'authenticité, absente aujourd'hui. |
| 2 | `Order` et `Payment` traités, `Form` ignoré, autre type signalé sans rejet | 1 | Ne pas recopier la notification entière dans une alerte. |
| 3 | Année scolaire trouvée par `HelloAsso formSlug` = `data.formSlug` ; inconnu = erreur signalée | 2 | Décider du sort des autres formulaires (ignorer en silence ?). |
| 4 | Une adhésion par article `Membership` ; clé d'idempotence `Réf. HelloAsso` = `id` de l'article | 2 | À garantir par une contrainte d'unicité. |
| 5 | Table de correspondance `state` vers `Statut` (article) et `Authorized` / `Refunded` (paiement) | 2 | Interdire les régressions de statut sur rejeu. |
| 6 | `Validée` par paiement seulement depuis `En attente` ; `Remboursée` depuis tout statut | 2 | |
| 7 | Don = somme des articles `Donation`, porté par la première adhésion de la commande | 2 | Montants HelloAsso en centimes. |
| 8 | Famille retrouvée par adhésion connue, puis e-mail, puis téléphone ; sinon créée avec `Nom du foyer` = nom du parent 1 | 2 | Traiter l'ambiguïté quand la clé existe dans plusieurs familles. |
| 9 | Responsable retrouvé dans la famille par e-mail, puis téléphone (prénoms compatibles), puis prénom | 2 | |
| 10 | Mise à jour : `Nom`, `Téléphone`, `Métier` remplacés ; `Prénom`, `Email` complétés seulement | 2 | Remplacée par la décision du 1er décembre 2026 sur la mise à jour des fiches (voir f.3). |
| 11 | Normalisations : e-mail en minuscules, clé de téléphone, `fold` pour les noms d'établissement et les prénoms | 2, 3, 5, 6, 7 | Une seule implémentation ; envisager de stocker le téléphone normalisé. |
| 12 | Établissements déduits des quatre questions, réponse « non » ignorée, rapprochement insensible à la casse et aux accents | 2 | Rendre visible une réponse non reconnue. |
| 13 | `Mode de règlement` déduit de la question dédiée ou du libellé du tarif | 2 | |
| 14 | Détection de doublons : même e-mail ou téléphone avec prénoms compatibles, ou même prénom + nom ; groupes transitifs ; `Force`, `Type`, `Correspondance` | 3 | |
| 15 | Fusion : choix de la fiche et de la famille gardées, complétion des champs vides, déplacement des liens, blocage si présence à un événement | 4 | À faire dans une transaction, avec trace. |
| 16 | Définition d'une personne conforme à une `Population attendue` (`Adhérents`, `CA`, `Bureau`, `Têtes de liste`, `Tous`) et motif associé | 5, 6 | Règle unique, exposée par l'API. Préciser quels statuts d'adhésion comptent. Les têtes de liste n'ont plus de mandat dans le site : `Têtes de liste` se lit sur les listes électorales de l'année, et `CA` réunit les mandats **et** ces têtes de liste. |
| 17 | Cycle de vie d'un écart : création, `Régularisé`, retour à `À traiter`, `Retiré` quand la personne n'est plus vue | 5 | Corriger les cas `Toléré` et compteur non remis à zéro. |
| 18 | Décision sur une demande : décision d'admin prioritaire, acceptation si conforme, refus automatique une seule fois | 6 | Le site peut rendre la décision, l'automate l'applique. |
| 19 | Éligibilité à l'invitation : adhérent, téléphone valide, pas encore invité, un message par numéro | 7 | Rendre l'invitation annuelle si c'est l'intention. |
| 20 | Séquence de notification d'un écart : 2 étapes manuelles, rappel à 5 jours, exclusion 48 h après | 8 | Le site calcule l'étape due ; l'automate envoie. |

Ce qui reste dans les workflows externes : tout échange avec le service de messagerie (lecture des groupes et participants, résolution des numéros, acceptation et refus des demandes, envoi des messages, retrait des participants), les cadences d'envoi (45 s, 4 s, 1 s), les textes des messages si l'association préfère les garder là, et les alertes Slack liées à WhatsApp.

### b. Ce que l'API du site doit offrir aux workflows de messagerie

Lectures :

- la liste des canaux suivis avec leur identifiant côté messagerie, `Nom`, `Population attendue`, `Traitement des demandes`, `Contrôle des membres`, `Approbation requise` ;
- pour un numéro de téléphone et une population : conforme ou non, motif, responsable trouvé. Cette lecture remplace le téléchargement intégral de `CRM - Responsables` et `CRM - Mandats` que font aujourd'hui trois workflows ;
- les écarts existants d'un canal (`Clé`, `Statut`) ;
- l'historique des demandes d'une personne sur un canal, avec la demande en cours et la décision éventuelle d'un admin ;
- la liste des responsables à inviter (numéro normalisé, identifiants des fiches), déjà filtrée et dédoublonnée ;
- la liste des notifications d'écart dues, par personne : étape, canaux concernés, identifiant du participant ;
- l'année en cours : `Libellé` et lien d'adhésion.

Écritures :

- compteurs d'un canal : `Participants`, `Participants adhérents`, `Approbation requise`, `Dernière synchro` ;
- création ou mise à jour d'un écart par sa `Clé` (opération idempotente), y compris « n'est plus présent » ;
- création ou mise à jour d'une demande, par canal + identifiant du demandeur (idempotente), avec le résultat de l'action dans WhatsApp ;
- date d'invitation sur un ou plusieurs responsables ;
- résultat d'une notification d'écart : étape atteinte, succès ou échec du message et de chaque retrait.

Variante à étudier : l'automate envoie au site l'**état brut** d'un canal (liste des participants) et le site calcule lui-même écarts, compteurs et régularisations. Les règles 16 et 17 seraient alors entièrement dans le backend et l'automate ne ferait plus que transporter.

Dans tous les cas : authentification de l'automate par un secret dédié, droits limités à ces opérations, écritures par lot, aucune donnée personnelle au-delà du nécessaire (le numéro de téléphone est la clé de rapprochement, il ne peut pas être évité).

### Ce que le site applique depuis le lot 5

Le site reprend les règles 1 à 13 du tableau a, dans `src/backend/src/helloasso/`, avec ces choix :

- une notification sans le bon secret dans l'adresse est refusée (401) et n'est pas archivée ; toute autre est archivée avant d'être traitée ;
- une notification `Form`, d'un autre formulaire que la campagne d'une année, ou d'un type inconnu est archivée comme « ignorée » ; une erreur est signalée sur le tableau de bord et par e-mail aux administrateurs, sans rien de la notification ;
- statuts : une carte `Processed` est validée ; un chèque ou des espèces restent en attente, quel que soit l'état HelloAsso, jusqu'au règlement marqué reçu ; un statut ne revient jamais en arrière (ni vers « en attente », ni hors d'un remboursement ou d'une annulation) ;
- un `Payment` arrivé avant sa commande s'applique quand la commande arrive ;
- quand une adresse ou un téléphone appartient à plusieurs familles, c'est celle qui a adhéré en dernier ;
- mise à jour des fiches : règle f.3, le journal nommant les champs sans leurs valeurs ; un parent de plus est ajouté tant que la famille en a moins de deux ;
- établissements : rapprochés par le libellé HelloAsso, le nom court ou le nom complet, sans tenir compte de la casse ni des accents ; une réponse non reconnue devient un enfant à l'établissement « à choisir », visible dans « Adhésions de l'année ».

### Ce que le site offre aux workflows de messagerie depuis le lot 5

Toutes les lectures et écritures du point b, sous `/api/channels`, avec un jeton qui porte `channels:read` et `channels:write` (la description OpenAPI donne chaque route) :

| Besoin du point b | Route |
| --- | --- |
| Canaux suivis et leurs réglages | `GET /api/channels`, `PATCH /api/channels/:id` |
| Conformité d'un numéro pour une population | `POST /api/channels/lookup` (par lot de numéros) |
| Écarts d'un canal, notifications d'écart | `GET /api/channels/gaps`, `POST /api/channels/gaps/:clé/notification` |
| Historique des demandes d'une personne | `GET /api/channels/:id/requests?requester=` |
| Responsables à inviter, date d'invitation | `GET` et `POST /api/channels/invitations` |
| Année en cours et lien d'adhésion | `GET /api/channels/year` |
| Compteurs d'un canal | `POST /api/channels/sync` (et `/communities` pour les communautés) |
| Écarts et demandes par leur clé | `POST /api/channels/gaps`, `POST /api/channels/requests` |

Aucune règle des workflows 5 à 8 n'est reprise : le site ne décide ni d'une acceptation, ni d'une étape de notification, ni d'une exclusion. Les workflows restent à basculer de NocoDB vers cette API.

### c. Décisions prises le 29 novembre 2026

| Sujet | Décision |
| --- | --- |
| Authenticité du webhook HelloAsso | Un jeton en paramètre de l'adresse, généré par le backend. Une notification sans jeton valide est refusée. |
| Notifications par adhésion | Une adhésion produit deux notifications (`Order` puis `Payment`). Le site traite les deux, dans n'importe quel ordre d'arrivée. |
| Notifications perdues ou en erreur | Contrôle a posteriori : si la confirmation attendue n'est pas arrivée par webhook dans un délai défini, le site interroge l'API HelloAsso pour rattraper l'état réel. |
| Archivage | Toute notification reçue de HelloAsso est archivée telle quelle, y compris les types non traités (`Form`, autres formulaires), pour décider plus tard s'il faut les gérer ou les ignorer. |
| Statut et qualité d'adhérent | Pas de règle automatique supplémentaire pour l'instant : le statut se gère à la main dans le back-office, et il est mis à jour quand une notification le fait évoluer. |
| Double adhésion d'une famille la même année | Mise en avant dans le back-office pour traitement, et e-mail aux administrateurs. |
| Exclusion automatique d'un canal | Conservée. |
| Exécution des actions de messagerie | Le service de messagerie n'est joignable que depuis l'automate personnel existant : toute action sur les canaux passe par lui. Le site ne fait que fournir les données et les décisions par son API. |
| Données personnelles dans Slack | Réduites au nom de famille de l'adhésion. Ni téléphone, ni notification complète. |

### d. Décisions complémentaires du 29 novembre 2026

| Sujet | Décision |
| --- | --- |
| Rapprochement avec HelloAsso | Une fois par semaine : le site compare les commandes de la campagne en cours, lues par l'API HelloAsso, à ce qu'il a enregistré, et rattrape les écarts. |
| Conservation de l'archive des notifications | 12 mois après réception, puis purge automatique. Assez pour couvrir une campagne entière et diagnostiquer un problème découvert tard ; cohérent avec les 12 mois déjà retenus pour les demandes et les écarts. |
| Tableur Google | Abandonné : le back-office le remplace. |
| Chèques et espèces | La trésorière marque le règlement comme reçu dans le back-office, pour un chèque comme pour des espèces. C'est ce geste qui valide l'adhésion, pas l'état transmis par HelloAsso. |
| Payeur et adhérent | Considérés comme la même personne. L'e-mail du payeur reste porté par l'adhésion ; il ne remplace jamais l'e-mail déjà connu d'un responsable. |
| Mise à jour des fiches | La règle actuelle (nom écrasé, e-mail jamais mis à jour) n'est pas voulue. À repenser pour le back-office : voir les questions ouvertes. |
| Établissement non reconnu | Le formulaire propose une option « Autre » avec un champ de saisie. Le site conserve la saisie et la signale dans le back-office au lieu de la perdre. |
| Doublons | Fusion d'office sur les correspondances fortes. Dans les autres cas, décision humaine, le site proposant le sens de la fusion. |
| Notifications d'écart | Le mécanisme actuel (case à cocher, lancement manuel) est à repenser pour un vrai back-office. Traité à l'étape des maquettes. |
| Personne exclue qui revient | Le suivi repart de zéro : compteur de notifications remis à zéro, la personne est de nouveau traitée normalement. |
| Invitation au canal Adhérents | Une seule fois par personne, pas chaque année. |

### e. Périmètre WhatsApp (décision du 29 novembre 2026)

Les workflows 5 à 8 (contrôle des canaux, demandes, invitations, notifications d'écart) sortent de la conception du site pour l'instant : leurs règles restent dans les workflows et ne sont ni reprises dans le backend, ni dotées d'écrans. Les sections qui les décrivent plus haut sont conservées pour mémoire.

Le site doit seulement **remplacer NocoDB dans ces workflows** : mêmes données stockées, et une API offrant les lectures et écritures listées au point b. Les règles 16 à 20 du tableau a, la variante « état brut » et les décisions sur l'exclusion automatique, l'invitation et la personne exclue qui revient ne s'appliquent donc pas au site à ce stade.

### f. Questions encore ouvertes

1. **Accès à l'API HelloAsso** : le rapprochement hebdomadaire demande des identifiants d'API, à créer côté HelloAsso. Décidé le 2 décembre 2026 : ils sont fournis au backend par variable d'environnement, jamais saisis dans l'administration ni stockés en base. Reste à les créer.
2. **Droit de la trésorière** : décidé, il se déduit du mandat de trésorier ou de trésorier adjoint de l'année en cours, sans rôle supplémentaire.
3. **Mise à jour des fiches par une nouvelle adhésion** : décidé le 1er décembre 2026 — si l'e-mail du payeur est celui d'un parent de la fiche, les différences s'appliquent directement, avec trace au journal d'audit ; sinon, une notification ne modifie aucun champ déjà rempli et toute différence apparaît dans le back-office comme une modification proposée, à accepter ou refuser.
