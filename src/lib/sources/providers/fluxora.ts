import { getText } from "../http";
import { normTitle } from "../normalize";
import type { Lang, Provider, ProviderItem, ProviderSeason } from "./types";

// fluxora.sbs : catalogue public JSON sans clé (/api/releases), vérification par
// /api/embed-player/availability et lecteur officiel /embed/zenix?tmdb=…&type=…&lang=…
// (le paramètre `pk` est facultatif). Les URLs de flux sont signées et liées à la session
// (~15 min) : seul l'iframe est exploitable, pas de MP4/HLS direct ni de téléchargement.
const SITE = "https://fluxora.sbs";
const TMDB = "https://image.tmdb.org/t/p";
const ID_RE = /^(movie|tv)\/(\d{1,9})$/;
const PAGE_SIZE = 100;
const SEARCH_PAGES = 8;

interface Release {
  tmdb?: number;
  type?: string;
  kind?: string;
  title?: string;
  year?: number;
  poster?: string | null;
}

/** externalId = "movie/<tmdb>" ou "tv/<tmdb>". */
export function toItem(c: Release): ProviderItem | null {
  if (!c || typeof c.title !== "string" || !c.title.trim()) return null;
  if (!Number.isInteger(c.tmdb) || (c.tmdb as number) < 1) return null;
  const media = c.type === "movie" ? "movie" : c.type === "tv" ? "tv" : null;
  if (!media) return null;
  const year =
    Number.isInteger(c.year) && (c.year as number) >= 1900 && (c.year as number) <= 2100
      ? c.year
      : undefined;
  return {
    externalId: `${media}/${c.tmdb}`,
    title: c.title.trim(),
    kind: media === "movie" ? "movie" : "series",
    year,
    tmdbId: c.tmdb,
    image: c.poster?.startsWith("/") ? `${TMDB}/w342${c.poster}` : undefined,
  };
}

export interface FluxoraCatalogue {
  items: ProviderItem[];
  totalPages: number;
}

export function parseCatalogue(json: string): FluxoraCatalogue {
  try {
    const d = JSON.parse(json) as { items?: Release[]; pages?: number };
    return {
      items: Array.isArray(d.items)
        ? d.items.map(toItem).filter((i): i is ProviderItem => !!i)
        : [],
      totalPages: Number(d.pages) || 1,
    };
  } catch {
    return { items: [], totalPages: 1 };
  }
}

/** L'API recommande de ne masquer le lecteur que sur une absence confirmée (`false`), jamais sur `null`. */
export function shouldEmbed(json: string): boolean {
  try {
    const d = JSON.parse(json) as { available?: boolean | null; should_embed?: boolean };
    return d.available !== false && d.should_embed !== false;
  } catch {
    return true;
  }
}

/** Iframe officielle, sans clé ni jeton `pk`. */
export function embedUrl(
  externalId: string,
  seasonBase: string,
  episode: number,
  lang: Lang,
): string | null {
  const m = ID_RE.exec(externalId);
  if (!m || !Number.isInteger(episode) || episode < 1 || episode > 9999) return null;
  const [, media, tmdb] = m;
  const q = new URLSearchParams({ tmdb, type: media, lang: lang === "dub" ? "vf" : "vo" });
  if (media === "tv") {
    const s = /(\d+)/.exec(seasonBase);
    const season = s ? Number(s[1]) : 1;
    if (season < 1 || season > 99) return null;
    q.set("season", String(season));
    q.set("episode", String(episode));
  }
  return `${SITE}/embed/zenix?${q.toString()}`;
}

async function api(path: string): Promise<string> {
  return (await getText(SITE + path, SITE + "/", 12000)).text;
}

/** Fenêtre maximale de 366 jours : 100 titres uniques par page (les ajouts S3 répètent les épisodes). */
const feed = (page: number) => {
  const to = new Date();
  const from = new Date(to.getTime() - 365 * 86_400_000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return `/api/releases?from=${iso(from)}&to=${iso(to)}&limit=${PAGE_SIZE}&page=${page}`;
};

/** L'API n'expose pas de recherche : on filtre les premières pages du catalogue (en parallèle). */
async function searchFeed(query: string): Promise<ProviderItem[]> {
  const q = normTitle(query);
  if (!q) return [];
  const first = parseCatalogue(await api(feed(1)));
  const pages = Math.min(first.totalPages || 1, SEARCH_PAGES);
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) => api(feed(i + 2)).then(parseCatalogue)),
  );
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  for (const d of [first, ...rest])
    for (const item of d.items)
      if (!seen.has(item.externalId) && normTitle(item.title).includes(q)) {
        seen.add(item.externalId);
        out.push(item);
      }
  return out;
}

export const fluxora: Provider = {
  id: "fluxora",
  name: "Fluxora",
  baseUrl: SITE + "/",
  enabled: true,

  async catalogue(p) {
    const n = Math.max(1, Math.floor(p));
    const d = parseCatalogue(await api(feed(n)));
    return { items: d.items, hasMore: n < d.totalPages, totalPages: d.totalPages };
  },

  async search(query) {
    return searchFeed(query);
  },

  async details(externalId) {
    const m = ID_RE.exec(externalId);
    if (!m) throw new Error("Identifiant invalide");
    const season: ProviderSeason =
      m[1] === "movie"
        ? { base: "film", label: "Film", kind: "video", langs: ["sub", "dub"] }
        : { base: "1", label: "Saison 1", kind: "video", langs: ["sub", "dub"] };
    return { seasons: [season] };
  },

  async episodeCount(externalId) {
    return ID_RE.test(externalId) ? 1 : 0;
  },

  async streams(externalId, seasonBase, episode, lang) {
    const url = embedUrl(externalId, seasonBase, episode, lang);
    const m = ID_RE.exec(externalId);
    if (!url || !m) return [];
    const q = new URLSearchParams({ tmdb: m[2], type: m[1], lang: lang === "dub" ? "vf" : "vo" });
    if (m[1] === "tv") {
      const s = /(\d+)/.exec(seasonBase);
      q.set("season", String(s ? Number(s[1]) : 1));
      q.set("episode", String(Math.floor(episode)));
    }
    // Sur panne de l'API ou état « non vérifié », on garde le lecteur visible.
    if (
      !shouldEmbed(
        await getText(`${SITE}/api/embed-player/availability?${q}`, SITE + "/", 8000).then(
          (r) => r.text,
        ),
      )
    )
      return [];
    return [{ kind: "iframe", url, host: "fluxora.sbs", lang }];
  },
};
