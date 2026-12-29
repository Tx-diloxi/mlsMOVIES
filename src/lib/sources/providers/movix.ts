import { getText } from "../http";
import type { Provider, ProviderItem } from "./types";

// movix-vostfr.lol (DLE) : HTML rendu côté serveur. Fiches /movie-vf/<id>/<Titre>.html (films ET épisodes de séries,
// chaque épisode est une fiche à part : « …-saison-N-episode-M »). L'externalId est « <id>/<slug> » (le slug est requis).
// ATTENTION : le « lecteur » du site (/vfmovie.php) ne diffuse qu'une vidéo-leurre (/Universal.mp4) puis redirige vers
// une page d'inscription : aucun flux réel n'est exposé, streams() renvoie donc toujours [].

const ORIGIN = "https://movix-vostfr.lol";
const ID_RE = /^\d{1,9}\/[^/\s"'<>?#\\]{1,200}$/;

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const abs = (u: string | undefined) => (u ? new URL(decode(u), ORIGIN + "/").href : undefined);

/** Cartes de liste (catalogue, recherche, suggestions). */
export function parseCards(html: string): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const re =
    /<a href="(?:https:\/\/movix-vostfr\.lol)?\/movie-vf\/(\d+)\/([^"/]+)\.html"[^>]*>([\s\S]*?)<h3[^>]*>([^<]*)<\/h3>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, id, slug, head, rawTitle] = m;
    if (seen.has(id)) continue;
    const title = decode(rawTitle);
    if (!title) continue;
    seen.add(id);
    const image = abs(/<img[^>]*src="([^"]+)"/.exec(head)?.[1]);
    // l'année est dans le bloc entre </a> et <h3>
    const tailStart = head.lastIndexOf("</a>");
    const meta = tailStart >= 0 ? head.slice(tailStart) : "";
    const year = Number(/<span>\s*((?:19|20)\d{2})\s*<\/span>/.exec(meta)?.[1]) || undefined;
    const isEp = /-saison-\d+-episode-\d+$/i.test(slug);
    out.push({
      externalId: `${id}/${slug}`,
      title,
      kind: isEp ? "series" : "movie",
      year,
      image,
      url: `${ORIGIN}/movie-vf/${id}/${slug}.html`,
    });
  }
  return out;
}

/** Y a-t-il une page suivante dans la pagination ? */
export function hasNextPage(html: string, section: string, page: number): boolean {
  return html.includes(`/${section}/page/${page + 1}/`);
}

export function parseDetails(html: string) {
  const desc = /<p class="text-gray-400 mt-3">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "";
  const image =
    abs(/"thumbnailUrl":\s*"([^"]+)"/.exec(html)?.[1]) ??
    abs(/class="aspect-\[2\/3\][^>]*>\s*<img src="([^"]+)"/.exec(html)?.[1]);
  const player = /<iframe[^>]*id="player"[^>]*src="([^"]+)"/.exec(html)?.[1];
  return { description: decode(desc.replace(/<[^>]+>/g, " ")), image, player: abs(player) };
}

export const movix: Provider = {
  id: "movix",
  name: "Movix",
  baseUrl: ORIGIN + "/",
  enabled: false,
  metadataOnly: true,

  async catalogue(page) {
    const p = Math.max(1, Math.floor(page) || 1);
    const section = "film-en-streaming";
    const url = p === 1 ? `${ORIGIN}/${section}/` : `${ORIGIN}/${section}/page/${p}/`;
    const res = await getText(url, ORIGIN + "/", 15000);
    const items = parseCards(res.text);
    return { items, hasMore: items.length > 0 && hasNextPage(res.text, section, p) };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    try {
      const res = await fetch(`${ORIGIN}/index.php?do=search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Referer: ORIGIN + "/",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/138.0.0.0 Safari/537.36",
        },
        body: new URLSearchParams({ do: "search", subaction: "search", story: q }),
        signal: AbortSignal.timeout(12000),
      });
      return res.ok ? parseCards(await res.text()) : [];
    } catch {
      return [];
    }
  },

  async details(externalId) {
    if (!ID_RE.test(externalId)) throw new Error("Identifiant invalide");
    const [id, slug] = externalId.split("/");
    const page = await getText(
      `${ORIGIN}/movie-vf/${id}/${encodeURIComponent(slug)}.html`,
      ORIGIN + "/",
      15000,
    );
    if (!page.text) throw new Error("Introuvable ou site indisponible");
    const d = parseDetails(page.text);
    return {
      description: d.description,
      image: d.image,
      seasons: [{ base: "film", label: "Film", kind: "video", langs: [] }],
    };
  },

  async episodeCount() {
    return 1;
  },

  // Aucun flux réel exposé par le site (lecteur-leurre + redirection d'inscription) : voir l'en-tête.
  async streams(externalId, seasonBase, episode) {
    if (!ID_RE.test(externalId) || seasonBase !== "film" || episode !== 1) return [];
    return [];
  },
};
