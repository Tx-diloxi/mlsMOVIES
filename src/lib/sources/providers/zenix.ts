import { getText } from "../http";
import type { Lang, Provider, ProviderItem, ProviderSeason, ProviderStream } from "./types";

// zenix.icu : site Laravel/Livewire rendu côté serveur. Catalogue = /movies?page=N et /tv-shows?page=N
// (cartes avec identifiants TMDB), recherche = /ajax/search/suggest?q= (JSON public), fiches
// /movie/<slug> et /tv-show/<slug>, épisodes /episode/<slug>/<saison>-<épisode>. Le lecteur est une
// iframe https (fluxora.sbs/embed/zenix?...) dont l'URL figure en clair dans la page : aucun jeton signé.
const FALLBACK = "https://zenix.wtf";
const CONFIG_URL = "https://zenix.lol/config.js";
const SLUG = /^-?[a-z0-9][a-z0-9-]*$/i;
const PAGE_SIZE = 40;

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .trim();

/** externalId = "movie/<slug>" ou "tv-show/<slug>". */
export function parseId(externalId: string): { type: "movie" | "tv-show"; slug: string } | null {
  const m = /^(movie|tv-show)\/([^/?#]+)$/.exec(externalId);
  if (!m || !SLUG.test(m[2])) return null;
  return { type: m[1] as "movie" | "tv-show", slug: m[2] };
}

function item(
  site: string,
  type: string,
  slug: string,
  title: string,
  year: number | undefined,
  image: string | undefined,
  tmdbId?: number,
): ProviderItem | null {
  const t = type === "movie" ? "movie" : type === "tv" || type === "tv-show" ? "tv-show" : null;
  if (!t || !SLUG.test(slug) || !title) return null;
  return {
    externalId: `${t}/${slug}`,
    title,
    kind: t === "movie" ? "movie" : "series",
    year,
    tmdbId,
    image: image && /^https:\/\//.test(image) ? image : undefined,
    url: `${site}/${t}/${slug}`,
  };
}

/** Cartes d'une page de liste (/movies, /tv-shows). */
export function parseList(html: string, site = FALLBACK): ProviderItem[] {
  const out = new Map<string, ProviderItem>();
  const re =
    /<div class="zenix-card[^"]*"([\s\S]*?)>\s*<a href="https:\/\/zenix\.[a-z]+\/(movie|tv-show)\/([^"?]+)"[\s\S]*?<\/picture>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [block, attrs, type, slug] = m;
    const title = decode(/data-title="([^"]*)"/.exec(attrs)?.[1] ?? "");
    const year = Number(/data-year="((?:19|20)\d{2})"/.exec(attrs)?.[1]) || undefined;
    const tmdb = Number(/data-tmdb-id="(\d+)"/.exec(attrs)?.[1]) || undefined;
    const image = /data-src="(https:[^"]+)"/.exec(block)?.[1];
    const i = item(site, type === "movie" ? "movie" : "tv", slug, title, year, image, tmdb);
    if (i && !out.has(i.externalId)) out.set(i.externalId, i);
  }
  return [...out.values()];
}

/** Réponse JSON de /ajax/search/suggest. */
export function parseSearch(json: string, site = FALLBACK): ProviderItem[] {
  try {
    const posts = (JSON.parse(json) as { posts?: Record<string, string>[] }).posts ?? [];
    const out: ProviderItem[] = [];
    for (const p of posts) {
      const m = /^https:\/\/zenix\.[a-z]+\/(movie|tv-show)\/([^/?#]+)$/.exec(p.url ?? "");
      if (!m) continue;
      const i = item(
        site,
        m[1] === "movie" ? "movie" : "tv",
        m[2],
        decode(p.title ?? ""),
        Number(p.year) || undefined,
        p.image,
      );
      if (i) out.push(i);
    }
    return out;
  } catch {
    return [];
  }
}

export interface ZenixDetails {
  description?: string;
  image?: string;
  /** saison → numéro d'épisode maximal */
  seasons: Map<number, number>;
}

export function parseDetails(html: string): ZenixDetails {
  const description =
    decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "") || undefined;
  const image = /<meta property="og:image" content="(https:[^"]+)"/.exec(html)?.[1];
  const seasons = new Map<number, number>();
  for (const m of html.matchAll(
    /href="https:\/\/zenix\.[a-z]+\/episode\/[^"/]+\/(\d{1,3})-(\d{1,4})"/g,
  )) {
    const s = Number(m[1]);
    seasons.set(s, Math.max(seasons.get(s) ?? 0, Number(m[2])));
  }
  return { description, image, seasons };
}

/** URL de l'iframe du lecteur (page film ou épisode). */
export function parseStreamLink(html: string): string | undefined {
  const raw = /streamLink:\s*'(https:\/\/[^']+)'/.exec(html)?.[1];
  if (!raw) return undefined;
  const url = decode(raw);
  try {
    return new URL(url).protocol === "https:" ? url : undefined;
  } catch {
    return undefined;
  }
}

/** Langue : l'embed accepte lang=vf (français) ou lang=vo (version originale). */
export function withLang(url: string, lang: Lang): string {
  const u = new URL(url);
  u.searchParams.set("lang", lang === "dub" ? "vf" : "vo");
  return u.toString();
}

// Pages lourdes (300-500 Ko), parfois ~35 s : délai large et une nouvelle tentative.
/** config.js officiel : ZENIX_ACTIVE_URL (https, hôte « zenix.* » seulement), sinon repli. */
export function parseActiveUrl(js: string): string {
  const raw = /ZENIX_ACTIVE_URL\s*=\s*["']([^"']+)["']/.exec(js)?.[1];
  try {
    const u = new URL(raw ?? "");
    if (u.protocol === "https:" && u.hostname.startsWith("zenix.") && !u.username && !u.password)
      return u.origin;
  } catch {
    /* repli */
  }
  return FALLBACK;
}

let cache: { site: string; at: number } | undefined;
async function baseUrl(): Promise<string> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.site;
  const res = await getText(CONFIG_URL, CONFIG_URL, 10000);
  cache = { site: parseActiveUrl(res.text), at: Date.now() };
  return cache.site;
}

async function page(path: string) {
  const site = await baseUrl();
  const r = await getText(site + path, site + "/", 60000);
  return r.status === 0 ? getText(site + path, site + "/", 60000) : r;
}

export const zenix: Provider = {
  id: "zenix",
  name: "Zenix",
  baseUrl: FALLBACK + "/",
  enabled: true,

  async catalogue(p) {
    const n = Math.max(1, Math.floor(p));
    const [films, series] = await Promise.all([
      page(`/movies?page=${n}`),
      page(`/tv-shows?page=${n}`),
    ]);
    const site = await baseUrl();
    const a = parseList(films.text, site);
    const b = parseList(series.text, site);
    return { items: [...a, ...b], hasMore: a.length >= PAGE_SIZE || b.length >= PAGE_SIZE };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    const res = await page(`/ajax/search/suggest?q=${encodeURIComponent(q)}`);
    return parseSearch(res.text, await baseUrl());
  },

  async details(externalId) {
    const id = parseId(externalId);
    if (!id) throw new Error("Identifiant invalide");
    const res = await page(`/${id.type}/${id.slug}`);
    if (!res.text) throw new Error("Introuvable ou site indisponible");
    const d = parseDetails(res.text);
    const seasons: ProviderSeason[] =
      id.type === "movie"
        ? [{ base: "film", label: "Film", kind: "video", langs: ["sub", "dub"] }]
        : [...d.seasons.keys()]
            .sort((x, y) => x - y)
            .map((s) => ({
              base: String(s),
              label: s === 0 ? "Spéciaux" : `Saison ${s}`,
              kind: "video" as const,
              langs: ["sub", "dub"],
            }));
    return { description: d.description, image: d.image, seasons };
  },

  async episodeCount(externalId, seasonBase) {
    const id = parseId(externalId);
    if (!id) throw new Error("Identifiant invalide");
    if (id.type === "movie") return 1;
    if (!/^\d{1,3}$/.test(seasonBase)) return 0;
    const res = await page(`/tv-show/${id.slug}`);
    return parseDetails(res.text).seasons.get(Number(seasonBase)) ?? 0;
  },

  async streams(externalId, seasonBase, episode, lang) {
    const id = parseId(externalId);
    if (!id || !Number.isInteger(episode) || episode < 1 || episode > 9999) return [];
    let path: string;
    if (id.type === "movie") {
      if (seasonBase !== "film" || episode !== 1) return [];
      path = `/movie/${id.slug}`;
    } else {
      if (!/^\d{1,3}$/.test(seasonBase)) return [];
      path = `/episode/${id.slug}/${Number(seasonBase)}-${episode}`;
    }
    const res = await page(path);
    const link = parseStreamLink(res.text);
    if (!link) return [];
    const url = withLang(link, lang);
    const s: ProviderStream = { kind: "iframe", url, host: new URL(url).hostname, lang };
    return [s];
  },
};
