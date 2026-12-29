import { getText } from "../http";
import type {
  Lang,
  Provider,
  ProviderDetails,
  ProviderItem,
  ProviderSeason,
  ProviderStream,
} from "./types";

const ORIGIN = "https://www.cpasmieux.is";
const ID_RE = /^\d+-[a-z0-9-]{1,150}$/i;

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const abs = (u: string | undefined) => (u ? (u.startsWith("/") ? ORIGIN + u : u) : undefined);

/** Cartes de la grille (catalogue, genre, recherche). externalId = "<id>-<slug>". */
export function parseCards(html: string): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const re = /<a class="mi2-in-link" href="\/(\d+-[a-z0-9-]+)\.html"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, id, body] = m;
    if (seen.has(id)) continue;
    const title = decode(/<div class="mi2-title">([^<]*)<\/div>/.exec(body)?.[1] ?? "");
    if (!title) continue;
    seen.add(id);
    const image = abs(/<img src="([^"]+)"/.exec(body)?.[1]);
    // Pas de marqueur explicite : le poster d'une série contient « saison ».
    const kind = /saison/i.test(image ?? "") ? "series" : "movie";
    out.push({ externalId: id, title, kind, image, url: `${ORIGIN}/${id}.html` });
  }
  return out;
}

export interface Page {
  title: string;
  description: string;
  image?: string;
  year?: number;
  /** Saisons listées sur la fiche série ({base: slug de la page saison}). */
  seasons: { base: string; label: string }[];
  /** Numéros d'épisodes listés sur une page saison. */
  episodes: number[];
  /** Lecteurs (iframes) de la page film / épisode. */
  players: { url: string; host: string }[];
}

export function parsePage(html: string): Page {
  const title = decode(
    /<h1 class="kino-h">([^<]*?)(?: en Streaming)?<\/h1>/i.exec(html)?.[1] ?? "",
  );
  const descBlock =
    /<p class="full-desc">[\s\S]*?<\/p>\s*<p><span>([\s\S]*?)<\/span>/.exec(html)?.[1] ?? "";
  const description = decode(descBlock.replace(/<[^>]+>/g, ""));
  const image = abs(/class="full-poster[^"]*">\s*<img src="([^"]+)"/.exec(html)?.[1]);
  const year = Number(/Date de sortie:<\/span>\s*((?:19|20)\d{2})/.exec(html)?.[1]) || undefined;

  const seasons: Page["seasons"] = [];
  const seasonsBlock =
    /Sélectionner une saison[\s\S]*?(?=<div class="smart-text|<div class="seasons"|$)/.exec(
      html,
    )?.[0] ?? "";
  for (const m of seasonsBlock.matchAll(
    /<a href="\/(\d+-[a-z0-9-]+)\.html"[^>]*>[\s\S]*?<figcaption>([^<]*)<\/figcaption>/gi,
  )) {
    seasons.push({ base: m[1], label: decode(m[2]).replace(/^./, (c) => c.toUpperCase()) });
  }

  const episodes = [
    ...new Set(
      [...html.matchAll(/href="\/\d+-[a-z0-9-]+-episode-(\d+)\.html"/gi)].map((m) => Number(m[1])),
    ),
  ].sort((a, b) => a - b);

  const players: Page["players"] = [];
  for (const m of html.matchAll(/class="lien[^"]*"\s+data-url="(https:\/\/[^"]+)"/g)) {
    const url = decode(m[1]).replace(/&amp;/g, "&");
    try {
      players.push({ url, host: new URL(url).hostname });
    } catch {
      /* URL invalide : ignorée */
    }
  }
  return { title, description, image, year, seasons, episodes, players };
}

export const isSeriesPage = (html: string) => /Sélectionner une saison/.test(html);

async function page(path: string, timeout = 15000): Promise<string> {
  const r = await getText(ORIGIN + path, ORIGIN + "/", timeout);
  return r.text;
}

export const cpasmieux: Provider = {
  id: "cpasmieux",
  name: "CpasMieux",
  baseUrl: ORIGIN + "/",
  enabled: true,

  async catalogue(p) {
    const n = Math.max(1, Math.floor(p));
    const suffix = n === 1 ? "" : `${n}/`;
    const [films, series] = await Promise.all([
      page(`/filmstreaming/${suffix}`),
      page(`/seriestreaming/${suffix}`),
    ]);
    const f = parseCards(films).map((i) => ({ ...i, kind: "movie" as const }));
    const s = parseCards(series).map((i) => ({ ...i, kind: "series" as const }));
    return { items: [...f, ...s], hasMore: f.length > 0 || s.length > 0 };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    return parseCards(await page(`/search/${encodeURIComponent(q)}/`, 10000));
  },

  async details(externalId): Promise<ProviderDetails> {
    if (!ID_RE.test(externalId)) throw new Error("Identifiant invalide");
    const html = await page(`/${externalId}.html`);
    if (!html) throw new Error("Introuvable ou site indisponible");
    const d = parsePage(html);
    let seasons: ProviderSeason[];
    if (isSeriesPage(html) && d.seasons.length) {
      seasons = d.seasons.map((s) => ({
        base: s.base,
        label: s.label,
        kind: "video" as const,
        langs: [],
      }));
    } else if (isSeriesPage(html) || d.episodes.length) {
      seasons = [{ base: externalId, label: "Saison", kind: "video", langs: [] }];
    } else {
      seasons = [{ base: "film", label: "Film", kind: "video", langs: [] }];
    }
    return { description: d.description || undefined, image: d.image, seasons };
  },

  async episodeCount(externalId, seasonBase) {
    if (seasonBase === "film") return 1;
    if (!ID_RE.test(seasonBase)) return 0;
    const d = parsePage(await page(`/${seasonBase}.html`));
    return d.episodes.length ? Math.max(...d.episodes) : 0;
  },

  async streams(externalId, seasonBase, episode, lang: Lang) {
    if (!ID_RE.test(externalId)) return [];
    let path: string;
    if (seasonBase === "film") {
      if (episode !== 1) return [];
      path = `/${externalId}.html`;
    } else {
      if (!ID_RE.test(seasonBase) || !Number.isInteger(episode) || episode < 1) return [];
      path = `/${seasonBase}-episode-${episode}.html`;
    }
    const d = parsePage(await page(path));
    // La langue n'est pas exposée par lien : on renvoie la langue demandée.
    return d.players.map((p): ProviderStream => ({
      kind: "iframe",
      url: p.url,
      host: p.host,
      lang,
    }));
  },
};
