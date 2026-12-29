import { getText } from "../http";
import type { Provider, ProviderDetails, ProviderItem } from "./types";

// zagziv.fr : site éditorial (fiches, notes, bandes-annonces). HTML rendu côté serveur ;
// listes paginées via /api/liste?r=<rubrique>&page=N (JSON {html, suivante}), fiches via /api/resume?cle=<movie|tv>-<id>.
// Le site ne propose AUCUN lecteur de film/série (seulement la bande-annonce YouTube) : streams() renvoie [].

const ORIGIN = "https://zagziv.fr";
const SECTIONS = ["films", "series", "animation", "documentaires"] as const;
const ID_RE = /^(movie|tv)-\d{1,9}$/;

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();

/** Cartes <article class="carte" data-fiche="movie-123"> d'une page ou d'un fragment `html` de l'API. */
export function parseCards(html: string): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const re = /<article class="carte" data-fiche="((?:movie|tv)-\d+)">([\s\S]*?)<\/article>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, id, body] = m;
    if (seen.has(id)) continue;
    const title = decode(/<span>([^<]*)<\/span><\/button>/.exec(body)?.[1] ?? "");
    if (!title) continue;
    seen.add(id);
    const img = /<img[^>]*src="([^"]+)"/.exec(body)?.[1];
    const year =
      Number(/<span class="carte__bas"><span>((?:19|20)\d{2})<\/span>/.exec(body)?.[1]) ||
      undefined;
    out.push({
      externalId: id,
      title,
      kind: id.startsWith("tv-") ? "series" : "movie",
      year,
      image: img ? new URL(decode(img), ORIGIN).href : undefined,
      url: `${ORIGIN}/recherche?q=${encodeURIComponent(title)}`,
    });
  }
  return out;
}

export interface Resume {
  title: string;
  description?: string;
  image?: string;
  banner?: string;
  seasons: number;
  episodes: number;
  trailer?: string;
}

/** JSON de /api/resume. */
export function parseResume(json: string): Resume | null {
  try {
    const d = JSON.parse(json);
    if (!d || typeof d.t !== "string") return null;
    const abs = (p: unknown) =>
      typeof p === "string" && p ? new URL(p, ORIGIN + "/").href : undefined;
    return {
      title: d.t,
      description: typeof d.o === "string" && d.o ? d.o : undefined,
      image: abs(d.a),
      banner: abs(d.f),
      seasons: Number(d.sa) || 0,
      episodes: Number(d.ep) || 0,
      trailer: typeof d.v === "string" && /^[\w-]{11}$/.test(d.v) ? d.v : undefined,
    };
  } catch {
    return null;
  }
}

export function seasonsOf(id: string, r: Resume): ProviderDetails["seasons"] {
  if (id.startsWith("movie-")) return [{ base: "film", label: "Film", kind: "video", langs: [] }];
  const n = Math.max(1, r.seasons);
  return Array.from({ length: n }, (_, i) => ({
    base: `s${i + 1}`,
    label: `Saison ${i + 1}`,
    kind: "video" as const,
    langs: [],
  }));
}

async function resume(id: string): Promise<Resume> {
  if (!ID_RE.test(id)) throw new Error("Identifiant invalide");
  const res = await getText(`${ORIGIN}/api/resume?cle=${id}`, ORIGIN + "/", 15000);
  const r = parseResume(res.text);
  if (!r) throw new Error("Introuvable ou site indisponible");
  return r;
}

export const zagziv: Provider = {
  id: "zagziv",
  name: "Zagziv",
  baseUrl: ORIGIN + "/",
  enabled: false,
  metadataOnly: true,

  /** Pages 1..N d'une rubrique ; la page demandée est répartie sur les rubriques. */
  async catalogue(page) {
    const seen = new Map<string, ProviderItem>();
    let more = false;
    for (const s of SECTIONS) {
      const url = page <= 1 ? `${ORIGIN}/${s}` : `${ORIGIN}/api/liste?r=${s}&page=${page}`;
      const res = await getText(url, ORIGIN + "/", 15000);
      if (!res.text) continue;
      let html = res.text;
      if (page > 1) {
        try {
          const j = JSON.parse(res.text);
          html = String(j.html ?? "");
          if (j.suivante) more = true;
        } catch {
          continue;
        }
      } else if (/data-plus="r=/.test(html)) more = true;
      for (const i of parseCards(html)) seen.set(i.externalId, i);
    }
    return { items: [...seen.values()], hasMore: more };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    const res = await getText(
      `${ORIGIN}/recherche?q=${encodeURIComponent(q)}`,
      ORIGIN + "/",
      15000,
    );
    return parseCards(res.text);
  },

  async details(externalId) {
    const r = await resume(externalId);
    return {
      description: r.description,
      image: r.image,
      banner: r.banner,
      seasons: seasonsOf(externalId, r),
    };
  },

  async episodeCount(externalId, _seasonBase) {
    if (externalId.startsWith("movie-")) return 1;
    const r = await resume(externalId);
    return Math.max(1, Math.round(r.episodes / Math.max(1, r.seasons)));
  },

  // Aucun lecteur sur ce site (bande-annonce uniquement, ce n'est pas le contenu).
  async streams() {
    return [];
  },
};
