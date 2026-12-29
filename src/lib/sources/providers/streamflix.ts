import { isPublicHttp, USER_AGENT } from "../http";
import type { Lang, Provider, ProviderItem, ProviderStream } from "./types";

// stream-flix.buzz : SPA Vite/React. Catalogue, recherche, fiches et liste d'épisodes passent par l'API
// JSON publique du site (ids TMDB). La fiche film /api/catalog/by-tmdb/movie/{id} expose `video_url`
// (lien mp4 direct sur le même CDN que Mewdew, suffixe « ?ff= » requis pour éviter la redirection
// vers Telegram). La lecture des séries (/api/watch/lookup) répond 403 « human_required » :
// elle n'est PAS contournée, seuls les films sont donc lisibles.
const SITE = "https://stream-flix.buzz";
const ID = /^(movie|tv)\/(\d{1,9})$/;
const PAGE_SIZE = 40;

interface ApiTitle {
  id?: number | string;
  tmdb_id?: number;
  title?: string;
  name?: string;
  overview?: string;
  release_date?: string | null;
  first_air_date?: string | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  is_active?: boolean;
  has_video?: boolean;
  number_of_seasons?: number;
  video_url?: string | null;
}

const img = (p: string | null | undefined, size: string) =>
  p && /^\/?[A-Za-z0-9_.-]+$/.test(p)
    ? `https://image.tmdb.org/t/p/${size}/${p.replace(/^\//, "")}`
    : undefined;

export function toItem(t: ApiTitle, type: "movie" | "tv"): ProviderItem | null {
  const title = type === "movie" ? t?.title : t?.name;
  const tmdb = Number(t?.tmdb_id);
  if (!t || !title || !Number.isInteger(tmdb) || tmdb <= 0 || t.is_active === false) return null;
  const date = type === "movie" ? t.release_date : t.first_air_date;
  const year = date ? Number(date.slice(0, 4)) : undefined;
  return {
    externalId: `${type}/${tmdb}`,
    title,
    kind: type === "movie" ? "movie" : "series",
    year: year && year > 1800 ? year : undefined,
    tmdbId: tmdb,
    image: img(t.poster_path, "w342"),
    banner: img(t.backdrop_path, "w780"),
    url: SITE + "/",
  };
}

function parse(json: string): any {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** /api/catalog/browse?type=movie|tv */
export function parseBrowse(json: string, type: "movie" | "tv") {
  const d = parse(json);
  const items = ((d?.items as ApiTitle[]) ?? [])
    .map((t) => toItem(t, type))
    .filter((i): i is ProviderItem => !!i);
  return { items, total: Number(d?.total) || 0, totalPages: Number(d?.totalPages) || 0 };
}

/** /api/home/search */
export function parseSearch(json: string): ProviderItem[] {
  const d = parse(json);
  const m = ((d?.movies as ApiTitle[]) ?? []).map((t) => toItem(t, "movie"));
  const s = ((d?.series as ApiTitle[]) ?? []).map((t) => toItem(t, "tv"));
  return [...m, ...s].filter((i): i is ProviderItem => !!i);
}

/** /api/catalog/by-tmdb/{movie|tv}/{id} : description, visuels et video_url (films). */
export function parseVideoUrl(json: string, lang: Lang): ProviderStream[] {
  const d = parse(json) as ApiTitle | null;
  const raw = typeof d?.video_url === "string" ? d.video_url.trim() : "";
  if (!isPublicHttp(raw)) return [];
  const url = new URL(raw);
  if (!url.search) url.search = "?ff=";
  return [{ kind: "mp4", url: url.toString(), host: url.hostname, lang, referer: SITE + "/" }];
}
export function parseDetail(json: string) {
  const d = parse(json) as ApiTitle | null;
  return {
    description: d?.overview?.trim() || undefined,
    image: img(d?.poster_path, "w500"),
    banner: img(d?.backdrop_path, "w1280"),
  };
}

/** /api/series/{id}/episode-videos : épisodes disponibles par saison. */
export function parseEpisodes(json: string): Map<number, number> {
  const out = new Map<number, number>();
  const d = parse(json);
  if (!Array.isArray(d)) return out;
  for (const e of d) {
    const s = Number(e?.season_number),
      n = Number(e?.episode_number);
    if (e?.has_video === false || !Number.isInteger(s) || !Number.isInteger(n) || s < 0 || n < 1)
      continue;
    out.set(s, Math.max(out.get(s) ?? 0, n));
  }
  return out;
}

async function api(path: string): Promise<string> {
  try {
    const res = await fetch(SITE + path, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", Referer: SITE + "/" },
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  }
}

async function seriesId(tmdb: string): Promise<string | null> {
  const id = parse(await api(`/api/catalog/by-tmdb/tv/${tmdb}`))?.id;
  return /^\d{1,9}$/.test(String(id ?? "")) ? String(id) : null;
}

async function seasonsOf(tmdb: string): Promise<Map<number, number>> {
  const sid = await seriesId(tmdb);
  return sid ? parseEpisodes(await api(`/api/series/${sid}/episode-videos`)) : new Map();
}

export const streamflix: Provider = {
  id: "streamflix",
  name: "Stream-Flix",
  baseUrl: SITE + "/",
  enabled: true,

  // Films puis séries (pages 1..N films, ensuite séries), triés par ajout récent.
  async catalogue(page) {
    const p = Math.max(1, Math.floor(page));
    const half = (type: "movie" | "tv") =>
      api(`/api/catalog/browse?type=${type}&sort=recent&page=${p}&limit=${PAGE_SIZE}`);
    const [m, s] = await Promise.all([half("movie"), half("tv")]);
    const pm = parseBrowse(m, "movie"),
      ps = parseBrowse(s, "tv");
    const totalPages = Math.max(pm.totalPages, ps.totalPages);
    return { items: [...pm.items, ...ps.items], hasMore: p < totalPages, totalPages };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (q.length < 2) return [];
    return parseSearch(await api(`/api/home/search?q=${encodeURIComponent(q)}&limit=24`));
  },

  async details(externalId) {
    const m = ID.exec(externalId);
    if (!m) throw new Error("Identifiant invalide");
    const d = parseDetail(await api(`/api/catalog/by-tmdb/${m[1]}/${m[2]}`));
    if (m[1] === "movie")
      return {
        ...d,
        seasons: [{ base: "film", label: "Film", kind: "video" as const, langs: [] as string[] }],
      };
    const eps = await seasonsOf(m[2]);
    const seasons = [...eps.keys()]
      .sort((a, b) => a - b)
      .map((n) => ({
        base: String(n),
        label: `Saison ${n}`,
        kind: "video" as const,
        langs: [] as string[],
      }));
    return { ...d, seasons };
  },

  async episodeCount(externalId, seasonBase) {
    const m = ID.exec(externalId);
    if (!m) return 0;
    if (m[1] === "movie") return 1;
    return (await seasonsOf(m[2])).get(Number(seasonBase)) ?? 0;
  },

  async streams(externalId, _seasonBase, _episode, lang) {
    const m = ID.exec(externalId);
    // Les séries passent par /api/watch/lookup (403 human_required) : non reproduit.
    if (!m || m[1] !== "movie") return [];
    return parseVideoUrl(await api(`/api/catalog/by-tmdb/movie/${m[2]}`), lang);
  },
};
