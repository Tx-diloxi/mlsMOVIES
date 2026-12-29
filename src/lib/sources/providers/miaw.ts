import { getText, USER_AGENT } from "../http";
import type { Provider, ProviderItem } from "./types";

// miaw.tv : application Next.js. Catalogue et recherche passent par l'API JSON publique du site ;
// les identifiants sont ceux de TMDB. Le lecteur (jetons signés après contrôle Cloudflare dans le
// navigateur) n'est volontairement PAS reproduit : miaw est « metadataOnly ».
const SITE = "https://miaw.tv";
const SLUG = /^[a-z0-9-]+$/i;

interface ApiTitle {
  kind?: string;
  id?: number;
  slug?: string;
  title?: string;
  year?: number;
  posterPath?: string;
  backdropPath?: string;
  anime?: boolean;
}

export function toItem(t: ApiTitle): ProviderItem | null {
  if (!t || !t.slug || !SLUG.test(t.slug) || !t.title || !Number.isInteger(t.id)) return null;
  const movie = t.kind === "movie";
  if (!movie && t.kind !== "series") return null;
  const poster = t.posterPath ? `https://image.tmdb.org/t/p/w342${t.posterPath}` : undefined;
  const banner = t.backdropPath ? `https://image.tmdb.org/t/p/w780${t.backdropPath}` : undefined;
  return {
    externalId: `${movie ? "film" : "series"}/${t.slug}`,
    title: t.title,
    kind: movie ? "movie" : t.anime ? "anime" : "series",
    year: t.year,
    tmdbId: t.id,
    image: poster,
    banner,
    url: `${SITE}/${movie ? "film" : "series"}/${t.slug}`,
  };
}

export function parseSearch(json: string): ProviderItem[] {
  try {
    const list = (JSON.parse(json) as { data?: { titles?: ApiTitle[] } }).data?.titles ?? [];
    return list.map(toItem).filter((i): i is ProviderItem => !!i);
  } catch {
    return [];
  }
}

export function parseNouveautes(json: string): ProviderItem[] {
  try {
    const days = (JSON.parse(json) as { days?: { titles?: ApiTitle[] }[] }).days ?? [];
    const seen = new Map<string, ProviderItem>();
    for (const d of days)
      for (const t of d.titles ?? []) {
        const i = toItem(t);
        if (i && !seen.has(i.externalId)) seen.set(i.externalId, i);
      }
    return [...seen.values()];
  } catch {
    return [];
  }
}

const unescape = (s: string) =>
  s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

export function parseDetails(html: string, slug: string) {
  const description = unescape(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "");
  const eps = new Map<number, number>();
  const re = new RegExp(`/series/${slug}/episode/(\\d+)/saison/(\\d+)`, "g");
  for (const m of html.matchAll(re))
    eps.set(Number(m[2]), Math.max(eps.get(Number(m[2])) ?? 0, Number(m[1])));
  return { description, seasons: eps };
}

async function api(path: string): Promise<string> {
  try {
    const res = await fetch(SITE + path, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", Referer: SITE + "/" },
      signal: AbortSignal.timeout(10000),
    });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  }
}

export const miaw: Provider = {
  id: "miaw",
  name: "Miaw",
  baseUrl: SITE + "/",
  enabled: false,
  metadataOnly: true,

  // Le site n'expose pas de listing complet : on prend les nouveautés des derniers jours.
  async catalogue(page) {
    if (page > 1) return { items: [], hasMore: false };
    return { items: parseNouveautes(await api("/api/nouveautes")), hasMore: false };
  },

  async search(query) {
    return parseSearch(await api(`/api/search?q=${encodeURIComponent(query.slice(0, 80))}`));
  },

  async details(externalId) {
    const m = /^(film|series)\/([a-z0-9-]+)$/i.exec(externalId);
    if (!m) throw new Error("Identifiant invalide");
    const page = await getText(`${SITE}/${m[1]}/${m[2]}`, SITE + "/", 15000);
    if (!page.text) throw new Error("Introuvable ou site indisponible");
    const d = parseDetails(page.text, m[2]);
    const seasons =
      m[1] === "film"
        ? [{ base: "film", label: "Film", kind: "video" as const, langs: [] as string[] }]
        : [...d.seasons.keys()]
            .sort((a, b) => a - b)
            .map((n) => ({
              base: String(n),
              label: `Saison ${n}`,
              kind: "video" as const,
              langs: [] as string[],
            }));
    return { description: d.description, seasons };
  },

  async episodeCount(externalId, seasonBase) {
    const m = /^(film|series)\/([a-z0-9-]+)$/i.exec(externalId);
    if (!m) return 0;
    if (m[1] === "film") return 1;
    const page = await getText(`${SITE}/series/${m[2]}`, SITE + "/", 15000);
    return parseDetails(page.text, m[2]).seasons.get(Number(seasonBase)) ?? 0;
  },
};
