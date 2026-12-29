import { USER_AGENT } from "../http";
import type { Lang, Provider, ProviderDetails, ProviderItem, ProviderStream } from "./types";

// webflix.bond : SPA Vite/React avec une API JSON publique (/api/movies, /api/series, /api/search).
// Le Turnstile de la page d'accueil ne protège que la connexion / l'inscription (/api/auth/*) :
// catalogue, fiches et lecteurs (URLs d'embed directes dans la fiche) sont servis sans jeton ni captcha.
const SITE = "https://webflix.bond";
const SLUG = /^[a-z0-9][a-z0-9-]*$/i;
const PAGE_SIZE = 30;

interface ApiCard {
  i?: string;
  ti?: number;
  n?: string;
  s?: string;
  y?: number;
  p?: string;
  b?: string;
  t?: string;
}

const httpsOnly = (u?: string) => (u && /^https:\/\//i.test(u) ? u : undefined);

export function toItem(c: ApiCard, defaultType: "movie" | "series"): ProviderItem | null {
  if (!c || !c.n || !c.s || !SLUG.test(c.s)) return null;
  const type = c.t === "series" || c.t === "movie" ? c.t : defaultType;
  return {
    externalId: `${type}/${c.s}`,
    title: c.n,
    kind: type === "movie" ? "movie" : "series",
    year: typeof c.y === "number" && c.y > 0 ? c.y : undefined,
    tmdbId: Number.isInteger(c.ti) ? c.ti : undefined,
    image: httpsOnly(c.p),
    banner: httpsOnly(c.b),
    url: `${SITE}/${type === "movie" ? "film" : "serie"}/${c.s}`,
  };
}

interface Page {
  items: ProviderItem[];
  hasMore: boolean;
}

/** Réponse paginée /api/movies ou /api/series, ou /api/search (items sans slug ignorés). */
export function parseList(json: string, type: "movie" | "series"): Page {
  try {
    const j = JSON.parse(json) as { data?: ApiCard[]; pagination?: { hasMore?: boolean } };
    const items = (j.data ?? []).map((c) => toItem(c, type)).filter((i): i is ProviderItem => !!i);
    return { items, hasMore: !!j.pagination?.hasMore };
  } catch {
    return { items: [], hasMore: false };
  }
}

interface ApiTitle {
  description?: string;
  poster?: string;
  backdrop?: string;
  tmdb_id?: number;
  seasons?: {
    season_number?: number;
    name?: string;
    episodes?: { episode_number?: number; players?: Record<string, string> }[];
  }[];
  [k: string]: unknown;
}

function parseTitle(json: string): ApiTitle | null {
  try {
    const j = JSON.parse(json) as ApiTitle;
    return j && typeof j === "object" ? j : null;
  } catch {
    return null;
  }
}

export function parseDetails(json: string, type: "movie" | "series"): ProviderDetails | null {
  const t = parseTitle(json);
  if (!t) return null;
  const seasons =
    type === "movie"
      ? [{ base: "film", label: "Film", kind: "video" as const, langs: ["dub"] }]
      : (t.seasons ?? [])
          .filter((s) => Number.isInteger(s.season_number))
          .sort((a, b) => a.season_number! - b.season_number!)
          .map((s) => ({
            base: String(s.season_number),
            label: s.name?.trim() || `Saison ${s.season_number}`,
            kind: "video" as const,
            langs: ["dub"],
          }));
  return {
    description: t.description || undefined,
    image: httpsOnly(t.poster),
    banner: httpsOnly(t.backdrop),
    tmdbId: Number.isInteger(t.tmdb_id) ? t.tmdb_id : undefined,
    seasons,
  };
}

export function parseEpisodeCount(json: string, seasonBase: string): number {
  const s = parseTitle(json)?.seasons?.find((x) => String(x.season_number) === seasonBase);
  return s?.episodes?.length ? Math.max(...s.episodes.map((e) => e.episode_number ?? 0)) : 0;
}

export function toStream(url: string | undefined, lang: Lang): ProviderStream | null {
  if (!url || !/^https:\/\//i.test(url)) return null;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  const path = url.split(/[?#]/)[0].toLowerCase();
  const kind = path.endsWith(".mp4") ? "mp4" : path.endsWith(".m3u8") ? "hls" : "iframe";
  return { kind, url, host, lang, referer: SITE + "/" };
}

const playersOf = (p: Record<string, unknown> | undefined, lang: Lang) =>
  Object.entries(p ?? {})
    .filter(([k]) => /^player\d+$/.test(k))
    .sort(([a], [b]) => Number(a.slice(6)) - Number(b.slice(6)))
    .map(([, v]) => toStream(typeof v === "string" ? v : undefined, lang))
    .filter((s): s is ProviderStream => !!s);

export function parseStreams(
  json: string,
  type: "movie" | "series",
  seasonBase: string,
  episode: number,
  lang: Lang,
): ProviderStream[] {
  const t = parseTitle(json);
  if (!t) return [];
  if (type === "movie") return playersOf(t, lang);
  const ep = t.seasons
    ?.find((s) => String(s.season_number) === seasonBase)
    ?.episodes?.find((e) => e.episode_number === episode);
  return playersOf(ep?.players, lang);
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

function parseId(externalId: string): { type: "movie" | "series"; slug: string } | null {
  const m = /^(movie|series)\/([a-z0-9][a-z0-9-]*)$/i.exec(externalId);
  return m ? { type: m[1] as "movie" | "series", slug: m[2] } : null;
}

const fetchTitle = (id: { type: "movie" | "series"; slug: string }) =>
  api(`/api/${id.type === "movie" ? "movies" : "series"}?slug=${encodeURIComponent(id.slug)}`);

export const webflix: Provider = {
  id: "webflix",
  name: "Webflix",
  baseUrl: SITE + "/",
  enabled: true,

  async catalogue(page) {
    const p = Math.max(1, Math.floor(page));
    const [m, s] = await Promise.all([
      api(`/api/movies?limit=${PAGE_SIZE}&page=${p}`),
      api(`/api/series?limit=${PAGE_SIZE}&page=${p}`),
    ]);
    const a = parseList(m, "movie");
    const b = parseList(s, "series");
    return { items: [...a.items, ...b.items], hasMore: a.hasMore || b.hasMore };
  },

  async search(query) {
    return parseList(await api(`/api/search?q=${encodeURIComponent(query.slice(0, 80))}`), "movie")
      .items;
  },

  async details(externalId) {
    const id = parseId(externalId);
    if (!id) throw new Error("Identifiant invalide");
    const d = parseDetails(await fetchTitle(id), id.type);
    if (!d) throw new Error("Introuvable ou site indisponible");
    return d;
  },

  async episodeCount(externalId, seasonBase) {
    const id = parseId(externalId);
    if (!id) return 0;
    if (id.type === "movie") return 1;
    return parseEpisodeCount(await fetchTitle(id), seasonBase);
  },

  async streams(externalId, seasonBase, episode, lang) {
    const id = parseId(externalId);
    if (!id) return [];
    return parseStreams(await fetchTitle(id), id.type, seasonBase, episode, lang);
  },
};
