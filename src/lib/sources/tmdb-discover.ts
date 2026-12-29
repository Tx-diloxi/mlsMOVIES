import { cached } from "./cache";
import { fetchJina } from "./jina";
import { normTitle } from "./normalize";
import {
  cleanText as decode,
  getTmdbMeta,
  normalizeTmdbImage,
  tmdbApi,
  tmdbApiEnabled,
} from "./tmdb";
import { parseTmdbRef, type TmdbMedia } from "./tmdb-shared";

/**
 * Découverte TMDB : tendances du jour (films et séries), recherche de personnes,
 * et résolution d'un titre TMDB vers une fiche du catalogue des sources.
 */

export interface TmdbTrendItem {
  id: number;
  media: TmdbMedia;
  title: string;
  year?: number;
  poster?: string;
  backdrop?: string;
}

export interface TmdbPersonHit {
  id: number;
  name: string;
  photo?: string;
  department?: string;
  knownFor: { id: number; media: TmdbMedia; title: string }[];
}

/* ─────────── Tendances ─────────── */

/** Panneau « Tendances » du site TMDB (Markdown via r.jina.ai). Fonction pure. */
export function parseTrendingMarkdown(text: string): TmdbTrendItem[] {
  const out: TmdbTrendItem[] = [];
  const seen = new Set<string>();
  const lines = text.split("\n");
  let poster: string | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const img =
      /^\[!\[[^\]]*\]\((https?:\/\/[^)]+)\)\]\(https:\/\/www\.themoviedb\.org\/(?:movie|tv)\//.exec(
        line,
      );
    if (img) {
      poster = normalizeTmdbImage(img[1], "w342");
      continue;
    }
    const head = /^##\s+\[([^\]]+)\]\(https:\/\/www\.themoviedb\.org\/(movie|tv)\/(\d+)/.exec(line);
    if (!head) continue;
    const media: TmdbMedia = head[2] === "tv" ? "tv" : "movie";
    const id = Number(head[3]);
    const key = `${media}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let year: number | undefined;
    for (let k = i + 1; k < Math.min(lines.length, i + 4); k++) {
      const y = /\b(19|20)\d{2}\b/.exec(lines[k]);
      if (y && !/^\[/.test(lines[k].trim())) {
        year = Number(y[0]);
        break;
      }
    }
    out.push({ id, media, title: decode(head[1]), year, poster });
    poster = undefined;
  }
  return out;
}

interface ApiTrend {
  id?: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
}

async function trendingFromApi(): Promise<TmdbTrendItem[]> {
  // Films et séries en parallèle, puis dans l'ordre : films d'abord.
  const lists = await Promise.all(
    (["movie", "tv"] as const).map(async (media) => {
      const json = await tmdbApi<{ results?: ApiTrend[] }>(`/trending/${media}/day`, {
        language: "fr-FR",
      });
      return (json?.results ?? [])
        .filter((r) => r.id)
        .map((r) => {
          const date = media === "movie" ? r.release_date : r.first_air_date;
          return {
            id: r.id!,
            media,
            title: r.title ?? r.name ?? "",
            year: Number(date?.slice(0, 4)) || undefined,
            poster: normalizeTmdbImage(r.poster_path, "w342"),
            backdrop: normalizeTmdbImage(r.backdrop_path, "w1280"),
          };
        });
    }),
  );
  return lists.flat().filter((t) => t.title);
}

async function trendingFromWeb(): Promise<TmdbTrendItem[]> {
  // Le panneau « aujourd'hui » passe plus souvent le filtre anti-robot que « cette semaine ».
  for (const group of ["today", "this-week"]) {
    const res = await fetchJina(
      `https://www.themoviedb.org/remote/panel?panel=trending_scroller&group=${group}&language=fr-FR`,
      { format: "markdown", timeoutMs: 25_000, retries: 2 },
    ).catch(() => null);
    if (!res) continue;
    const list = parseTrendingMarkdown(res.text);
    if (list.length >= 5) return list;
  }
  return [];
}

/** Tendances du jour, films et séries mélangés dans l'ordre TMDB. */
export async function getTmdbTrending(): Promise<TmdbTrendItem[]> {
  return cached<TmdbTrendItem[]>(
    "tmdb:trending:day:2",
    (value) => (value.length ? 3 * 60 * 60_000 : 10 * 60_000),
    async () => {
      if (tmdbApiEnabled()) {
        const api = await trendingFromApi();
        if (api.length) return api;
      }
      return trendingFromWeb();
    },
  );
}

/* ─────────── Recherche de personnes ─────────── */

/** Résultats « Artistes » de la recherche TMDB (HTML via r.jina.ai). Fonction pure. */
export function parsePersonSearchHtml(html: string): TmdbPersonHit[] {
  const start = html.indexOf('id="person_results"');
  if (start < 0) return [];
  const body = html.slice(start);
  const out: TmdbPersonHit[] = [];
  const seen = new Set<number>();
  for (const block of body.split('<div class="item profile list_item">').slice(1)) {
    const link = /href="\/person\/(\d+)[^"]*"[^>]*title="([^"]+)"/.exec(block);
    if (!link) continue;
    const id = Number(link[1]);
    if (seen.has(id)) continue;
    seen.add(id);
    const img = /<img[^>]+src="([^"]+\/t\/p\/[^"]+)"/.exec(block)?.[1];
    const sub = /<p class="sub">([\s\S]*?)<\/p>/.exec(block)?.[1] ?? "";
    const department = /<span>([^<]+)<\/span>/.exec(sub)?.[1];
    const knownFor = [...sub.matchAll(/href="\/(movie|tv)\/(\d+)[^"]*"[^>]*title="([^"]+)"/g)].map(
      (m) => ({
        id: Number(m[2]),
        media: (m[1] === "tv" ? "tv" : "movie") as TmdbMedia,
        title: decode(m[3]),
      }),
    );
    out.push({
      id,
      name: decode(link[2]),
      photo: normalizeTmdbImage(img, "w185"),
      department: department ? decode(department) : undefined,
      knownFor,
    });
  }
  return out;
}

interface ApiPersonHit {
  id?: number;
  name?: string;
  profile_path?: string | null;
  known_for_department?: string;
  known_for?: { id?: number; media_type?: string; title?: string; name?: string }[];
}

const DEPARTMENTS: Record<string, string> = {
  Acting: "Interprétation",
  Directing: "Réalisation",
  Writing: "Scénario",
  Production: "Production",
};

export async function searchTmdbPeople(query: string): Promise<TmdbPersonHit[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 3) return [];
  return cached<TmdbPersonHit[]>(
    `tmdb:people2:${normTitle(q)}`,
    (value) => (value.length ? 24 * 60 * 60_000 : 10 * 60_000),
    async () => {
      if (tmdbApiEnabled()) {
        const json = await tmdbApi<{ results?: ApiPersonHit[] }>("/search/person", {
          query: q,
          language: "fr-FR",
        });
        const list = (json?.results ?? [])
          .filter((p) => p.id && p.name)
          .map((p) => ({
            id: p.id!,
            name: p.name!,
            photo: normalizeTmdbImage(p.profile_path, "w185"),
            department: p.known_for_department
              ? (DEPARTMENTS[p.known_for_department] ?? p.known_for_department)
              : undefined,
            knownFor: (p.known_for ?? [])
              .filter((k) => k.id && (k.media_type === "movie" || k.media_type === "tv"))
              .map((k) => ({
                id: k.id!,
                media: k.media_type as TmdbMedia,
                title: k.title ?? k.name ?? "",
              })),
          }));
        if (list.length) return list.slice(0, 12);
      }
      const res = await fetchJina(
        `https://www.themoviedb.org/search/person?query=${encodeURIComponent(q)}&language=fr-FR`,
        { format: "html", timeoutMs: 25_000, retries: 1 },
      ).catch(() => null);
      return res ? parsePersonSearchHtml(res.text).slice(0, 12) : [];
    },
  );
}

/* ─────────── Résolution d'un titre TMDB vers le catalogue ─────────── */

interface Candidate {
  id: string;
  title: string;
  year?: number;
  kind: string;
  tmdbId?: number;
}

/** Meilleur titre du catalogue pour un titre TMDB : même identifiant, sinon même titre et année. */
export function pickCatalogMatch(
  candidates: Candidate[],
  target: { id: number; media: TmdbMedia; titles: string[]; year?: number },
): string | null {
  const titles = new Set(target.titles.filter(Boolean).map(normTitle));
  let best: { id: string; score: number } | null = null;
  for (const c of candidates) {
    if (c.kind === "scan") continue;
    let score = 0;
    if (c.tmdbId === target.id) score += 100;
    if (titles.has(normTitle(c.title))) score += 50;
    if (target.year && c.year) {
      if (c.year === target.year) score += 20;
      else if (Math.abs(c.year - target.year) === 1) score += 8;
      else score -= 25;
    }
    const wantMovie = target.media === "movie";
    if ((c.kind === "movie") === wantMovie) score += 10;
    else score -= 30;
    if (score >= 60 && (!best || score > best.score)) best = { id: c.id, score };
  }
  return best?.id ?? null;
}

export async function resolveTmdbRef(ref: string, hintTitle?: string): Promise<string | null> {
  const parsed = parseTmdbRef(ref);
  if (!parsed) return null;
  return cached<string | null>(
    `tmdb:resolve:${ref}`,
    (value) => (value ? 24 * 60 * 60_000 : 20 * 60_000),
    async () => {
      const { searchAll } = await import("./aggregate");
      const search = (q: string) =>
        searchAll(q).then(
          (r) => r.items,
          () => [] as Candidate[],
        );
      // Le titre connu par le lien part en même temps que la fiche TMDB.
      const [meta, hinted] = await Promise.all([
        getTmdbMeta(parsed.media, parsed.id).catch(() => null),
        hintTitle ? search(hintTitle) : Promise.resolve([] as Candidate[]),
      ]);
      const titles = [meta?.title, meta?.originalTitle, hintTitle].filter((t): t is string =>
        Boolean(t),
      );
      const target = { ...parsed, titles, year: meta?.year };
      const candidates: Candidate[] = [...hinted];
      const hit = pickCatalogMatch(candidates, target);
      if (hit) return hit;
      for (const q of [...new Set(titles)].filter((t) => t !== hintTitle).slice(0, 2)) {
        candidates.push(...(await search(q)));
        const found = pickCatalogMatch(candidates, target);
        if (found) return found;
      }
      return null;
    },
  );
}
