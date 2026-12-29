import { getText, isPublicHttp, USER_AGENT } from "../http";
import type { Lang, Provider, ProviderDetails, ProviderItem, ProviderStream } from "./types";

// metaflix.cc : application React/Vite adossée à une API JSON publique (/api/catalog, /api/search,
// /api/title/...), identifiants TMDB. /api/stream/{movie|tv}/{id} renvoie le lien mp4 direct
// (même CDN que Mewdew, suffixe « ?ff= » requis) avec l'en-tête Origin du site, sans Turnstile.
// Seules les routes /api/human et /api/stream/.../direct sont ad-gatées et ne sont pas utilisées.
const SITE = "https://metaflix.cc";
const ID = /^\d{1,9}$/;
const ID_RE = /^(movie|tv)\/(\d{1,9})$/;
const TMDB = "https://image.tmdb.org/t/p";

interface ApiItem {
  id?: number;
  type?: string;
  title?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
}

export function toItem(t: ApiItem): ProviderItem | null {
  if (!t || !Number.isInteger(t.id) || !ID.test(String(t.id)) || !t.title) return null;
  if (t.type !== "movie" && t.type !== "tv") return null;
  const year = Number.parseInt(t.release_date ?? "", 10);
  return {
    externalId: `${t.type}/${t.id}`,
    title: t.title,
    kind: t.type === "movie" ? "movie" : "series",
    year: Number.isFinite(year) ? year : undefined,
    tmdbId: t.id,
    image: t.poster_path ? `${TMDB}/w342${t.poster_path}` : undefined,
    banner: t.backdrop_path ? `${TMDB}/w780${t.backdrop_path}` : undefined,
    url: `${SITE}/${t.type === "movie" ? "films" : "series"}/${t.id}`,
  };
}

function items(list: unknown): ProviderItem[] {
  return Array.isArray(list) ? list.map(toItem).filter((i): i is ProviderItem => !!i) : [];
}

export function parseCatalogue(json: string): { items: ProviderItem[]; totalPages: number } {
  try {
    const d = JSON.parse(json) as { items?: unknown; totalPages?: number };
    return { items: items(d.items), totalPages: Number(d.totalPages) || 0 };
  } catch {
    return { items: [], totalPages: 0 };
  }
}

export function parseSearch(json: string): ProviderItem[] {
  try {
    return items((JSON.parse(json) as { items?: unknown }).items);
  } catch {
    return [];
  }
}

export function parseTitle(json: string): ProviderDetails {
  try {
    const d = JSON.parse(json) as {
      overview?: string;
      poster_path?: string | null;
      backdrop_path?: string | null;
      seasons?: { season_number?: number; name?: string; episode_count?: number }[];
    };
    const seasons = (d.seasons ?? [])
      .filter(
        (s) =>
          Number.isInteger(s.season_number) &&
          (s.season_number as number) > 0 &&
          (s.episode_count ?? 0) > 0,
      )
      .map((s) => ({
        base: String(s.season_number),
        label: s.name || `Saison ${s.season_number}`,
        kind: "video" as const,
        langs: [] as string[],
      }));
    return {
      description: d.overview || undefined,
      image: d.poster_path ? `${TMDB}/w500${d.poster_path}` : undefined,
      banner: d.backdrop_path ? `${TMDB}/w1280${d.backdrop_path}` : undefined,
      seasons,
    };
  } catch {
    return { seasons: [] };
  }
}

export function parseSeasonCount(json: string): number {
  try {
    const eps = (JSON.parse(json) as { episodes?: { episode_number?: number }[] }).episodes ?? [];
    return eps.reduce((m, e) => Math.max(m, Number(e.episode_number) || 0), 0);
  } catch {
    return 0;
  }
}

async function api(path: string): Promise<string> {
  return (await getText(SITE + path, SITE + "/", 15000)).text;
}

/** /api/stream/... -> lien mp4 direct du CDN (VF/VOSTFR déduite du nom de fichier). */
export function parseStream(json: string, lang: Lang): ProviderStream[] {
  try {
    const raw = String((JSON.parse(json) as { url?: unknown }).url ?? "").trim();
    if (!isPublicHttp(raw)) return [];
    const url = new URL(raw);
    if (!url.search) url.search = "?ff=";
    const href = url.toString();
    const file = url.pathname.toLowerCase();
    const detected: Lang = /-vf(-|\.)|\/series\/vf\//.test(file)
      ? "dub"
      : /-vostfr(-|\.)|\/series\/vostfr\//.test(file)
        ? "sub"
        : lang;
    if (detected !== lang) return [];
    return [{ kind: "mp4", url: href, host: url.hostname, lang }];
  } catch {
    return [];
  }
}

async function streamApi(path: string): Promise<string> {
  try {
    const res = await fetch(SITE + path, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        Origin: SITE,
        Referer: SITE + "/",
      },
      signal: AbortSignal.timeout(12000),
    });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  }
}

export const metaflix: Provider = {
  id: "metaflix",
  name: "Metaflix",
  baseUrl: SITE + "/",
  enabled: true,

  // Une page = une page de films + une page de séries (tri popularité).
  async catalogue(page) {
    if (!Number.isInteger(page) || page < 1) return { items: [], hasMore: false };
    const [m, t] = await Promise.all(
      ["movie", "tv"].map(async (k) =>
        parseCatalogue(await api(`/api/catalog?kind=${k}&page=${page}&sort=popular&limit=20`)),
      ),
    );
    const totalPages = Math.max(m.totalPages, t.totalPages);
    return { items: [...m.items, ...t.items], hasMore: page < totalPages, totalPages };
  },

  async search(query) {
    return parseSearch(await api(`/api/search?q=${encodeURIComponent(query.slice(0, 80))}`));
  },

  async details(externalId) {
    const m = ID_RE.exec(externalId);
    if (!m) throw new Error("Identifiant invalide");
    const text = await api(`/api/title/${m[1]}/${m[2]}?v=3`);
    if (!text) throw new Error("Introuvable ou site indisponible");
    const d = parseTitle(text);
    if (m[1] === "movie") d.seasons = [{ base: "film", label: "Film", kind: "video", langs: [] }];
    return d;
  },

  async episodeCount(externalId, seasonBase) {
    const m = ID_RE.exec(externalId);
    if (!m) return 0;
    if (m[1] === "movie") return 1;
    if (!/^\d{1,3}$/.test(seasonBase)) return 0;
    return parseSeasonCount(await api(`/api/title/tv/${m[2]}/season/${seasonBase}?v=2`));
  },

  async streams(externalId, seasonBase, episode, lang) {
    const m = ID_RE.exec(externalId);
    if (!m) return [];
    const path =
      m[1] === "movie"
        ? `/api/stream/movie/${m[2]}`
        : `/api/stream/tv/${m[2]}?season=${Number(seasonBase) || 1}&episode=${Math.max(1, Math.floor(episode))}`;
    return parseStream(await streamApi(path), lang);
  },
};
