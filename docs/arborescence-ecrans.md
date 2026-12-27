# Arborescence et écrans

Proposition du 30 novembre 2026, à valider. Ce document liste les pages du site public et les écrans du back-office, puis en déduit les maquettes à produire. Il s'appuie sur `site-actuel.md`, `modele-donnees.md` et les décisions d'`architecture.md`.

## 1. Site public

### Menu principal

Quatre entrées, comme aujourd'hui, plus un accès direct à l'agenda et aux actualités, qui sont les contenus les plus consultés.

| Entrée | Adresse | Contenu |
| --- | --- | --- |
| L'association | `/association` | Présentation, valeurs, histoire, cotisation |
| ↳ L'équipe | `/association/equipe` | Bureau et conseil d'administration de l'année, d'après les mandats |
| ↳ Informations pratiques | `/association/informations-pratiques` | Liens utiles : calendrier scolaire, mairie, restauration |
| Les établissements | `/etablissements` | Liste filtrable par type |
| ↳ Fiche | `/etablissements/<nom>` | Voir ci-dessous |
| Nos actions | `/actions` | Présentation des actions |
| ↳ Fiche | `/actions/<nom>` | Voir ci-dessous |
| Actualités | `/actualites` | Liste filtrable par action et par établissement |
| ↳ Article | `/actualites/<titre>` | |
| Agenda | `/agenda` | Événements publics à venir, puis passés |
| ↳ Événement | `/agenda/<titre>` | Avec export iCalendar |
| Adhésion | `/adhesion` | Bouton mis en avant dans l'en-tête |

Hors menu, en pied de page : Contact (`/contact`), Mentions légales, Politique de confidentialité, Accessibilité, Plan du site (`/plan-du-site`, depuis le lot 7 : le second système de navigation que demande le RGAA), Connexion. Pour une personne connectée, « Connexion » devient « Administration » si un écran lui en est ouvert, « Mon compte » sinon (décidé le 27 décembre 2026).

### Contenu des pages à gabarit

**Accueil.** Accroche et appel à l'adhésion ; chiffres clés ; les actions ; prochains rendez-vous ; dernières actualités ; les établissements ; bandeau d'adhésion.

**Fiche établissement.** Nom complet, type, commune ; photo ; direction, adresse, téléphone, e-mail, site web, horaires, effectifs ; informations complémentaires ; les représentants ALPE de l'année, selon ce que la liste a choisi de publier (rien, la tête de liste, ou la liste complète ; noms complets ou prénom et initiale) ; bouton « Contacter la liste ALPE », qui ouvre le formulaire de contact prérempli ; dernières actualités de l'établissement.

**Fiche action.** Résumé et page descriptive ; chiffres clés ; prochains rendez-vous de l'action ; dernières actualités de l'action ; bouton « Écrire à l'équipe », qui ouvre le formulaire de contact prérempli.

**Adhésion.** Pourquoi adhérer ; montant de la cotisation de l'année ; bouton vers le formulaire HelloAsso de la bonne année ; règlement par chèque ou espèces. Le texte et le bouton suivent le calendrier : jusqu'au 30 juin, adhésion à l'année en cours ; à partir du 1er juillet, adhésion à l'année suivante.

**Contact.** Nom, e-mail, sujet, message. Le sujet est une action, un établissement ou un sujet général, et détermine les destinataires.

### Ce qui change par rapport au site actuel

| Aujourd'hui | Demain |
| --- | --- |
| « Actualités » et « Événements » présents deux fois dans le menu | Une seule fois |
| Barre supérieure avec réseaux sociaux, liens et connexion | Supprimée : réseaux et connexion passent en pied de page |
| « Événements » | Renommé « Agenda » |
| Inscription libre, mot de passe perdu, gestion du foyer | Supprimés : connexion par lien magique ou Google, comptes créés par un administrateur |
| « Mon compte » du WordPress | Remplacé par une page « Mon compte », décrite plus bas |
| Formulaire d'adhésion du WordPress et ses sous-pages | Supprimés : l'adhésion se fait sur HelloAsso |
| Page « Infos têtes de listes », hors menu | Reprise en brouillon, sous `/infos-tetes-de-liste` : Julien décide de sa publication. En attendant, son ancienne adresse mène aux établissements |
| Équipe et délégués saisis à la main dans des pages | Affichés d'après les mandats et les listes |
| Mentions légales et confidentialité : liens vides | Pages réelles, plus une déclaration d'accessibilité |
| Bandeau cookies avec un seul bouton « OK » | Supprimé : aucun traceur soumis à consentement |
| Commentaires sous les articles | Supprimés |
| Vues mois et jour de l'agenda | Une liste chronologique, suffisante pour quelques événements par an |
| Recherche dans l'en-tête | Reportée après la mise en ligne |

Toutes les anciennes adresses sont redirigées vers leur équivalent.

### Espace adhérent

Un parent adhérent se connecte avec l'e-mail de son adhésion, par lien magique, sans inscription préalable. Il accède à une page **Ma famille** (`/ma-famille`) :

- l'état de son adhésion pour l'année, sans le montant payé, et le bouton pour adhérer ou renouveler selon le calendrier ;
- les deux parents et les enfants, que le parent modifie lui-même : coordonnées, établissement et niveau d'un enfant, ajout ou retrait d'un enfant. Il est précisé que le téléphone sert à l'ajout aux groupes WhatsApp ;
- le compte associé à chaque parent, et un bouton « Inviter le parent 2 » tant que celui-ci n'a pas de compte ;
- un lien pour rejoindre le groupe WhatsApp des adhérents, affiché quand la famille a la qualité d'adhérent et que le lien est renseigné dans les réglages. C'est un simple lien : le site ne vérifie rien, la demande est validée par le workflow externe ;
- un rappel de la durée de conservation de ses données et un lien vers la politique de confidentialité.

Un parent dont la famille n'est plus adhérente peut toujours se connecter, tant que ses données sont conservées : la page lui propose de réadhérer. Aucun autre contenu n'est réservé aux adhérents à la mise en ligne.

### Mon compte

Toute personne connectée, bénévole ou parent, a une page **Mon compte** (`/mon-compte`), ouverte depuis le menu de l'administration et depuis « Ma famille » (décidé le 27 décembre 2026) :

- son nom, qu'elle modifie ; son adresse e-mail, que seule l'association change ;
- ses accès, avec l'origine de chacun : rôle, mandat, liste ou famille ;
- pour les titulaires d'un mandat de l'année ou de la suivante : l'accord d'affichage de chaque mandat et la photo de la page « L'équipe », sans validation du bureau ;
- sa dernière connexion, « Me déconnecter » et « Me déconnecter partout » ;
- la durée de conservation de son compte et le moyen d'exercer ses droits.

Sans mandat, pas de photo : aucune page ne la montrerait.

## 2. Back-office

Sous `/admin`, en français, utilisable sur téléphone. Dans l'interface, cet espace s'appelle « Administration » : le mot « back-office » n'apparaît jamais à l'écran. Le groupe d'écrans réservé à l'admin technique s'y appelle « Technique ». Le menu n'affiche que ce que la personne a le droit de faire. Chaque groupe y porte un titre précédé d'un emoji (📝 Contenu, 👪 Adhésions, 🗳️ Délégués, 🤝 Association, 🛠️ Technique), ses écrans en retrait dessous : une exception à la règle du design system sur les emojis, limitée à ce menu (décidé le 27 décembre 2026). Les groupes forment un accordéon : seul celui de la page en cours est déplié, en ouvrir un replie l'autre, et tous sont repliés sur le tableau de bord, sauf si la personne n'en a qu'un (décidé le 27 décembre 2026). La gestion s'y répartit en trois groupes : « Adhésions » (adhésions de l'année, familles, modifications proposées, doublons, relances, HelloAsso), « Délégués » (élections) et « Association » (équipe et mandats, années scolaires, présences, archive annuelle).

### Qui voit quoi

| Profil | Origine du droit | Accès |
| --- | --- | --- |
| Éditeur | Rôle attribué | Contenu éditorial |
| Trésorerie | Mandat de trésorier ou de trésorier adjoint de l'année | Adhésions et familles |
| Bureau | Mandat au bureau de l'année | Toute la gestion |
| Responsable d'une action | Rôle de responsable sur l'action | Page, événements et actualités de son action ; messages reçus pour elle |
| Tête de liste | Rôle de tête de liste sur une liste électorale de l'année | Liste et candidats de son établissement, dans « Élections » (la fiche de l'établissement s'y résume, avec un lien vers sa page publique) ; messages reçus pour lui |
| Admin technique | Rôle attribué | Tout, plus l'administration |

Les trois profils déduits (bureau, responsable d'action, tête de liste) ont été validés le 2 décembre 2026.

### Contenu éditorial

| Écran | Ce qu'on y fait |
| --- | --- |
| Tableau de bord | Dans cet ordre : messages à traiter, brouillons en cours et prochains événements, adhésions et alertes de gestion selon les droits |
| Actualités | Liste, filtres, création, édition, publication, aperçu avant publication |
| Agenda | Événements publics et internes, lieu, catégorie, mention d'état |
| Pages | Arborescence des pages de fond, édition |
| Actions | Page descriptive, chiffres clés, adresses de contact, commission |
| Établissements | Fiche publique : noms, coordonnées, horaires, photo |
| Médiathèque | Téléversement d'images, de documents et d'enregistrements sonores, texte alternatif ou transcription, légende, crédit, recherche. Sur ordinateur, six fichiers par ligne, quatre quand un fichier est ouvert à côté ; deux sur téléphone (décidé le 27 décembre 2026) |
| Messages de contact | Boîte de réception, marquer comme traité |

L'**éditeur de contenu** est commun aux actualités, pages, actions et événements : titres, gras, liens, listes, image avec légende, document à télécharger, enregistrement sonore, encart, tableau, colonnes.

### Gestion

| Écran | Ce qu'on y fait |
| --- | --- |
| Adhésions de l'année | Suivi : validées, en attente, règlements à recevoir, doubles adhésions, établissements « Autre » à traiter. Marquer un chèque ou des espèces comme reçus. Saisie manuelle d'une adhésion |
| Familles | Recherche ; fiche d'une famille : parents, enfants, historique des adhésions, qualité d'adhérent, notes |
| Modifications proposées | File des différences relevées à l'adhésion quand le payeur n'a pas été reconnu par son e-mail : accepter ou refuser. Les autres différences s'appliquent directement. Un texte explique pourquoi une validation est demandée : ouvert à la première visite, il se replie ensuite derrière une bulle d'info ; le navigateur s'en souvient, sans cookie (décidé le 27 décembre 2026) |
| Doublons | Groupes détectés, sens de fusion proposé, puis la fiche finale : la personne, sa famille et ce qui s'y rattache, tels que la fusion les laissera. Chaque champ s'y corrige avant de confirmer, et les valeurs qui diffèrent y sont proposées (décidé le 27 décembre 2026). Sans correction, la fiche conservée l'emporte ; une fusion ne s'annule pas et s'inscrit au journal d'audit |
| Relances | Familles à renouveler ou non réadhérentes ; candidats d'une liste sans cotisation |
| Équipe et mandats | Mandats de l'année par instance, accord d'affichage, ordre, photo, reconduction d'une année sur l'autre. Sans accord d'affichage, la personne garde ses droits mais n'apparaît pas sur le site |
| Élections | Par établissement et par année : liste, candidats, résultats, adresses de contact, réglage de publication des élus sur le site. Les résultats ne sont pas publiés sur la fiche : ils sont annoncés par une actualité |
| Forum des métiers | Métiers déclarés par les parents et suivi des prises de contact. Hors première version : première évolution mineure après la mise en ligne |
| Présences | Émargement d'un événement interne |
| Années scolaires | Dates, cotisation, campagne HelloAsso |
| Archive annuelle | Consulter une année, générer celle qui s'achève, saisir une année passée |
| HelloAsso | Notifications reçues et leur résultat, rejouer une notification en erreur, derniers rapprochements |

### Administration

| Écran | Ce qu'on y fait |
| --- | --- |
| Comptes | Créer un compte, attribuer un rôle, lier à un responsable, désactiver, remplacer ou retirer la photo d'un membre de l'équipe |
| Jetons d'API | Créer, limiter à une portée, révoquer ; adresse de notification à donner à HelloAsso |
| Journal d'audit | Qui a fait quoi, filtres |
| Redirections | Anciennes adresses et leur destination |
| Réglages | Adresse de contact générale, réseaux sociaux, identité de l'association, lien d'invitation du groupe WhatsApp des adhérents |

Aucun écran pour les canaux de messagerie.

## 3. Maquettes à produire

Chaque maquette est présentée en version téléphone et en version ordinateur, à partir du design system. Ordre proposé : d'abord ce que voient les familles, ensuite ce qu'utilisent les bénévoles au quotidien.

| Série | Maquettes |
| --- | --- |
| **A. Site public** | 0. Ma famille (espace adhérent) · 1. Accueil · 2. En-tête, menu sur téléphone et pied de page · 3. Fiche établissement · 4. Fiche action · 5. Liste des actualités et article · 6. Agenda et événement · 7. Adhésion · 8. Contact · 9. L'équipe · 10. Page de fond |
| **B. Back-office éditorial** | 11. Connexion · 12. Tableau de bord et navigation · 13. Liste de contenus · 14. Éditeur de contenu · 15. Médiathèque · 16. Messages de contact |
| **C. Gestion** | 17. Adhésions de l'année · 18. Fiche famille · 19. Modifications proposées · 20. Doublons · 21. Équipe et mandats · 22. Élections d'un établissement · 23. Notifications HelloAsso |

Les écrans d'administration et les écrans de gestion restants suivent les mêmes gabarits (liste, fiche, formulaire) et ne demandent pas de maquette propre.

### État des maquettes

Les maquettes sont dans l'artefact « ALPE Site 2027 — Maquettes » : https://claude.ai/artifact/8f7ih11S64tBi3mn11aMjD

| Maquette | État |
| --- | --- |
| 0. Ma famille | Validée le 1er décembre 2026 |
| 1. Accueil | Validée le 30 novembre 2026 |
| 3. Fiche établissement | Validée le 30 novembre 2026 ; réglage de publication des élus, choisi liste par liste, validé le 1er décembre 2026 |
| 4. Fiche action | Validée le 30 novembre 2026 |
| 7. Adhésion | Validée le 30 novembre 2026 |
| 11. Connexion | Validée le 1er décembre 2026 |
| 12. Tableau de bord et navigation | Validée le 1er décembre 2026 |
| 13. Liste de contenus | Validée le 1er décembre 2026 |
| 14. Éditeur de contenu | Validée le 1er décembre 2026 |
| 17. Adhésions de l'année | Validée le 1er décembre 2026 |
| 18. Fiche famille | Validée le 1er décembre 2026 |
| 22. Élections d'un établissement | Validée le 1er décembre 2026 |
| 2. En-tête, menu sur téléphone et pied de page | En-tête et pied de page validés avec les pages qui les portent ; menu ouvert sur téléphone validé le 2 décembre 2026 |
| 5. Liste des actualités et article | Validée le 1er décembre 2026 |
| 6. Agenda et événement | Validée le 1er décembre 2026 |
| 8. Contact | Validée le 1er décembre 2026 |
| 9. L'équipe | Validée le 1er décembre 2026 ; chaque personne a une bulle pour sa photo, remplacée par l'initiale du prénom si la photo manque |
| 10. Page de fond | Validée le 1er décembre 2026 |
| 15. Médiathèque · 19. Modifications proposées · 20. Doublons · 21. Équipe et mandats · 23. Notifications HelloAsso | Validées le 2 décembre 2026, en version ordinateur |
| 16. Messages de contact | Validée le 2 décembre 2026, en version ordinateur |

## Points à valider

1. **Le menu principal** : six entrées, avec « Agenda » et « Actualités » au premier niveau et « Contact » en pied de page. Validé le 2 décembre 2026.
2. ~~Aucun espace adhérent à la mise en ligne~~ : décidé le 30 novembre 2026, une page « Ma famille » est livrée dès la mise en ligne.
3. **Les profils déduits** : bureau (toute la gestion), responsable d'action et tête de liste (leur périmètre seulement). Validé le 2 décembre 2026.
4. ~~Résultats des élections sur la fiche publique d'un établissement~~ : décidé le 2 décembre 2026, la fiche ne les affiche pas. Les résultats sont annoncés par une actualité rattachée à l'établissement, qui remonte donc dans les dernières actualités de sa fiche. Ils restent saisis dans l'écran « Élections » pour l'archive de l'association.
5. **Agenda en liste seule**, sans vues mois et jour, et **recherche reportée**. Validé le 2 décembre 2026.
6. ~~Écran « Forum des métiers » dès la mise en ligne~~ : décidé le 2 décembre 2026, l'écran n'est pas dans la première version. Il est prévu comme première évolution mineure, juste après la mise en ligne, sans attendre les autres outils des temps forts. D'ici là, le métier et le suivi se lisent et se modifient sur la fiche de chaque famille.
7. **L'ordre des maquettes** et la liste des 23. Validé le 2 décembre 2026.
