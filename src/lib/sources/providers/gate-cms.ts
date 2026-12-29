import { getText } from "../http";
import type { Provider, ProviderItem, ProviderStream } from "./types";

// Famille de sites au même CMS (kalkov, mivdor, bodlav, ivdid, pikrov, modmiv) : la racine n'affiche qu'un lien « Entrer »
// vers /<jeton>/home/<nom>. Le jeton est lu à chaque fois sur la page d'accueil (mis en cache).

const decode = (s: string) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/[‎‏]/g, "")
    .trim();

/** Lien « Entrer » de la page d'accueil → jeton de chemin. */
export function parseGateToken(html: string): string | null {
  const a = /<a\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = a.exec(html))) {
    if (!/Entrer|rayon|\bid="[a-z]+c"/i.test(m[0])) continue;
    const href = /href="\/?([a-z0-9]{4,32})\/?"/i.exec(m[0])?.[1];
    if (href) return href;
  }
  return null;
}

export function parseCards(html: string, base: string): ProviderItem[] {
  const out: ProviderItem[] = [];
  const seen = new Set<string>();
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `<div class="c c\\d"[^>]*>([\\s\\S]*?)<a class="c__titre" href="${esc}/b/[a-z0-9_-]+/(\\d+)">([^<]*)</a>([\\s\\S]*?)</div>`,
    "g",
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const [, head, id, rawTitle, tail] = m;
    if (seen.has(id)) continue;
    const title = decode(rawTitle);
    if (!title) continue;
    seen.add(id);
    const year = Number(/<span>((?:19|20)\d{2})<\/span>/.exec(tail)?.[1]) || undefined;
    const image = /<img[^>]*src="(https:[^"]+)"/.exec(head)?.[1];
    out.push({ externalId: id, title, kind: "movie", year, image });
  }
  return out;
}

export function parseCategories(html: string, base: string): string[] {
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`href="${esc}/c/[a-z0-9_-]+/(\\d+)/0"`, "g");
  return [...new Set([...html.matchAll(re)].map((m) => m[1]))];
}

export function parseFilm(html: string) {
  const description = decode(/<p class="resume__texte">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "");
  const iframe = /<iframe[^>]*class="lecteur__film"[^>]*src="([^"]+)"/.exec(html)?.[1];
  const image = /class="grande-affiche"[^>]*src="(https:[^"]+)"/.exec(html)?.[1];
  return { description, iframe: iframe ? decode(iframe) : undefined, image };
}

export function gateProvider(id: string, siteUrl: string): Provider {
  const origin = new URL(siteUrl).origin;
  const name = id; // chemin /home/<nom>
  let cache: { base: string; at: number } | undefined;

  async function base(): Promise<string> {
    if (cache && Date.now() - cache.at < 10 * 60_000) return cache.base;
    const root = await getText(origin + "/", origin + "/");
    const token = parseGateToken(root.text);
    if (!token) throw new Error(`${id}: lien « Entrer » introuvable`);
    cache = { base: `${origin}/${token}`, at: Date.now() };
    return cache.base;
  }

  return {
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
    baseUrl: origin + "/",
    enabled: true,

    async catalogue(page) {
      const b = await base();
      const home = await getText(`${b}/home/${name}`, origin + "/", 15000);
      const bPath = new URL(b).pathname;
      const cats = parseCategories(home.text, bPath);
      const seen = new Map<string, ProviderItem>();
      if (page === 1) for (const i of parseCards(home.text, bPath)) seen.set(i.externalId, i);
      let more = false;
      for (const c of cats) {
        const res = await getText(`${b}/c/${name}/${c}/${page - 1}`, origin + "/", 15000);
        const items = parseCards(res.text, bPath);
        if (items.length >= 20) more = true;
        for (const i of items) seen.set(i.externalId, i);
      }
      return {
        items: [...seen.values()].map((i) => ({ ...i, url: `${b}/b/${name}/${i.externalId}` })),
        hasMore: more,
      };
    },

    async search(query) {
      const b = await base();
      const res = await fetchSearch(`${b}/home/${name}`, origin, query);
      return parseCards(res, new URL(b).pathname).map((i) => ({
        ...i,
        url: `${b}/b/${name}/${i.externalId}`,
      }));
    },

    async details(externalId) {
      if (!/^\d+$/.test(externalId)) throw new Error("Identifiant invalide");
      const b = await base();
      const page = await getText(`${b}/b/${name}/${externalId}`, origin + "/", 15000);
      if (!page.text) throw new Error("Introuvable ou site indisponible");
      const f = parseFilm(page.text);
      return {
        description: f.description,
        image: f.image,
        seasons: [{ base: "film", label: "Film", kind: "video", langs: [] }],
      };
    },

    async episodeCount() {
      return 1;
    },

    async streams(externalId, seasonBase, episode, lang) {
      if (!/^\d+$/.test(externalId) || seasonBase !== "film" || episode !== 1) return [];
      const b = await base();
      const page = await getText(`${b}/b/${name}/${externalId}`, origin + "/", 15000);
      const f = parseFilm(page.text);
      if (!f.iframe || !/^https:\/\//i.test(f.iframe)) return [];
      // La langue n'est pas indiquée par le site : on renvoie la langue demandée.
      const s: ProviderStream = {
        kind: "iframe",
        url: f.iframe,
        host: new URL(f.iframe).hostname,
        lang,
      };
      return [s];
    },
  };
}

async function fetchSearch(url: string, origin: string, query: string): Promise<string> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Referer: origin + "/",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/138.0.0.0 Safari/537.36",
      },
      body: new URLSearchParams({ searchword: query.slice(0, 80) }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok ? await res.text() : "";
  } catch {
    return "";
  }
}
