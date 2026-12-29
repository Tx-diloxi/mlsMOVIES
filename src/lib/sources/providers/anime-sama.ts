import { getText } from "../http";
import {
  SITE,
  absolute,
  hasNextPage,
  parseAnimePage,
  parseCards,
  parseEpsArrays,
  parseHlsSource,
  parseJeton,
  parseLienResponse,
  parseScanChapters,
  parseScanName,
  parseSendvidSource,
  parseSibnetSource,
  type EpsArrays,
} from "./anime-sama.parsers";
import type { Lang, Provider, ProviderItem, ProviderStream } from "./types";

// Adapté de mlsANIME (anime-sama.server.ts) : scraping, pas d'API officielle.
const SLUG = /^[a-z0-9-]+$/i;
const BASE = /^[a-z0-9_-]+$/i;
const LANGS: Record<Lang, string[]> = { sub: ["vostfr"], dub: ["vf", "vf1", "vf2"] };

const toItem = (c: {
  slug: string;
  title: string;
  image: string;
  banner: string;
}): ProviderItem => ({
  externalId: c.slug,
  title: c.title,
  kind: "anime",
  image: c.image,
  banner: c.banner,
  url: `${SITE}/catalogue/${c.slug}/`,
});

async function panel(slug: string, path: string) {
  const root = `${SITE}/catalogue/${slug}/`;
  return (await getText(`${root}${path}/`, root, 8000)).text;
}

async function arrays(
  slug: string,
  path: string,
): Promise<{ eps: EpsArrays; jeton: string | null }> {
  const html = await panel(slug, path);
  return { eps: parseEpsArrays(html), jeton: parseJeton(html) };
}

async function resolve(url: string, lang: Lang): Promise<ProviderStream | null> {
  const host = (url.match(/^https?:\/\/([^/]+)/i)?.[1] ?? "").toLowerCase();
  try {
    if (host.includes("sibnet.ru")) {
      const raw = parseSibnetSource((await getText(url, SITE + "/")).text);
      if (raw) return { kind: "mp4", url: raw, host: "Sibnet", lang, referer: url };
    } else if (host.includes("sendvid")) {
      const page = await getText(url, SITE + "/");
      if (page.status === 404) return null; // vidéo supprimée
      const raw = parseSendvidSource(page.text);
      if (raw) return { kind: "mp4", url: raw, host: "Sendvid", lang, referer: url };
    } else if (/ansembed|vidmoly|vidspeed/.test(host)) {
      const raw = parseHlsSource((await getText(url, SITE + "/")).text);
      if (raw) return { kind: "hls", url: raw, host, lang, referer: url };
    }
  } catch {
    /* repli iframe */
  }
  return /^https:\/\//i.test(url) ? { kind: "iframe", url, host, lang } : null;
}

export const animeSama: Provider = {
  id: "anime-sama",
  name: "Anime-Sama",
  baseUrl: SITE,
  enabled: true,

  async catalogue(page) {
    const res = await getText(`${SITE}/catalogue/?page=${page}`, SITE + "/", 15000);
    return { items: parseCards(res.text).map(toItem), hasMore: hasNextPage(res.text, page) };
  },

  async search(query) {
    const res = await getText(`${SITE}/catalogue/?search=${encodeURIComponent(query)}`, SITE + "/");
    return parseCards(res.text).map(toItem);
  },

  async details(slug) {
    if (!SLUG.test(slug)) throw new Error("Identifiant invalide");
    const res = await getText(`${SITE}/catalogue/${slug}/`, SITE + "/", 15000);
    if (!res.text) throw new Error("Introuvable ou site indisponible");
    const p = parseAnimePage(res.text, slug);
    return {
      description: p.description,
      image: p.siteImage,
      banner: p.siteImage,
      seasons: p.seasons.map((s) => ({
        base: s.base,
        label: s.label,
        kind: s.kind === "scan" ? "scan" : "video",
        langs: s.langs,
      })),
    };
  },

  async episodeCount(slug, base) {
    if (!SLUG.test(slug) || !BASE.test(base.replace(/\//g, "_"))) return 0;
    let max = 0;
    for (const l of ["vostfr", "vf"]) {
      const { eps } = await arrays(slug, `${base}/${l}`);
      max = Math.max(max, ...Object.values(eps).map((a) => a.length), 0);
    }
    return max;
  },

  async streams(slug, base, episode, lang) {
    if (!SLUG.test(slug) || !BASE.test(base.replace(/\//g, "_")) || episode < 1) return [];
    const out: ProviderStream[] = [];
    for (const l of LANGS[lang]) {
      const { eps, jeton } = await arrays(slug, `${base}/${l}`);
      const raws = Object.values(eps)
        .map((a) => a[episode - 1])
        .filter(Boolean);
      const urls = await Promise.all(
        raws.map(async (raw) => {
          if (!/^lien:/i.test(raw)) return raw;
          if (!jeton) return null;
          const r = await getText(
            `${SITE}/api/lien.php?j=${encodeURIComponent(jeton)}&l=${encodeURIComponent(raw.replace(/^lien:/i, ""))}`,
            SITE + "/",
          );
          return parseLienResponse(r.text);
        }),
      );
      const resolved = await Promise.all(
        urls.filter((u): u is string => !!u).map((u) => resolve(absolute(u), lang)),
      );
      out.push(...resolved.filter((s): s is ProviderStream => !!s));
    }
    return out;
  },

  async scanChapters(slug, base) {
    if (!SLUG.test(slug) || !BASE.test(base)) return [];
    const root = `${SITE}/catalogue/${slug}/`;
    const page = await getText(`${root}${base}/vf/`, root, 12000);
    const name = parseScanName(page.text);
    if (!name) return [];
    const res = await getText(
      `${SITE}/s2/scans/get_nb_chap_et_img.php?oeuvre=${encodeURIComponent(name)}`,
      root,
      12000,
    );
    return parseScanChapters(res.text).map((c) => ({
      ...c,
      pageUrlTemplate: `${SITE}/s2/scans/${encodeURIComponent(name)}/${c.number}/{n}.jpg`,
    }));
  },
};
