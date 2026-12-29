import { isPublicHttp, USER_AGENT } from "../http";
import type { Lang, Provider, ProviderDetails, ProviderItem, ProviderStream } from "./types";

// mewdew.xyz : SPA Vite/React. Le catalogue complet est un JSON statique public (/data/catalog.json,
// ids TMDB). Le lecteur « Mew FORCE » expose les liens mp4 directs via /api/lecteurs/force
// (les lecteurs embed /api/kazuno/resolve sont eux ad-gatés et ne sont pas utilisés).
// Le suffixe « ?ff= » est indispensable : sans lui, le CDN redirige vers Telegram au lieu
// de servir la vidéo (206 video/mp4).
const SITE = "https://mewdew.xyz";
const ID = /^[sm]-\d{1,9}$/;
const PAGE_SIZE = 100;

export interface MewTitle {
  id?: string;
  tmdbId?: number;
  type?: string;
  title?: string;
  originalTitle?: string;
  synopsis?: string;
  year?: number;
  anime?: boolean;
  images?: { poster?: string; backdrop?: string };
  seasons?: { number?: number; total?: number; episodes?: unknown[] }[];
}

export function toItem(t: MewTitle): ProviderItem | null {
  if (!t || !t.id || !ID.test(t.id) || !t.title) return null;
  const film = t.type === "film";
  if (!film && t.type !== "serie") return null;
  const tmdbId = Number.isInteger(t.tmdbId) ? t.tmdbId : undefined;
  return {
    externalId: t.id,
    title: t.title,
    kind: film ? "movie" : t.anime ? "anime" : "series",
    year: t.year,
    tmdbId,
    image: t.images?.poster ? `https://image.tmdb.org/t/p/w342${t.images.poster}` : undefined,
    banner: t.images?.backdrop ? `https://image.tmdb.org/t/p/w780${t.images.backdrop}` : undefined,
    url: `${SITE}/titre/${t.id}`,
  };
}

export function parseCatalog(json: string): MewTitle[] {
  try {
    const titles = (JSON.parse(json) as { titles?: MewTitle[] }).titles;
    return Array.isArray(titles) ? titles.filter((t) => toItem(t)) : [];
  } catch {
    return [];
  }
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function searchTitles(titles: MewTitle[], query: string, limit = 40): ProviderItem[] {
  const q = norm(query.trim());
  if (!q) return [];
  const out: ProviderItem[] = [];
  for (const t of titles) {
    if (norm(t.title ?? "").includes(q)) {
      const i = toItem(t);
      if (i) out.push(i);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export function toDetails(t: MewTitle): ProviderDetails {
  const film = t.type === "film";
  const seasons = film
    ? [{ base: "film", label: "Film", kind: "video" as const, langs: [] as string[] }]
    : (t.seasons ?? [])
        .filter((s) => Number.isInteger(s.number))
        .map((s) => ({
          base: String(s.number),
          label: `Saison ${s.number}`,
          kind: "video" as const,
          langs: [] as string[],
        }));
  return {
    description: t.synopsis ?? "",
    image: t.images?.poster ? `https://image.tmdb.org/t/p/w500${t.images.poster}` : undefined,
    banner: t.images?.backdrop ? `https://image.tmdb.org/t/p/w1280${t.images.backdrop}` : undefined,
    tmdbId: Number.isInteger(t.tmdbId) ? t.tmdbId : undefined,
    seasons,
  };
}

export function seasonEpisodes(t: MewTitle, seasonBase: string): number {
  if (t.type === "film") return 1;
  const s = t.seasons?.find((x) => String(x.number) === seasonBase);
  return s?.total ?? s?.episodes?.length ?? 0;
}

/** Réponse de /api/lecteurs/force -> flux mp4 directs (lang « vf »/« vostfr » => dub, « vo » => sub). */
export function parseSources(json: string, lang: Lang): ProviderStream[] {
  let sources: { url?: unknown; lang?: unknown }[];
  try {
    const rows = (JSON.parse(json) as { sources?: unknown }).sources;
    if (!Array.isArray(rows)) return [];
    sources = rows as { url?: unknown; lang?: unknown }[];
  } catch {
    return [];
  }
  const out: ProviderStream[] = [];
  for (const s of sources) {
    const raw = typeof s.url === "string" ? s.url.trim() : "";
    if (!isPublicHttp(raw)) continue;
    const url = new URL(raw);
    if (!url.search) url.search = "?ff=";
    const href = url.toString();
    const srcLang = String(s.lang ?? "").toLowerCase();
    const mapped: Lang = /^vo$/i.test(srcLang) || /^vostfr$/i.test(srcLang) ? "sub" : "dub";
    if (mapped !== lang) continue;
    out.push({ kind: "mp4", url: href, host: url.hostname, lang, referer: SITE + "/" });
  }
  return out;
}

/** Signalé au vérificateur pour ne pas conclure « sans flux » lors d'un blocage 429. */
export class RateLimitedError extends Error {
  constructor() {
    super("mewdew: 429");
    this.name = "RateLimitedError";
  }
}

// /api/lecteurs/force tolère ~2 req/s puis bloque ~8 min. On espace les appels
// et on observe une trêve après un 429 pour ne pas aggraver le blocage.
const MIN_GAP_MS = 450;
const COOLDOWN_MS = 60_000;
let nextCallAt = 0;
let cooldownUntil = 0;

async function throttle(): Promise<void> {
  const floor = Math.max(nextCallAt, cooldownUntil);
  const wait = floor - Date.now();
  if (wait > 3000) throw new RateLimitedError();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  nextCallAt = Date.now() + MIN_GAP_MS;
}

let cache: { at: number; titles: MewTitle[] } | null = null;

async function loadCatalog(): Promise<MewTitle[]> {
  if (cache && Date.now() - cache.at < 30 * 60_000) return cache.titles;
  try {
    const res = await fetch(`${SITE}/data/catalog.json`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", Referer: SITE + "/" },
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) return cache?.titles ?? [];
    const titles = parseCatalog(await res.text());
    if (titles.length) cache = { at: Date.now(), titles };
    return titles;
  } catch {
    return cache?.titles ?? [];
  }
}

export const mewdew: Provider = {
  id: "mewdew",
  name: "Mewdew",
  baseUrl: SITE + "/",
  enabled: true,

  async catalogue(page) {
    const all = await loadCatalog();
    const start = (Math.max(1, page) - 1) * PAGE_SIZE;
    const items = all
      .slice(start, start + PAGE_SIZE)
      .map(toItem)
      .filter((i): i is ProviderItem => !!i);
    return {
      items,
      hasMore: start + PAGE_SIZE < all.length,
      totalPages: Math.ceil(all.length / PAGE_SIZE),
    };
  },

  async search(query) {
    return searchTitles(await loadCatalog(), query);
  },

  async details(externalId) {
    if (!ID.test(externalId)) throw new Error("Identifiant invalide");
    const t = (await loadCatalog()).find((x) => x.id === externalId);
    if (!t) throw new Error("Introuvable ou site indisponible");
    return toDetails(t);
  },

  async episodeCount(externalId, seasonBase) {
    if (!ID.test(externalId)) return 0;
    const t = (await loadCatalog()).find((x) => x.id === externalId);
    return t ? seasonEpisodes(t, seasonBase) : 0;
  },

  async streams(externalId, seasonBase, episode, lang) {
    if (!ID.test(externalId)) return [];
    await throttle();
    const t = (await loadCatalog()).find((x) => x.id === externalId);
    if (!t?.tmdbId) return [];
    const film = t.type === "film";
    const params = new URLSearchParams({
      kind: film ? "movie" : "tv",
      tmdb: String(t.tmdbId),
      title: t.originalTitle ?? t.title ?? "",
    });
    if (film && t.title && t.title !== params.get("title")) params.set("alternate", t.title);
    if (!film) {
      params.set("season", String(Number(seasonBase) || 1));
      params.set("episode", String(Math.max(1, Math.floor(episode))));
    }
    try {
      const res = await fetch(`${SITE}/api/lecteurs/force?${params}`, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json", Referer: `${SITE}/` },
        signal: AbortSignal.timeout(12000),
      });
      if (res.status === 429) {
        cooldownUntil = Date.now() + COOLDOWN_MS;
        throw new RateLimitedError();
      }
      if (!res.ok) return [];
      return parseSources(await res.text(), lang);
    } catch (err) {
      if (err instanceof RateLimitedError) throw err;
      return [];
    }
  },
};
