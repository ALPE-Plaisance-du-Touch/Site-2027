# Site 2027 — ALPE Plaisance du Touch

Refonte complète du site [alpe-plaisance.org](https://alpe-plaisance.org/) (actuellement sous WordPress), développée en interne et sans CMS pour l'année 2027.

ALPE est l'Association Locale de Parents d'Élèves de Plaisance du Touch (loi 1901, fondée en 1987), présente dans douze établissements, de la maternelle au lycée.

## Objectifs

- Un site vitrine que les bénévoles mettent à jour eux-mêmes depuis un back-office maison.
- Un socle capable de devenir l'outil de gestion de l'association : adhésions, comptabilité, listes de diffusion.
- Sécurité, accessibilité, performance, mobile et protection des données traités dès la conception.

## Documentation

| Document | Contenu |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | Vision, décisions, paliers, lots, questions ouvertes |
| [docs/objectifs-techniques.md](docs/objectifs-techniques.md) | Cibles de sécurité, d'accessibilité, de performance, de RGPD et leur vérification |
| [docs/modele-donnees.md](docs/modele-donnees.md) | Modèle de données du site : contenu éditorial et gestion |
| [docs/regles-metier-workflows.md](docs/regles-metier-workflows.md) | Règles relevées dans les workflows n8n actuels, décisions prises |
| [docs/modele-donnees-existant.md](docs/modele-donnees-existant.md) | Structure de la base NocoDB à reprendre |
| [docs/etude-editeurs.md](docs/etude-editeurs.md) | Comparatif des éditeurs de texte riche |
| [docs/deploiement.md](docs/deploiement.md) | Variables, déploiement, sauvegardes, restauration |
| [docs/site-actuel.md](docs/site-actuel.md) | Inventaire du WordPress à remplacer |
| [design-system/README.md](design-system/README.md) | Charte : ton éditorial, couleurs, typographie, composants |

## Structure du dépôt

| Dossier | Contenu |
| --- | --- |
| `src/frontend/` | Site public et back-office : Next.js (App Router) |
| `src/backend/` | API REST : Fastify, description OpenAPI |
| `design-system/` | Copie figée du design system ALPE (v1.2) : tokens, sources des composants, kit UI, logos |
| `docs/` | Documents de conception |

Les deux applications sont indépendantes : chacune a son `package.json` et son fichier de verrouillage.

## Développement

Prérequis : Node 24, pnpm et Docker.

```bash
# PostgreSQL (port 5433) et Mailpit (e-mails piégés, http://localhost:8026)
pnpm db:up

# Backend, sur http://127.0.0.1:4000
cd src/backend
pnpm install
cp .env.example .env
pnpm db:deploy   # crée ou met à jour les tables
pnpm db:demo     # crée des comptes et des données de démonstration
pnpm dev

# Frontend, sur http://localhost:3000
cd src/frontend
pnpm install
cp .env.example .env.local
pnpm dev
```

`http://127.0.0.1:4000/api/ready` répond `{"status":"ready"}` quand le backend joint la base. `pnpm db:down`, à la racine, arrête les services et garde les données.

Après une modification de `src/backend/prisma/schema.prisma`, `pnpm db:migrate` (dans `src/backend`) crée la migration et l'applique.

Les comptes de démonstration (`admin@example.org`, `editeur@example.org`, `lecteur@example.org`, `bureau@example.org`, dont les droits viennent d'un mandat, et `desactive@example.org`, désactivé) se connectent sur `http://localhost:3000/connexion`, par un lien reçu dans Mailpit. Hors démonstration, `pnpm db:seed` crée le premier administrateur à partir de `FIRST_ADMIN_EMAIL`, et ne fait rien s'il en existe déjà un.

Un agent IA se connecte au serveur MCP, `http://localhost:3000/api/mcp`, avec un jeton d'API, créé dans l'administration (« Technique », puis « Jetons d'API »). Avec Claude Code :

```bash
claude mcp add --transport http alpe http://localhost:3000/api/mcp --header "Authorization: Bearer <jeton>"
```

La branche `dev-j` est déployée à chaque push sur https://dev-j.site.alpe-plaisance.org, avec les mêmes comptes de démonstration ; ses e-mails restent dans un Mailpit protégé par mot de passe (voir [docs/deploiement.md](docs/deploiement.md)).

Les ports des services sont choisis pour cohabiter avec un autre projet. Si les ports 3000 et 4000 sont eux aussi pris :

- backend : changer `PORT` (par exemple 4100) et `PUBLIC_SITE_URL` (`http://localhost:3100`) dans `src/backend/.env` ;
- frontend : changer `BACKEND_URL` (`http://127.0.0.1:4100`) et `BASE_URL` (`http://localhost:3100`) dans `src/frontend/.env.local`, puis lancer `pnpm dev --port 3100`.

Vérifications avant de proposer une modification, avec les services démarrés :

```bash
pnpm check              # depuis la racine : types, tests, lint et build des deux applications
pnpm test:e2e           # parcours dans un navigateur et accessibilité
pnpm test:performance   # poids et rapidité des pages publiques
```

Les deux dernières commandes demandent, une seule fois, `pnpm exec playwright install chromium` dans `src/frontend`. Elles utilisent leurs propres ports et leur propre base.

La politique CSP est assouplie avec `pnpm dev` (rechargement à chaud) : pour vérifier la politique réelle, lancer `pnpm build` puis `pnpm start` dans `src/frontend`.

## Design system

La source de vérité est l'artefact « ALPE Design System ». Le dossier `design-system/` en est une copie figée : ne pas le modifier à la main, le resynchroniser depuis l'artefact quand une nouvelle version est publiée.

## Licence

Apache 2.0, voir [LICENSE](LICENSE).
