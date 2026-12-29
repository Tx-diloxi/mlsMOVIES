import { getText } from "../http";
import type {
  Kind,
  Provider,
  ProviderDetails,
  ProviderItem,
  ProviderSeason,
  ProviderStream,
} from "./types";

// fexini.fr : vitrine WordPress qui liste des titres (films / séries / animes) et renvoie vers les fiches
// de cinefiche.com (/fiches/<id>/<slug>). Les fiches embarquent leurs données en JSON (window.bootstrapData).
// Le site ne propose pas de lecteur : bandes-annonces YouTube et liens de location/achat légaux seulement.
// streams() ne renvoie donc que d'éventuelles vidéos « complètes » de la fiche (en pratique aucune).

const ORIGIN = "https://www.fexini.fr";
const FICHE = "https://www.cinefiche.com";
const ID_RE = /^\d{1,9}$/;

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .trim();

const SECTIONS: { path: string; kind: Kind }[] = [
  { path: "/les-films", kind: "movie" },
  { path: "/les-series", kind: "series" },
  { path: "/animes", kind: "anime" },
];

// Le slug est ignoré par le serveur mais requis pour obtenir la page complète (JSON embarqué).
const ficheUrl = (id: string) => `${FICHE}/fiches/${id}`;

/** Section du catalogue (liste complète rendue côté serveur : <li data-catalog-item>). */
export function parseSection(html: string, kind: Kind): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const re =
    /<a class="list__link" href="https:\/\/www\.cinefiche\.com\/fiches\/(\d+)\/[^"]*">\s*<span class="list__name">([^<]*)<\/span>\s*<span class="list__meta">([^<]*)<\/span>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, id, rawTitle, meta] = m;
    const title = decode(rawTitle);
    if (!title || seen.has(id)) continue;
    seen.add(id);
    const year = Number(/((?:19|20)\d{2})/.exec(meta)?.[1]) || undefined;
    out.push({ externalId: id, title, kind, year, url: ficheUrl(id) });
  }
  return out;
}

/** Résultats de recherche (?s=) : grille d'affiches avec badge film / série. */
export function parseSearch(html: string): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const re =
    /<a class="posterGrid__link" href="https:\/\/www\.cinefiche\.com\/fiches\/(\d+)\/[^"]*">([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, id, body] = m;
    const title = decode(/<span class="posterGrid__title">([^<]*)<\/span>/.exec(body)?.[1] ?? "");
    if (!title || seen.has(id)) continue;
    seen.add(id);
    const badge = /posterBadge">([^<]*)</.exec(body)?.[1]?.toLowerCase() ?? "";
    const image = /<img[^>]*src="(https:[^"]+)"/.exec(body)?.[1];
    out.push({
      externalId: id,
      title,
      kind: /s[ée]rie/.test(badge) ? "series" : "movie",
      image,
      url: ficheUrl(id),
    });
  }
  return out;
}

export interface FicheData {
  isSeries: boolean;
  description?: string;
  image?: string;
  banner?: string;
  seasons: { number: number; episodes: number }[];
  videos: { src: string; category: string; season?: number; episode?: number }[];
}

/** Fiche cinefiche : JSON window.bootstrapData → loaders.titlePage. */
export function parseFiche(html: string): FicheData | null {
  const raw = /window\.bootstrapData = (\{.*\});?\s*$/m.exec(html)?.[1];
  if (!raw) return null;
  let page: any;
  try {
    page = JSON.parse(raw)?.loaders?.titlePage;
  } catch {
    return null;
  }
  const t = page?.title;
  if (!t) return null;
  const seasons = ((page.seasons?.data ?? []) as any[])
    .filter((s) => Number.isInteger(s.number) && s.number > 0)
    .map((s) => ({ number: s.number as number, episodes: Number(s.episodes_count) || 0 }))
    .sort((a, b) => a.number - b.number);
  const videos = ((t.videos ?? []) as any[])
    .filter((v) => typeof v.src === "string")
    .map((v) => ({
      src: v.src as string,
      category: String(v.category ?? ""),
      season: v.season_num ?? undefined,
      episode: v.episode_num ?? undefined,
    }));
  return {
    isSeries: !!t.is_series || t.type === "series",
    description: (t.custom_description || t.description || undefined) as string | undefined,
    image: t.poster || undefined,
    banner: t.backdrop || undefined,
    seasons,
    videos,
  };
}

export function seasonsOf(f: FicheData): ProviderSeason[] {
  if (!f.isSeries) return [{ base: "film", label: "Film", kind: "video", langs: [] }];
  if (!f.seasons.length) return [{ base: "1", label: "Saison 1", kind: "video", langs: [] }];
  return f.seasons.map((s) => ({
    base: String(s.number),
    label: `Saison ${s.number}`,
    kind: "video",
    langs: [],
  }));
}

/** Vidéos de lecture (pas les bandes-annonces / extraits) correspondant à la saison/épisode. */
export function playableVideos(
  f: FicheData,
  season: number | undefined,
  episode: number,
): FicheData["videos"] {
  return f.videos.filter(
    (v) =>
      /^https:\/\//i.test(v.src) &&
      /^(full|film|movie|episode|stream)/i.test(v.category) &&
      (season === undefined ||
        ((v.season ?? season) === season && (v.episode ?? episode) === episode)),
  );
}

async function fiche(id: string): Promise<FicheData> {
  if (!ID_RE.test(id)) throw new Error("Identifiant invalide");
  const res = await getText(`${ficheUrl(id)}/x`, ORIGIN + "/", 15000);
  const f = res.text ? parseFiche(res.text) : null;
  if (!f) throw new Error("Fiche introuvable ou site indisponible");
  return f;
}

export const fexini: Provider = {
  id: "fexini",
  name: "Fexini",
  baseUrl: ORIGIN + "/",
  enabled: false,
  metadataOnly: true,

  // Une « page » = une section (1 films, 2 séries, 3 animes) ; chaque section est servie en entier.
  async catalogue(page) {
    const s = SECTIONS[page - 1];
    if (!s) return { items: [], hasMore: false };
    const res = await getText(ORIGIN + s.path, ORIGIN + "/", 15000);
    return { items: parseSection(res.text, s.kind), hasMore: page < SECTIONS.length };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    const res = await getText(`${ORIGIN}/?s=${encodeURIComponent(q)}`, ORIGIN + "/", 15000);
    return parseSearch(res.text);
  },

  async details(externalId): Promise<ProviderDetails> {
    const f = await fiche(externalId);
    return { description: f.description, image: f.image, banner: f.banner, seasons: seasonsOf(f) };
  },

  async episodeCount(externalId, seasonBase) {
    const f = await fiche(externalId);
    if (!f.isSeries) return 1;
    return f.seasons.find((s) => String(s.number) === seasonBase)?.episodes ?? 0;
  },

  async streams(externalId, seasonBase, episode, lang) {
    const f = await fiche(externalId);
    let season: number | undefined;
    if (f.isSeries) {
      if (!/^\d{1,3}$/.test(seasonBase)) return [];
      season = Number(seasonBase);
    } else if (seasonBase !== "film" || episode !== 1) return [];
    return playableVideos(f, season, episode).map((v): ProviderStream => ({
      kind: "iframe",
      url: v.src,
      host: new URL(v.src).hostname,
      lang,
    }));
  },
};
