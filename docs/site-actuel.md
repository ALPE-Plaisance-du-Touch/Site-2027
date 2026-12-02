# Inventaire du site actuel

Relevé du 27 novembre 2026 sur https://alpe-plaisance.org/ (WordPress, Yoast SEO, The Events Calendar). Sert de base au périmètre de la refonte.

Pages non lues lors du relevé (contenu à vérifier) : les quatre pages d'action hors « Représentation des parents », les 12 fiches établissement, l'espace adhérent (`/mon-compte/*`), le formulaire d'adhésion et ses sous-pages, `/infos-tetes-de-listes/`.

## Navigation

Barre supérieure : Actualités, Événements, Contact, Se connecter, Facebook, recherche.

- **L'association** `/lassociation/`
  - Présentation, Actualités `/actualites/`, Événements `/events/`, L'équipe ALPE `/lassociation/lequipe-alpe/`, Informations pratiques `/lassociation/informations-pratiques/`, Contact `/lassociation/contact/`
- **Les établissements** `/les-etablissements/` — fiches sous `/etablissement/<slug>/`
  - Maternelles : La Rivière, Le Blé en Herbe, Marcel Pagnol, Pauline Kergomard, Trois Pommes
  - Élémentaires : Alphonse Daudet, Jacques Prévert, La Rivière, Marcel Pagnol
  - Collèges : Galilée (La Salvetat), Jules Verne
  - Lycée : Françoise (Tournefeuille)
- **Nos actions** `/nos-actions/`
  - Représentation des parents, Actions éco-citoyennes, Bourse aux vêtements, Forum des métiers et des formations, Commission cantine
- **Adhésion** `/adhesion/`

## Types de contenu

| Type | Volume | Remarques |
| --- | --- | --- |
| Pages | 25 | dont 4 hors menu |
| Articles | plus de 20 (2 pages de pagination) | 3 à 8 par an, pics en janvier-février et septembre ; catégories par action et par établissement |
| Événements | 2 à venir | The Events Calendar : vues liste / mois / jour, export ICS, abonnement Google et Outlook, lieux et organisateurs |
| Établissements | 12 | type de contenu dédié |
| Élus | non lu | type de contenu dédié, taxonomie « rôle », lié aux établissements |
| Adhésions | non lu | type de contenu de gestion, non indexé |

L'équipe (conseil d'administration, têtes de listes) est saisie en dur dans une page.

## Fonctionnalités dynamiques

- **Contact** : formulaire (nom, e-mail, sujet parmi 6 options, message).
- **Comptes** : connexion, inscription, mot de passe perdu.
- **Espace adhérent** : `/mon-compte/` avec gestion du foyer (ajout de parents et d'enfants).
- **Adhésion** : paiement via HelloAsso (10 € par famille, carte en ligne ou chèque remis à un membre du bureau).
- **Agenda** : voir ci-dessus.
- **Recherche** : recherche WordPress native.
- Pas de newsletter, pas de carte intégrée, pas de vidéo, français uniquement.

## Contacts publiés

Adresses par rôle (président, trésorier, secrétaire, communication, site web, vice-présidence école, commission bourse), une adresse par établissement, et une adresse Yahoo pour le forum des métiers. Réseaux : Facebook, Instagram, LinkedIn (forum des métiers).

## Défauts à corriger dans la refonte

- « Mentions légales » et « Politique de confidentialité » : liens vides (`href="#"`), aucune page réelle.
- Page « Représentation des parents » : contenu « A rédiger… ». Page « Nos actions » : aucune introduction.
- Page équipe : plusieurs liens « Écrire » cassés, un nom orthographié de deux façons, un doublon.
- Pied de page : copyright 2022.
- Agenda : un événement passé reste affiché comme à venir.
- Bannière cookies sans choix réel (bouton « OK » seul).
- Nom du lycée : « Françoise » sur le site ; le nom complet est « Lycée Polyvalent Marie-Louise Dissard-Françoise ».
