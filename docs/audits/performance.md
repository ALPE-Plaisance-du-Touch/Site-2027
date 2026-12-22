# Audit de performance — lot 7

Mesures Lighthouse du 21 décembre 2026 sur `dev-j` (commit 804daff, Umami actif), avec les limites de `src/frontend/lighthouserc.json`. Les pages sont servies par le serveur de dev-j, à travers une vraie connexion : contrairement aux mesures du dépôt, faites sur les constructions locales, elles comptent le réseau et le proxy. Deux passages par page ; la médiane est donnée.

Le téléphone est celui que Lighthouse simule (connexion 4G lente, processeur ralenti). L'ordinateur est son préréglage « desktop ».

## Téléphone

| Page | Note | LCP | Blocage | CLS | Poids | JavaScript |
| --- | --- | --- | --- | --- | --- | --- |
| Accueil | 94 | 2,2 s | 175 ms | 0 | 295 Ko | 151 Ko |
| Page de fond (`/association`) | 96 | 1,9 s | 162 ms | 0 | 292 Ko | 151 Ko |
| Action | 95 | 2,1 s | 176 ms | 0 | 294 Ko | 151 Ko |
| Établissement | 93 | **2,5 s** | 172 ms | 0 | 332 Ko | 151 Ko |
| L'équipe | 95 | 1,9 s | 192 ms | 0 | 292 Ko | 151 Ko |
| Actualités | 96 | 1,9 s | 174 ms | 0 | 294 Ko | 151 Ko |
| Article | 95 | 1,9 s | 195 ms | 0 | 291 Ko | 151 Ko |
| Agenda | 94 | 2,1 s | 176 ms | 0 | 293 Ko | 151 Ko |
| Événement | 95 | 2,0 s | 174 ms | 0 | 293 Ko | 151 Ko |
| Adhésion | 95 | 1,9 s | 190 ms | 0 | 291 Ko | 151 Ko |
| Contact | 96 | 1,9 s | 171 ms | 0 | 292 Ko | 153 Ko |
| Connexion | 96 | 1,9 s | 172 ms | 0 | 256 Ko | 155 Ko |
| Mesure d'audience | 95 | 2,1 s | 170 ms | 0 | 291 Ko | 152 Ko |
| Mentions légales | 96 | 2,0 s | 163 ms | 0 | 290 Ko | 151 Ko |

Accessibilité, bonnes pratiques et SEO : 100 partout.

## Ordinateur

Note de 99 pour l'accueil et de 100 pour toutes les autres pages ; LCP entre 0,4 et 0,8 s ; CLS au plus 0,009 ; accessibilité, bonnes pratiques et SEO à 100.

## Constats

- **Établissement, sur téléphone : LCP de 2,55 et 2,58 s, pour une limite de 2,5 s.** L'élément le plus grand est la photo de l'établissement, reprise du WordPress (39 Ko en WebP, mise en cache un an). Le serveur répond en 0,15 s ; c'est le débit simulé qui allonge son chargement (1,75 s). Le téléphone simulé demande la version de 850 pixels, faute de version intermédiaire entre 480 et l'original. Écart minime, propre à cette photo ; à surveiller avec les contenus définitifs. Si besoin : enregistrer ces photos à 75 % de qualité, ou servir la version de 480 pixels aux téléphones.
- **Indisponibilité pendant un déploiement.** Un premier passage a reçu un 503 de dev-j pendant le déploiement d'une fusion : Coolify remplace les conteneurs sans recouvrement, et le site est coupé quelques secondes à chaque mise à jour. Sans gravité sur dev-j ; en production, déployer en dehors des heures d'affluence.
- Umami ajoute 4 Ko compressés, chargés après la page (`defer`), sans effet mesurable.
- Les poids et le JavaScript restent loin des plafonds (512 Ko et 200 Ko).
