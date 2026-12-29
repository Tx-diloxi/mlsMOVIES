import { getText, isPublicHttp, USER_AGENT } from "../http";
import type { Lang, Provider, ProviderItem, ProviderStream } from "./types";

// lilystream.net : application web adossée à TMDB. Catalogue = /api/tmdb/list/trending?type=movie&page=N
// (JSON public, ids TMDB), recherche = /api/tmdb/search?q=. Les sources viennent de
// /api/sources/stream?tmdbId=&type=movie, un flux SSE dont l'évènement « sources » liste des liens directs
// (mp4 / hls, plus des embeds uqload) déjà résolus, sans jeton ni captcha. Films et séries ; les entrées « blocked »
// (hébergeur filtré par le site) sont ignorées.
const SITE = "https://lilystream.net";
const toItem = (r: Record<string, unknown>): ProviderItem | null => {
  const id = Number(r.tmdbId);
  const title = typeof r.title === "string" ? r.title.trim() : "";
  const tv = r.type === "tv";
  if (
    !Number.isInteger(id) ||
    id < 1 ||
    !title ||
    (r.type !== "movie" && !tv) ||
    r.unavailable === true
  )
    return null;
  const https = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : undefined);
  return {
    externalId: `${tv ? "tv" : "movie"}/${id}`,
    title,
    kind: tv ? (r.anime === true ? "anime" : "series") : "movie",
    year: Number(r.year) || undefined,
    tmdbId: id,
    image: https(r.poster),
    banner: https(r.backdrop),
    url: `${SITE}/#lecture/${tv ? "serie" : "film"}/${id}`,
  };
};

/** Liste TMDB (trending ou search) : tableau seul ou { results }. */
export function parseList(json: string): ProviderItem[] {
  try {
    const data = JSON.parse(json) as unknown;
    const rows = Array.isArray(data) ? data : ((data as { results?: unknown[] }).results ?? []);
    return rows
      .map((r) => toItem(r as Record<string, unknown>))
      .filter((i): i is ProviderItem => !!i);
  } catch {
    return [];
  }
}

export function parseId(externalId: string): { type: "movie" | "tv"; id: number } | null {
  const m = /^(movie|tv)\/(\d{1,9})$/.exec(externalId);
  return m ? { type: m[1] as "movie" | "tv", id: Number(m[2]) } : null;
}

/** /api/tmdb/tv/<id> : saisons (hors spéciaux) avec leur nombre d'épisodes. */
export function parseSeasons(
  json: string,
): { number: number; name: string; episodeCount: number }[] {
  try {
    const rows = (JSON.parse(json) as { seasons?: Record<string, unknown>[] }).seasons ?? [];
    return rows
      .map((s) => ({
        number: Number(s.number),
        name: typeof s.name === "string" ? s.name : "",
        episodeCount: Number(s.episodeCount) || 0,
      }))
      .filter(
        (s) => Number.isInteger(s.number) && s.number >= 1 && s.number <= 100 && s.episodeCount > 0,
      );
  } catch {
    return [];
  }
}

const langOf = (l: unknown): Lang => (/^vo/i.test(String(l ?? "")) ? "sub" : "dub");
const hostOf = (u: string) => new URL(u).hostname;

/** Dernier évènement « sources » d'un flux SSE (texte complet ou partiel) → flux directs. */
export function parseSources(sse: string, lang: Lang): ProviderStream[] {
  let rows: Record<string, unknown>[] = [];
  for (const block of sse.split(/\r?\n\r?\n/)) {
    if (!/^event:\s*sources/m.test(block)) continue;
    const data = /^data:\s*(.+)$/m.exec(block)?.[1];
    try {
      rows = JSON.parse(data ?? "[]") as Record<string, unknown>[];
    } catch {
      /* évènement coupé : on garde le précédent */
    }
  }
  const out: ProviderStream[] = [];
  for (const r of rows) {
    const url = typeof r.url === "string" ? r.url : "";
    const kind =
      r.type === "mp4" || r.type === "hls" ? r.type : r.type === "uqload" ? "iframe" : null;
    if (r.blocked === true || !kind || !/^https:\/\//.test(url) || !isPublicHttp(url)) continue;
    // Les liens « /px/ » de vidzy (proxy) répondent 502 (constaté sur plusieurs séries) : on les écarte.
    if (/\/px\//.test(url) && /(^|\.)vidzy\.org$/.test(hostOf(url))) continue;
    if (langOf(r.language) !== lang) continue;
    out.push({
      kind,
      url,
      host: hostOf(url),
      lang,
      ...(kind === "iframe" ? {} : { referer: SITE + "/" }),
    });
  }
  return out;
}

/** Lit le flux SSE jusqu'au premier évènement « sources » complet (le flux reste ouvert ensuite). */
async function readSources(
  type: "movie" | "tv",
  tmdbId: number,
  season?: number,
  episode?: number,
  timeoutMs = 20000,
): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let text = "";
  try {
    const res = await fetch(
      `${SITE}/api/sources/stream?tmdbId=${tmdbId}&type=${type}${type === "tv" ? `&season=${season}&episode=${episode}` : ""}`,
      {
        headers: { "User-Agent": USER_AGENT, Accept: "text/event-stream", Referer: SITE + "/" },
        signal: ctl.signal,
      },
    );
    if (!res.ok || !res.body) return "";
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
      if (/event:\s*sources[\s\S]*?\n\n/.test(text)) break;
    }
  } catch {
    /* délai ou réseau : on rend ce qui a été lu */
  } finally {
    clearTimeout(timer);
    ctl.abort();
  }
  return text;
}

export const lilystream: Provider = {
  id: "lilystream",
  name: "Lilystream",
  baseUrl: SITE + "/",
  enabled: true,

  async catalogue(p) {
    const n = Math.max(1, Math.floor(p));
    const [films, series] = await Promise.all(
      (["movie", "tv"] as const).map((t) =>
        getText(`${SITE}/api/tmdb/list/trending?type=${t}&page=${n}`, SITE + "/", 15000),
      ),
    );
    const items = [...parseList(films.text), ...parseList(series.text)];
    let total: number | undefined;
    try {
      total = Number((JSON.parse(films.text) as { totalPages?: number }).totalPages) || undefined;
    } catch {
      /* sans total */
    }
    return { items, hasMore: items.length > 0 && (total ? n < total : true), totalPages: total };
  },

  async search(query) {
    const q = query.trim().slice(0, 80);
    if (!q) return [];
    const res = await getText(
      `${SITE}/api/tmdb/search?q=${encodeURIComponent(q)}`,
      SITE + "/",
      15000,
    );
    return parseList(res.text);
  },

  async details(externalId) {
    const t = parseId(externalId);
    if (!t) throw new Error("Identifiant invalide");
    if (t.type === "movie")
      return { seasons: [{ base: "film", label: "Film", kind: "video", langs: ["sub", "dub"] }] };
    const res = await getText(`${SITE}/api/tmdb/tv/${t.id}`, SITE + "/", 15000);
    if (!res.text) throw new Error("Introuvable ou site indisponible");
    return {
      seasons: parseSeasons(res.text).map((s) => ({
        base: String(s.number),
        label: `Saison ${s.number}`,
        kind: "video" as const,
        langs: ["sub", "dub"],
      })),
    };
  },

  async episodeCount(externalId, seasonBase) {
    const t = parseId(externalId);
    if (!t) return 0;
    if (t.type === "movie") return seasonBase === "film" ? 1 : 0;
    if (!/^\d{1,3}$/.test(seasonBase)) return 0;
    const res = await getText(`${SITE}/api/tmdb/tv/${t.id}`, SITE + "/", 15000);
    return parseSeasons(res.text).find((s) => s.number === Number(seasonBase))?.episodeCount ?? 0;
  },

  async streams(externalId, seasonBase, episode, lang) {
    const t = parseId(externalId);
    if (!t || !Number.isInteger(episode) || episode < 1 || episode > 9999) return [];
    if (t.type === "movie")
      return seasonBase === "film" && episode === 1
        ? parseSources(await readSources("movie", t.id), lang)
        : [];
    if (!/^\d{1,3}$/.test(seasonBase)) return [];
    return parseSources(await readSources("tv", t.id, Number(seasonBase), episode), lang);
  },
};
