# Registre des traitements

Registre de l'ALPE au sens de l'article 30 du RGPD, pour l'usage interne de l'association. Il reprend les traitements de la [politique de confidentialité](pages-legales/politique-de-confidentialite.md), dont il est la version détaillée. Les durées viennent de `modele-donnees.md`, « Conservation des données personnelles », et sont appliquées chaque jour par le site.

## Responsable du traitement

- ALPE, Association Locale de Parents d'Élèves de Plaisance du Touch, association loi 1901. Siège : Mairie, rue Maubec, 31830 Plaisance-du-Touch.
- Représentant : [à compléter : président de l'année].
- Délégué à la protection des données : aucun, l'association n'y est pas tenue. Les demandes passent par le formulaire de contact du site.

## Mesures de sécurité communes

Hébergement du site et de sa base dans l'Union européenne ; connexion par lien reçu par e-mail ou par Google, sans mot de passe ; droits vérifiés par le serveur à chaque requête et tirés des mandats en cours ; journal d'audit de chaque écriture, sans nom ni adresse ; base de données jamais exposée ; sauvegardes chiffrées avant de quitter le serveur, la clé privée restant hors du serveur et de Google ; mises à jour de sécurité suivies en intégration continue (`objectifs-techniques.md`, « Sécurité »).

## Sous-traitants et transferts hors de l'Union européenne

| Sous-traitant | Service | Données | Lieu |
| --- | --- | --- | --- |
| [à compléter : hébergeur] | Serveur du site, de sa base et des sauvegardes locales | Toutes celles du registre | Union européenne |
| HelloAsso | Encaissement des adhésions | Traitements 1 et 2 | Selon son contrat |
| Google (Google Workspace pour les associations) | Relais SMTP : envoi des e-mails du site | Adresse du destinataire et contenu : liens de connexion, messages de contact (traitements 7 et 8), autres e-mails du site | Union européenne ou hors de celle-ci |
| Google (Google Workspace pour les associations) | Google Drive : copie des sauvegardes, 90 jours | Toutes celles de la base, chiffrées avant l'envoi : Google n'a pas la clé | Union européenne ou hors de celle-ci |
| Google | Connexion des bénévoles qui la choisissent | Identité du compte Google (traitement 8) | Union européenne ou hors de celle-ci |

- **Transfert** : l'édition pour les associations ne permet pas de choisir le lieu de stockage. Les données confiées à Google peuvent donc être traitées hors de l'Union européenne, notamment aux États-Unis.
- **Garantie** : les clauses contractuelles types de la Commission européenne, prévues par l'[avenant de Google sur le traitement des données](https://cloud.google.com/terms/data-processing-addendum). Vérifier dans la console d'administration qu'il s'applique au compte de l'association, et en garder une copie.
- **Durée dans les sauvegardes** : une donnée effacée du site y reste environ 90 jours.

## Traitements

### 1. Adhésions et familles

- **Finalité** : gérer les adhésions, les familles adhérentes et leurs parents, relancer les règlements, signaler les doubles adhésions.
- **Base légale** : exécution du contrat d'adhésion.
- **Personnes** : parents et responsables des familles adhérentes ; enfants, sans identité.
- **Données** : nom, prénom, e-mail, téléphone des parents ; rang, établissement et niveau des enfants ; adhésions (date, statut, mode de règlement, tarif, montants, règlement reçu, e-mail du payeur, référence HelloAsso, commentaire interne) ; notes internes de la famille.
- **Destinataires** : bureau et trésorerie de l'année ; HelloAsso pour les adhésions qu'il encaisse.
- **Durée** : 3 ans après la fin de la dernière année adhérée. Un parent qui a encore un mandat ou mène une liste reste, sans famille, jusqu'au terme de sa propre durée.

### 2. Notifications HelloAsso

- **Finalité** : enregistrer les adhésions payées en ligne, rejouer une notification en erreur, rapprocher chaque semaine avec HelloAsso.
- **Base légale** : exécution du contrat d'adhésion.
- **Personnes** : payeurs et parents.
- **Données** : le corps complet de chaque notification (nom, e-mail, montants, références).
- **Destinataires** : bureau et trésorerie.
- **Durée** : 12 mois après réception.

### 3. Forum des métiers

- **Finalité** : trouver des intervenants parmi les parents.
- **Base légale** : consentement, en renseignant le métier.
- **Données** : métier et suivi de la prise de contact.
- **Destinataires** : bureau.
- **Durée** : avec la fiche du parent.

### 4. Équipe et mandats

- **Finalité** : tenir les fonctions de l'année, en tirer les droits du site, présenter l'équipe sur le site public.
- **Base légale** : intérêt légitime pour les fonctions ; consentement, redemandé chaque année, pour l'affichage public du nom et de la photo.
- **Personnes** : membres du bureau et du conseil d'administration.
- **Données** : fonction, instance, année, établissement pour une vice-présidence, adresse de fonction, accord d'affichage, photo facultative, notes internes.
- **Destinataires** : bureau ; public pour le nom et la photo avec accord.
- **Durée** : fonctions sans limite, comme archive, sans coordonnées ; la fiche d'une personne sans famille, 3 ans après la fin de son dernier mandat ; la photo envoyée par la personne ou un admin, jusqu'à son retrait et au plus tard à la fin du mandat ou de son année.

### 5. Élections des représentants de parents

- **Finalité** : constituer les listes ALPE, suivre les candidatures et les résultats.
- **Base légale** : intérêt légitime de l'association.
- **Personnes** : candidats, adhérents ou non.
- **Données** : nom, prénom, rôle, résultat, lien vers la fiche quand la personne est connue, notes.
- **Destinataires** : bureau ; la tête de liste pour sa liste.
- **Durée** : résultats sans limite ; un candidat non rattaché à une fiche, 1 an après la fin de l'année de sa liste.

### 6. Présences aux réunions

- **Finalité** : connaître la participation aux assemblées et réunions internes.
- **Base légale** : exécution du contrat d'adhésion.
- **Données** : présence d'un responsable à un événement interne.
- **Destinataires** : bureau.
- **Durée** : avec la fiche du responsable.

### 7. Messages de contact

- **Finalité** : répondre aux visiteurs et les orienter vers la bonne action ou le bon établissement.
- **Base légale** : intérêt légitime.
- **Personnes** : visiteurs du site.
- **Données** : nom, e-mail, sujet, message, date, état du traitement.
- **Destinataires** : éditeurs et bureau ; les adresses de contact de l'action ou de la liste concernée ; Google, qui achemine l'e-mail.
- **Durée** : 12 mois après traitement.

### 8. Comptes du site

- **Finalité** : réserver l'administration aux bénévoles et « Ma famille » aux parents.
- **Base légale** : intérêt légitime.
- **Personnes** : bénévoles et parents qui se connectent.
- **Données** : e-mail, nom affiché, rôle, lien vers une fiche, dernière connexion, sessions ; jetons d'API des programmes.
- **Destinataires** : admins techniques ; Google, qui achemine les liens de connexion et connecte les bénévoles qui choisissent leur compte Google.
- **Durée** : compte désactivé après 2 ans sans connexion, supprimé un an plus tard ; jeton, 1 an après son expiration ou sa révocation.

### 9. Canaux WhatsApp

- **Finalité** : réserver les canaux de l'association à leur population (adhérents de l'année, bureau, conseil, têtes de liste), par les automatismes de l'association.
- **Base légale** : intérêt légitime.
- **Personnes** : personnes qui demandent à rejoindre un canal ou y figurent sans y être attendues.
- **Données** : nom affiché et téléphone, canal, date, statut de la demande ou de l'écart.
- **Destinataires** : admins techniques et automatismes de l'association.
- **Durée** : 12 mois.

### 10. Journal d'audit et tâches planifiées

- **Finalité** : sécurité, traçabilité des modifications et des connexions.
- **Base légale** : intérêt légitime.
- **Données** : identifiant de l'auteur (compte ou jeton), date, action, objet ; jamais un nom ni une adresse.
- **Destinataires** : admins techniques.
- **Durée** : journal, 3 ans ; exécutions des tâches planifiées, 12 mois.

### 11. Mesure d'audience

- **Finalité** : connaître la fréquentation des pages publiques.
- **Base légale** : intérêt légitime, mesure exemptée de consentement : elle remplit les conditions de la CNIL (`objectifs-techniques.md`, « Protection des données »).
- **Personnes** : visiteurs des pages publiques.
- **Données** : page, site d'origine, appareil, navigateur, pays ; ni cookie ni identifiant persistant.
- **Destinataires** : admins techniques ; Umami tourne sur le serveur du site.
- **Durée** : 13 mois, effacés chaque jour par le service `umami-db` (`deploiement.md`). Refus depuis la page « Mesure d'audience » du site, ou par le réglage « Ne pas me suivre » du navigateur.

## Hors registre

- L'archive annuelle ne contient que des décomptes, regroupés en dessous de 5 : aucune donnée personnelle.

Dernière mise à jour : 27 décembre 2026.
