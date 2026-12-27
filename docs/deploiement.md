# Déploiement, sauvegardes et restauration

Environnements, branches et ordre d'une mise en production : `architecture.md`, « Environnements et branches ».

| Fichier | Environnements |
| --- | --- |
| `docker-compose.dev.yml` | dev-j : Mailpit garde les e-mails, données de démonstration |
| `docker-compose.prod.yml` | beta et production : vrai serveur SMTP, aucune donnée de démonstration |

Seul le frontend (et Mailpit sur dev-j) rejoint le réseau `coolify`, où se trouve le proxy du serveur. Le backend et la base restent sur le réseau privé de l'environnement, et aucun port n'est publié.

## Variables

**Build** : la variable doit être disponible pendant le build (« Available during build » dans Coolify), car Next.js l'inscrit dans l'image du frontend. La changer demande donc un nouveau build. Toutes les autres se règlent sur « Not available during build » : un secret n'a rien à faire dans une image.

| Variable | Build | Valeur |
| --- | --- | --- |
| `ENV_NAME` | Oui | Nom de l'environnement : `dev-j`, `beta`, `prod`. Minuscules, chiffres et tirets, unique sur le serveur |
| `BASE_URL` | Oui | Adresse publique, par exemple `https://dev-j.site.alpe-plaisance.org` |
| `ALLOW_INDEXING` | Oui | `true` en production seulement. Absente de dev-j, jamais indexé |
| `SOURCE_COMMIT` | Oui | Fournie par Coolify : régler « Source commit availability » sur « Available during build » |
| `POSTGRES_PASSWORD` | Non | `openssl rand -hex 24`. En hexadécimal, car elle entre dans une URL. Ne compte qu'au premier démarrage : la changer ensuite demande aussi un `ALTER USER` dans la base. C'est le mot de passe de `alpe`, super-utilisateur de la base : seuls les sauvegardes, les restaurations et les services `app-db` et `umami-db` s'en servent, jamais le backend |
| `APP_DB_PASSWORD` | Non | `openssl rand -hex 24` : mot de passe de `alpe_app`, le rôle du backend, propriétaire de sa base sans les droits d'un super-utilisateur. Le service `app-db` crée ce rôle, lui donne la base et ses tables, et lui remet ce mot de passe à chaque démarrage : le changer ne demande qu'un redéploiement. Lettres et chiffres seulement, car il entre dans une URL |
| `AUTH_SECRET` | Non | `openssl rand -hex 32`. La changer déconnecte tout le monde |
| `FIRST_ADMIN_EMAIL` | Non | Administrateur créé quand il n'en existe aucun |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Non | Facultatives, les deux ou aucune |
| `HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET` | Non | Facultatives, les deux ou aucune : identifiants de l'API HelloAsso, pour le rapprochement hebdomadaire. Sans elles, il est sauté |
| `HELLOASSO_API_URL` | Non | Facultative : l'API réelle par défaut, `https://api.helloasso-sandbox.com` pour le bac à sable |
| `LOG_LEVEL` | Non | Facultative, `info` par défaut |
| `RATE_LIMIT_MAX` | Non | Facultative : requêtes par minute et par adresse, 100 par défaut. Les lectures que le site fait pour afficher une page comptent pour son visiteur, sauf celles servies par le cache. Une session connectée compte à part, avec dix fois plus : chaque écran de l'administration fait plusieurs appels. Les fichiers de la médiathèque comptent aussi à part, avec dix fois plus : une page en montre beaucoup. Au-delà, le site et l'administration affichent « Trop de demandes » plutôt qu'une page indisponible. Relevée le temps d'une reprise, puis remise |
| `JOBS_ENABLED` | Non | Facultative, `true` par défaut. `false` le temps d'une reprise : aucune tâche planifiée (doublons, conservation, rapprochement) ne fusionne ni ne supprime derrière elle. Redémarrer le backend après l'avoir remise |
| `UMAMI_DB_PASSWORD` | Non | `openssl rand -hex 24` : mot de passe de la base d'Umami, créée avec son rôle par le service `umami-db`. Lettres et chiffres seulement : il entre tel quel dans l'adresse de connexion d'Umami, qu'un `@`, `/`, `:`, `#` ou `?` casse, et Umami redémarre alors en boucle |
| `UMAMI_APP_SECRET` | Non | `openssl rand -hex 32` : signe les sessions du tableau de bord d'Umami. Lettres et chiffres seulement : Coolify interprète un `$` dans une variable non littérale |
| `UMAMI_WEBSITE_ID` | Non | Facultative : l'identifiant du site dans le tableau de bord d'Umami. Sans elle, rien n'est mesuré |
| `MAILPIT_USER`, `MAILPIT_PASSWORD` | Non | dev-j seulement. Sans espace |
| `SMTP_HOST`, `MAIL_FROM` | Non | beta et production |
| `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Non | beta et production, selon le fournisseur. Par défaut : port 587, sans compte |

Sans `ENV_NAME` ou `BASE_URL`, le build est refusé. Sans un secret obligatoire, le conteneur concerné refuse de démarrer et son journal nomme la variable.

## Démarrage

Le backend applique les migrations, crée le premier administrateur s'il n'y en a aucun, ajoute les comptes de démonstration sur dev-j, puis écoute. Le frontend attend que le backend réponde. Si une étape échoue, le backend s'arrête et le déploiement échoue : rien n'est servi sur une base à moitié migrée.

## Environnement dev-j

Sur le Coolify personnel de Julien (serveur OVPS, processeur ARM) : projet « ALPE », environnement `dev-j`, application `site-dev-j`.

| Adresse | Contenu |
| --- | --- |
| `https://dev-j.site.alpe-plaisance.org` | Le site et l'administration |
| `https://mail.dev-j.site.alpe-plaisance.org` | Mailpit : tous les e-mails de dev-j, liens de connexion compris. Identifiants dans les variables `MAILPIT_USER` et `MAILPIT_PASSWORD` de l'application |
| `https://stats.dev-j.site.alpe-plaisance.org` | Le tableau de bord d'Umami, réservé à son compte |

Pour créer un environnement semblable :

1. DNS : une entrée A par adresse, vers le serveur. Les créer avant le premier déploiement, qui demande les certificats.
2. Application Coolify : dépôt public, « Docker Compose », branche et fichier Compose de l'environnement.
3. Domaines : donner le port du conteneur à la fin de l'adresse, `:3000` pour `frontend` et `:8025` pour `mailpit`. Il ne fait pas partie de l'adresse publique.
4. Variables : Coolify les crée toutes à partir du fichier Compose, disponibles pendant le build. Retirer cette option aux secrets, selon le tableau ci-dessus.
5. « Source commit availability » : « Available during build ». Laisser vide la variable `SOURCE_COMMIT` créée par Coolify, elle ne masque pas la vraie valeur.
6. Aperçus de pull requests désactivés : le dépôt est public, et un aperçu exécuterait le code proposé sur le serveur.
7. Déploiement à chaque push : le même secret dans l'application Coolify et dans un webhook du dépôt GitHub (événement « push », JSON, adresse donnée par Coolify).

## Mesure d'audience

Umami compte les visites des pages publiques, sans cookie (`objectifs-techniques.md`, « Protection des données »). Il tourne dans chaque environnement à côté du site, avec sa propre base dans le PostgreSQL de l'environnement :

- `umami-db` crée la base `umami` et son rôle s'ils manquent, puis efface chaque jour ce qu'Umami a mesuré il y a plus de 13 mois : Umami, lui, garde tout.
- `umami` sert son tableau de bord sur une adresse à lui. Le frontend relaie seulement son script et sa collecte, sous `/mesure/` : le visiteur ne parle qu'au site.
- La base d'Umami n'entre pas dans les sauvegardes : des statistiques perdues ne gênent personne, et une sauvegarde les garderait au-delà de 13 mois.

Pour l'ouvrir dans un environnement :

1. DNS : une entrée A pour l'adresse du tableau de bord, par exemple `stats.<site>`, vers le serveur.
2. Coolify : cette adresse comme domaine du service `umami`, avec `:3000` à la fin ; `UMAMI_DB_PASSWORD` et `UMAMI_APP_SECRET`, non disponibles pendant le build ; redéployer.
3. Se connecter au tableau de bord avec le compte créé par Umami (`admin`, mot de passe `umami`) et changer ce mot de passe aussitôt.
4. Ajouter le site, son domaine sans `https://`, puis copier son identifiant dans `UMAMI_WEBSITE_ID` et redéployer.
5. Ouvrir une page publique : la visite apparaît dans le tableau de bord ; une page de l'administration n'y apparaît pas.


HelloAsso prévient le site de chaque commande et de chaque paiement à une adresse qui contient un secret : `https://<site>/api/helloasso/notifications/<secret>`.

1. Un admin technique la crée dans l'administration, « Jetons d'API », panneau « Adresse de notification HelloAsso ». Elle n'est affichée qu'une fois ; la base n'en garde que l'empreinte, donc un redéploiement ne la change pas.
2. La coller dans HelloAsso, « Intégrations et API », comme adresse de notification. Tant que ce n'est pas fait, le workflow n8n reste celui que HelloAsso appelle.
3. La remplacer arrête l'ancienne aussitôt : la redonner à HelloAsso dans la foulée.

Chaque environnement a sa propre adresse. Une seule à la fois peut être donnée à HelloAsso : celle de la production, à la mise en ligne. Pour dev-j, les notifications s'essaient en envoyant à l'adresse un corps enregistré (voir `src/backend/src/helloasso/fixtures/`), avec une année scolaire dont la campagne HelloAsso porte le même `formSlug`.

## Bascule des workflows n8n

Les workflows de messagerie (5 à 8) lisent et écrivent aujourd'hui dans NocoDB. Pour les passer sur le site :

1. Un admin technique crée un jeton d'API avec les portées `channels:read` et `channels:write`, d'une durée d'un an au plus, et le donne au n8n comme en-tête `Authorization: Bearer …`.
2. Chaque workflow remplace ses lectures et écritures NocoDB par les routes de `/api/channels` (tableau dans `regles-metier-workflows.md`, « Ce que le site offre aux workflows de messagerie »). Les règles restent dans les workflows.
3. Le faire workflow par workflow, en lançant chacun une fois à la main et en lisant ses écritures dans le journal d'audit (« Canaux de messagerie »).
4. Les workflows 1 et 2 (HelloAsso) ne sont pas basculés : ils s'éteignent quand l'adresse de notification du site est donnée à HelloAsso.

## Reprises à la mise en ligne

Le contenu du WordPress puis les données de NocoDB entrent dans la production par les scripts de `reprises/`, depuis l'ordinateur de la personne qui mène la reprise, au travers de l'API. Ils ont été répétés : le WordPress sur dev-j, NocoDB sur une base locale seulement (`pnpm --dir reprises rehearsal create`, puis `drop`). Les données réelles de NocoDB ne passent jamais par dev-j.

**Préparer**, sur l'ordinateur :

1. Le dépôt à la version déployée : un script refuse un site d'une autre version que celle de son dépôt (`/api/health`).
2. `pnpm install` dans `reprises/`, puis `reprises/.env` copié de `reprises/.env.example`. Le remplir sans jamais le coller dans une conversation : `SITE_URL` (adresse de la production), puis `NOCODB_URL`, `NOCODB_TOKEN` (jeton d'un compte NocoDB en lecture seule) et `NOCODB_BASE` (la base réelle, telle que son adresse la montre).
3. `reprises/state/` vide des journaux d'une autre base : un journal garde les identifiants d'un site, et une reprise s'arrête devant celui d'une autre base.

**Avant la première écriture**, dans Coolify :

1. `JOBS_ENABLED=false` : aucune tâche ne fusionne ni ne supprime derrière la reprise.
2. `RATE_LIMIT_MAX=6000` : la reprise enchaîne les appels depuis une seule adresse ; elle attend d'elle-même sur un refus 429, mais une limite basse la ralentit beaucoup.
3. Redéployer, puis les contrôles après un déploiement.

**Jetons**, créés par un administrateur dans « Jetons d'API », avec la durée la plus courte, un par reprise, mis tour à tour dans `SITE_TOKEN` :

| Reprise | Portées |
| --- | --- |
| WordPress | `content:read`, `content:write`, `media:write`, `reference:read`, `reference:write` |
| NocoDB | `content:read`, `content:write`, `reference:read`, `reference:write`, `management:read`, `management:write`, `channels:read`, `channels:write`, `import:write` |

**WordPress**, d'abord : il crée les établissements que NocoDB rattache.

1. `pnpm --dir reprises wordpress --dry-run` : les comptes par nature, sans appeler le site.
2. `pnpm --dir reprises wordpress`, puis une seconde fois : la seconde ne crée rien.
3. Contrôles : le rapport (fichiers refusés par leur type, contenus laissés en brouillon faute de texte alternatif, coordonnées des établissements réunis à vérifier) ; des anciennes adresses prises au hasard (un article, une page, une catégorie, un établissement, un événement, un fichier) répondent par une 301 vers une page qui répond ; les actualités, événements et actions s'affichent avec leurs images.

**NocoDB**, ensuite, avec le second jeton :

1. `pnpm --dir reprises nocodb --dry-run` : le script vérifie qu'il lit chaque table et colonne utilisée, puis donne ses comptes, sans appeler le site.
2. `pnpm --dir reprises nocodb`, puis une seconde fois : la seconde ne crée rien. Le rapport se termine par la comparaison des adhésions de chaque année et de leurs statuts, des deux côtés.
3. Contrôles : les écrans « Adhésions de l'année », « Familles », « Équipe et mandats », « Élections », « Présences », « Doublons » et « Relances » lisent comme NocoDB ; ce que le rapport signale se traite à la main : téléphones illisibles, fonctions sans équivalent à saisir dans les commissions des actions, établissements au libellé HelloAsso déjà pris (correspondances dans `modele-donnees-existant.md`, « Correspondances de la reprise »).

**Après les deux reprises** :

1. Révoquer les deux jetons dans « Jetons d'API », puis retirer `SITE_TOKEN` et `NOCODB_TOKEN` de `reprises/.env`.
2. Retirer `RATE_LIMIT_MAX` et `JOBS_ENABLED` dans Coolify, puis redéployer.
3. Le lendemain : « Doublons » ne montre aucune paire marquée « Ne pas fusionner » dans NocoDB, et les responsables sont toujours là.
4. Saisir à la main ce qu'aucune reprise n'apporte : les réglages (adresse de contact, adresses de fonction, chiffres clés, réseaux, organisation HelloAsso), les membres des commissions des actions, les accords d'affichage des noms à demander aux titulaires de mandat. Puis l'adresse de notification HelloAsso, les identifiants de son API et la bascule des workflows n8n, ci-dessus.
5. `reprises/state/` garde les journaux de la production : les supprimer quand NocoDB est éteint, avec le code des reprises (`reprises/RETRAIT.md`).

## Tâches planifiées

Le backend lance lui-même ses tâches, toutes les dix minutes, et note chaque exécution dans la table `job_run`. Une tâche s'exécute une fois par période, quels que soient les redémarrages ; une exécution en échec est reprise au passage suivant. Rien à régler dans Coolify.

| Tâche | Période |
| --- | --- |
| `retention` : règles de conservation | Chaque jour, heure de Paris |
| `helloasso-reconciliation` : rapprochement avec l'API HelloAsso | Chaque semaine, à partir du lundi 2 h, heure de Paris. Sautée sans identifiants ou sans organisation HelloAsso dans les réglages |
| `duplicates` : recherche des doublons, fusion des cas sûrs | Chaque jour, heure de Paris |
| `annual-archive` : archive de l'année qui s'achève | Une fois par an, à partir du 25 juin, heure de Paris |

Le résultat des derniers rapprochements s'affiche dans l'écran « HelloAsso » de l'administration.

## Contrôles après un déploiement

1. `/api/health` donne la version et le commit attendus.
2. `/api/ready` répond `{"status":"ready"}` : le backend joint la base.
3. `/robots.txt` interdit tout, sauf en production.
4. Se connecter avec un lien reçu par e-mail, puis ouvrir l'administration.
5. Ouvrir le site public sans être connecté : l'accueil, une page du menu, `/sitemap.xml` et `/api/public/agenda.ics`.

Le site garde en cache ses lectures de l'API : une modification faite dans l'administration se voit au chargement suivant, une modification faite par un programme (jeton d'API, MCP) ou une publication programmée au plus tard 5 minutes après (`PUBLIC_CACHE_SECONDS`, `src/frontend/src/lib/public-api.ts`). Le cache vit dans le conteneur `frontend` : un redéploiement le vide.

## Essayer le fichier de production en local

Avec Docker Desktop, depuis la racine et dans un terminal Bash. Mailpit, démarré par `pnpm db:up`, joue le serveur SMTP.

```bash
pnpm db:up
docker network create coolify
cat > .env.essai <<FIN
ENV_NAME=essai
BASE_URL=http://localhost:3200
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_DB_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -hex 32)
FIRST_ADMIN_EMAIL=admin@example.org
SMTP_HOST=host.docker.internal
SMTP_PORT=1026
MAIL_FROM=ALPE <essai@example.org>
FIN
docker compose -p alpe-essai --env-file .env.essai -f docker-compose.prod.yml up -d --build --wait

# Tient la place du proxy du serveur
docker run -d --rm --name alpe-essai-proxy --network coolify -p 127.0.0.1:3200:3200 \
  alpine/socat tcp-listen:3200,fork,reuseaddr tcp-connect:frontend:3000
```

Le site répond sur `http://localhost:3200`, et les liens de connexion arrivent sur `http://localhost:8026`. Pour tout retirer, données comprises :

```bash
docker stop alpe-essai-proxy
docker compose -p alpe-essai --env-file .env.essai -f docker-compose.prod.yml down -v --rmi local
docker network rm coolify
rm .env.essai
```

## Sauvegardes

`scripts/backup-db.sh` chiffre la base pendant qu'il la lit : aucune copie en clair n'est écrite sur le disque. Le serveur ne détient que la clé publique, il ne peut donc pas relire ses propres sauvegardes.

**Installation**, une fois par serveur :

1. Sur un ordinateur personnel, jamais sur le serveur : `age-keygen -o alpe-sauvegardes.txt`. Garder ce fichier dans deux endroits sûrs, dont un gestionnaire de mots de passe. **Sans lui, aucune sauvegarde n'est lisible.**
2. Sur le serveur : `sudo apt install age`, puis copier la clé publique (la ligne `age1…`) dans `/etc/alpe-backup.recipients`. Une ligne par clé : deux personnes peuvent avoir chacune la leur.
3. Copier `backup-db.sh` et `restore-db.sh` dans `/usr/local/sbin`, propriété de root, et les recopier quand ils changent.
4. Régler au besoin `/etc/alpe-backup.conf` :

| Réglage | Défaut | Rôle |
| --- | --- | --- |
| `BACKUP_DIR` | `/var/backups/alpe` | Dossier des sauvegardes |
| `BACKUP_KEEP` | 14 | Nombre de sauvegardes gardées sur le serveur, par environnement |
| `BACKUP_REMOTE` | vide | Destination `rclone` hors du serveur : le Google Drive de l'association. Mettre `use_trash = false` dans la configuration `rclone` de ce Drive : sans cela, une copie effacée reste dans la corbeille au-delà de la durée annoncée dans la politique de confidentialité |
| `BACKUP_REMOTE_KEEP_DAYS` | 90 | Durée de conservation à cette destination |

5. Chaque nuit, dans `/etc/cron.d/alpe-backup` :

```
0 3 * * * root /usr/local/sbin/backup-db.sh prod >> /var/log/alpe-backup.log 2>&1
```

Depuis le lot 3, la base contient aussi la médiathèque : chaque sauvegarde emporte les fichiers et leurs copies. Le script écrit un export SQL en clair avant de le chiffrer, où un fichier pèse environ deux fois son poids (mesuré le 11 décembre 2026 sur les données de démonstration : 22 ko de fichiers ajoutent 46 ko à l'export). Estimation pour la beta et la production : quelques centaines de photos d'environ 1 Mo avec leurs copies, soit 300 Mo de fichiers, donc un export d'environ 650 Mo et **9 Go pour 14 copies, par environnement**. Compresser l'export avant de le chiffrer le ramènerait près du poids des fichiers, environ 4,5 Go pour 14 copies : à décider avec l'hébergement.

Le script rend 1 quand il n'y a pas de sauvegarde, et 2 quand seule la copie hors du serveur a échoué. Rien ne prévient encore d'un échec : à brancher avec la production, comme la copie hors du serveur.

**Avant un déploiement qui migre la base** : `sudo backup-db.sh prod avant-v1.2.0`.

## Restauration

```bash
sudo restore-db.sh prod /var/backups/alpe/prod-20270105-030000.sql.age alpe-sauvegardes.txt
```

Le script demande le nom de l'environnement, puis restaure à côté de la base actuelle. Il ne la remplace qu'une fois la sauvegarde entièrement relue : une mauvaise clé ou un fichier abîmé ne change rien. Après l'échange, il relance le service `app-db`, qui rend la base restaurée au rôle du backend. Le site n'est coupé que pendant l'échange et le redémarrage du backend.

Ensuite :

1. Refaire les contrôles d'après déploiement.
2. Supprimer de nouveau les comptes supprimés depuis la sauvegarde : elle les a fait revenir. Refaire aussi les désactivations et les révocations de jetons. La base remplacée, gardée sous un autre nom, permet de les retrouver dans son journal.
3. Supprimer la base remplacée avec la commande affichée, et effacer la clé privée du serveur.

| Exercice | Contenu | Durée | Résultat |
| --- | --- | --- | --- |
| 8 décembre 2026, en local, fichier de production | 5 000 comptes, migration en échec puis comptes effacés | 1 s pour la sauvegarde, 2 s pour la restauration | Base identique à l'original, connexion vérifiée |

À refaire avec la production, sur son serveur, puis une fois par an.

## Retour en arrière

- **Le déploiement n'a pas migré la base** : redéployer le commit précédent depuis Coolify.
- **Il l'a migrée** : redéployer le commit précédent, puis restaurer la sauvegarde d'avant le déploiement. Les saisies faites entre-temps sont perdues ; si la migration n'a fait qu'ajouter des tables ou des colonnes, l'ancien code peut fonctionner sans restauration.
- **La migration a échoué** (`P3009` ou `P3018` dans le journal du backend) : ce qu'elle avait déjà fait peut rester dans la base, et aucune version ne redémarre, même l'ancienne. Redéployer le commit précédent, puis restaurer la sauvegarde.
