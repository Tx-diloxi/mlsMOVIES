# mlsMOVIES

Site de streaming **autonome** (films, séries, animes, scans et TV en direct) construit sur le socle de [mlsANIME](../mlsANIME) (TanStack Start, React 19, Tailwind 4, lecteur hls.js, bibliothèque locale) et alimenté par les **adaptateurs de scraping de [Xstream](../Xstream)** (`src/providers/`).

Aucune base de données, aucun compte, aucun service externe obligatoire : le serveur interroge directement les sites sources, rapproche les titres entre eux et résout les flux à la demande. Tout est mis en cache côté serveur (mémoire + disque local `.cache/`).

## Sources

Les 20 adaptateurs (19 portés depuis `Xstream/src/providers/` + Fluxora ; interface `Provider` dans `src/lib/sources/providers/types.ts`) :

Anime-Sama, Mewdew, Miaw, Bodlav, Movix, Watchill (désactivé), Stream-Flix, Zenix, CpasMieux, Metaflix, Webflix, Kalkov, Mivdor, Ivdid, Pikrov, Modmiv, Zagziv, Fexini, Lilystream, Fluxora.

- **Rapprochement** : `normTitle` (titre normalisé + année, avec repli sur les titres sans année) regroupe un même film/série/anime en une seule fiche portant toutes ses sources (`src/lib/sources/aggregate.ts`).
- **Flux** : `GET /titles/:id/streams` équivalent local = `getStreams()` interroge toutes les sources du titre en parallèle, décompacte les iframes d'hébergeurs quand aucun lien direct n'est trouvé, puis classe MP4/HLS avant iframe. Le lecteur propose toutes les sources et bascule automatiquement en cas d'échec.
- **Fluxora** : catalogue public (`/api/releases`), disponibilité (`/api/embed-player/availability`) et lecteur iframe officiel `/embed/zenix?tmdb=…&type=…&lang=…` sans jeton `pk` ; les flux étant signés par session (~15 min), aucun MP4/HLS ni téléchargement direct.
- **TV en direct** : 3 playlists M3U publiques (iptv-org France, iptv-org Français, Free-TV France), parsées par `src/lib/sources/tv.ts` (les chaînes exigeant un `Referer` sont écartées).
- **Scans** : chapitres Anime-Sama et lecteur de planches repris de mlsANIME.

Les protections anti-robot ne sont pas contournées : un site dont le lecteur dépend d'un jeton Turnstile/Cloudflare reste en « catalogue seul » (`metadataOnly`). Les sites changent parfois de domaine ou de structure ; `/status` permet de voir leur état en direct.

## Fonctionnalités

- Accueil : une avec bannières, reprise de lecture, rangées Films / Séries / Animes, TV en direct
- Explorer : recherche parallèle sur toutes les sources, filtres par type (Film, Série, Anime, Scans, TV), par source et par ambiance, catalogue paginé
- Fiche d'un titre : synopsis, saisons, liste des épisodes, favoris, statut de suivi, sources alternatives
- Lecteur vidéo : VOSTFR / VF, sélecteur de sources (site + hébergeur), raccourcis clavier, vitesse mémorisée, saut du générique, épisode suivant automatique, progression locale
- TV en direct : recherche, catégories, lecteur HLS intégré
- Bibliothèque locale : favoris, progression, reprise, export/import JSON (stockage navigateur)
- **Titres à l'affiche** : comme dans Lume/mlsTV, la une et les fiches affichent le **logo officiel du titre** (lettres de l'affiche, via TMDB, français en priorité) quand il existe ; sinon le titre en texte avec la **police des titres personnalisable** (Anybody, Inter, Outfit, Playfair, Space Mono ou fichier `.woff2/.ttf/.otf` par URL)
- Palette de recherche `Ctrl K`, thème clair/sombre/auto, bandeau de santé des sources
- **Code d'accès** : `/access` demande un code partagé, vérifié côté serveur et mémorisé dans un cookie signé `HttpOnly` (30 jours). Toutes les server functions et les routes `/api/*` l'exigent.
- **Téléchargement local** : bouton « Télécharger » sur la fiche et le lecteur → `/api/download` choisit le meilleur MP4 direct parmi toutes les sources, gère le `Referer` de l'hébergeur et le relaie en pièce jointe (`Content-Disposition`) vers le dossier Téléchargements du navigateur. Repli automatique sur l'autre langue si aucun MP4 n'est disponible ; les titres uniquement HLS/iframe renvoient un message explicite.

## TMDB (casting, synopsis, bandes-annonces VF)

Les fiches et la une chargent en asynchrone la distribution (photos + rôles), le synopsis, la note, les genres et les bandes-annonces depuis TMDB. Les vidéos sont classées **VF > VOSTFR > VO**. Définissez `TMDB_API_KEY` ou `TMDB_READ_ACCESS_TOKEN` pour l'API officielle ; sans clé, les pages publiques TMDB sont lues via r.jina.ai.

Les notes s'affichent en pastilles comme dans Lume et mlsTV : TMDB et Letterboxd (films) sans clé ; IMDb, Rotten Tomatoes, Metacritic et Trakt avec `MDBLIST_API_KEY`.

## Code d'accès

```
MLSMOVIES_ACCESS_CODE=mlsmovies2026   # dans .env (voir .env.example)
```

Le code par défaut est `mlsmovies2026` si la variable est absente : **change-le avant toute mise en ligne**. 8 essais infructueux par IP et par quart d'heure sont tolérés. Le bouton « Se verrouiller » dans les réglages efface le cookie.

## Structure

```
src/
  lib/
    sources/              # couche scraping (portée de Xstream)
      providers/          # un adaptateur par site + parsers anime-sama + registry
      aggregate.ts        # rapprochement, catalogue, recherche, fiche, flux, scans, santé
      cache.ts            # cache mémoire + disque (.cache/)
      extract.ts          # extraction des liens directs depuis les iframes
      http.ts             # fetch avec en-têtes navigateur et timeouts
      normalize.ts        # normalisation des titres
      tv.ts               # playlists M3U, parseur, catégories
      pipeline.test.ts    # tests hors-ligne
    anime/                # UI et état local (adaptés de mlsANIME)
      functions.ts        # createServerFn : pont client ↔ scraping serveur
      library-store.ts    # favoris, progression, statuts (zustand)
      format.ts           # identifiants d'épisodes, formatage
      health.server.ts    # contrôles de santé
  routes/                 # /, /access, /search, /title/$id, /watch, /tv, /read, /library, /settings, /status, /api/*
  components/             # composants UI, video-player.tsx, proxy /api/proxy
```

`/api/proxy` relaie les flux MP4/HLS avec le `Referer` exigé par l'hébergeur (et réécrit les playlists HLS). `/api/img` relaie les affiches des hôtes connus.

## Démarrage

Prérequis : Node.js 22+, npm.

```bash
npm install
npm run dev        # http://localhost:8084
```

| Commande | Rôle |
| --- | --- |
| `npm run dev` | serveur de développement (port 8084) |
| `npm run build` | build de production (preset Vercel) |
| `npm run preview` | prévisualisation (port 8085) |
| `npm run typecheck` | vérification TypeScript |
| `npm test` | tests hors-ligne des parseurs et helpers |
| `npm run test:contract` | tests en direct sur les sources et playlists TV |
| `npm run lint` | ESLint |

## Avertissement

Ce projet n'héberge aucun contenu vidéo : il relaie des liens publiés par des sites tiers, dont l'accès et la légalité dépendent de ta juridiction. Utilise-le à tes risques.
