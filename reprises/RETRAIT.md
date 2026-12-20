# Retrait du code des reprises

Le code des reprises ne sert qu'une fois. Cette fiche dit comment le retirer pour alléger le dépôt et l'API.

## Quand

Après la mise en ligne (lot 7), une fois les deux reprises définitives faites et contrôlées, et NocoDB éteint. Tant que NocoDB tourne, une reprise peut encore devoir être rejouée : ne rien retirer avant.

Ce qui reste, car ce n'est pas du code de reprise :

- les redirections et leur écran ;
- la portée `media:write` ;
- les variables `RATE_LIMIT_MAX` et `JOBS_ENABLED` ;
- les données reprises, dont les paires « Ne pas fusionner ».

## Étapes, dans l'ordre

Chaque étape a sa recherche, à lancer à la racine du dépôt. Elle ne doit plus rien trouver une fois l'étape faite, sauf dans `aidd_docs/tasks/`, qui garde l'historique.

### 1. Les jetons et les journaux

1. Dans « Jetons d'API », sur chaque environnement : aucun jeton actif ne porte « Reprendre l'historique » (`import:write`). Révoquer ceux qui restent.
2. Supprimer `reprises/.env` et `reprises/state/`, qui ne sont pas versionnés. Les journaux contiennent des identifiants de NocoDB.

### 2. Le dossier `reprises/` et les fichiers qui le nomment

Supprimer le dossier `reprises/`, sauf cette fiche : elle sert encore à l'étape 3 et part à la fin. Puis :

```sh
git grep -n "reprises" -- . ':!aidd_docs/tasks/'
```

| Fichier | Quoi retirer |
| --- | --- |
| `package.json` (racine) | `&& pnpm --dir reprises typecheck && pnpm --dir reprises test` dans le script `check` |
| `.github/workflows/ci.yml` | Le job `reprises` |
| `.github/dependabot.yml` | L'entrée `directory: /reprises` et son groupe `reprises` |
| `.claude/settings.json` | Les règles `Read(reprises/.env)` et `Read(./reprises/.env)` |
| `.gitignore` | `reprises/state/`, et la mention de `reprises/.env` dans le commentaire |
| `aidd_docs/memory/codebase-map.md` | La ligne `reprises/` des zones, et les trois lignes de reprise des points d'entrée |
| `aidd_docs/memory/coding-assertions.md` | Les scripts de reprise dans ce que prouve `pnpm check`, et `reprises` dans le `pnpm install` des prérequis |
| `aidd_docs/memory/testing.md` | La ligne « Migration script » des couches, et la section « Migration scripts » |
| `docs/architecture.md` | La mention des scripts dans « État actuel », au passé. Dans « Décisions », « reprises » désigne l'opération, pas le dossier : relire les lignes « Connexion d'un agent », « Portées » et « Éditeur » |
| `docs/deploiement.md` | La section « Reprises à la mise en ligne » |
| `docs/modele-donnees.md` | « Source pour la reprise du WordPress » : la garder comme historique, sans le chemin du script |
| `docs/modele-donnees-existant.md` | « Correspondances de la reprise » : la garder comme historique, sans la commande |
| `docs/objectifs-techniques.md`, `docs/regles-metier-workflows.md`, `docs/modele-donnees.md` (« agent chargé des reprises », canaux) | Le mot y est au sens de « repris de NocoDB » : rien à retirer, mais relire la phrase |

La recherche trouve aussi `src/frontend/src/app/admin/actualites/NewsForm.tsx` (« reprises sur sa carte ») et, dans `docs/architecture.md`, « Périmètre et échéance » (« déjà reprises à la mise en ligne ») : c'est un autre sens du mot, ils restent.

### 3. La portée `import:write`

Retirer `'import:write'` de `SCOPES` et la constante `IMPORT_SCOPE` dans `src/backend/src/auth/scopes.ts`. Puis lancer `pnpm --dir src/backend typecheck` et suivre ce que TypeScript signale.

```sh
git grep -n -E "import:write|IMPORT_SCOPE|isMigration|requireMigration|import_only" -- . ':!aidd_docs/tasks/'
```

| Fichier | Quoi retirer |
| --- | --- |
| `src/backend/src/auth/access.ts` | Le refus de `import:write` à un autre rôle qu'administrateur, `isMigration` et `requireMigration` |
| `src/backend/src/routes/guardians.ts` | Le téléphone, le métier et le suivi du forum d'une personne sans famille : champs, descriptions et `requireMigration` |
| `src/backend/src/reference/guardians.ts` | Ce qui écrit ces trois champs pour une personne sans famille |
| `src/backend/src/routes/memberships.ts` | Les champs d'historique (`origin`, `helloAssoRef`, `status`, `paymentReceivedAt`) à la création, leurs descriptions, `requireMigration` et `isMigration` |
| `src/backend/src/management/memberships.ts` | L'historique d'une adhésion venue d'une reprise, et le courriel de double adhésion qu'elle saute |
| `src/backend/src/routes/mandates.ts` | La portée `import:write` des mandats : plus aucun jeton ne les écrit |
| `src/backend/src/routes/duplicates.ts` | La route `POST /api/duplicates/dismissed` et sa configuration `MIGRATION` |
| `src/backend/src/routes/events.ts` | L'exception de `reachOf` : un programme ne voit plus que les événements publics |
| `src/backend/src/content/events.ts` | L'erreur `import_only` : un programme ne touche plus aux événements internes |
| `src/frontend/src/lib/labels.ts` | Le libellé de `import:write` |
| Tests : `auth/access.test.ts`, `routes/guardians.test.ts`, `routes/memberships.test.ts`, `routes/mandates.test.ts`, `routes/duplicates.test.ts`, `routes/events.test.ts` | Les cas d'une reprise. Garder ceux qui prouvent qu'un autre jeton est refusé |
| `docs/architecture.md`, `docs/modele-donnees.md`, `docs/objectifs-techniques.md` | Les paragraphes « Reprise » de la portée, des responsables, des adhésions, des doublons et des événements internes |

Puis chercher ce qui ne servait qu'à une reprise sans la nommer :

```sh
git grep -n -i "migration" -- src/backend/src src/frontend/src ':!src/backend/src/generated'
```

Garder ce qui parle des migrations de la base (Prisma), et `JOBS_ENABLED` dans `src/backend/src/config.ts` et `src/backend/src/jobs/jobs.test.ts`. La mise en pause des tâches sert aussi à une restauration : seul son commentaire change. Garder aussi le commentaire de `src/backend/src/routes/redirects.ts` et de `src/backend/src/seed/demo.ts`, en ôtant « migration » si le sens le permet.

## Vérifier

1. Les deux recherches ci-dessus ne trouvent plus rien hors de `aidd_docs/tasks/`, à part ce que cette fiche garde.
2. `pnpm check`, puis `pnpm test:e2e`, à la racine : les deux sortent avec 0 (`aidd_docs/memory/coding-assertions.md`).
3. Supprimer cette fiche, puis relancer la recherche de l'étape 2.
4. Une version mineure de plus pour les deux applications, puis la promotion habituelle (`docs/architecture.md`, « Promotions, versions et tags »).
