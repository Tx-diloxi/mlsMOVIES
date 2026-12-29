import { cached } from "./cache";
import { fetchJina } from "./jina";
import { getTmdbMeta } from "./tmdb";
import {
  RATING_SOURCES,
  sortRatings,
  type ExternalRating,
  type RatingSource,
  type TmdbMedia,
} from "./tmdb-shared";

/**
 * Notes externes d'un titre : TMDB toujours ; Letterboxd lu sur sa page publique (films) ;
 * IMDb, Rotten Tomatoes, Metacritic et Trakt via MDBList quand MDBLIST_API_KEY est défini
 * (la même source que Lume et mlsTV).
 */

const TTL_DAY = 24 * 60 * 60_000;

/** Note Letterboxd, nombre de votes, page et identifiant IMDb, depuis le HTML public. */
export function parseLetterboxdHtml(html: string): {
  value?: number;
  votes?: number;
  url?: string;
  imdbId?: string;
} {
  const num = (re: RegExp) => {
    const m = re.exec(html);
    return m ? Number(m[1]) : undefined;
  };
  const value =
    num(/"ratingValue"\s*:\s*"?([0-9.]+)/) ?? num(/twitter:data2"\s+content="([0-9.]+) out of 5/);
  const votes = num(/"ratingCount"\s*:\s*"?([0-9]+)/);
  const url =
    /<link rel="canonical" href="(https:\/\/letterboxd\.com\/film\/[^"]+)"/.exec(html)?.[1] ??
    /"url"\s*:\s*"(https:\/\/letterboxd\.com\/film\/[^"]+)"/.exec(html)?.[1];
  const imdbId = /imdb\.com\/title\/(tt\d{5,10})/.exec(html)?.[1];
  return {
    value: value && value > 0 && value <= 5 ? value : undefined,
    votes,
    url,
    imdbId,
  };
}

interface MdbListEntry {
  source?: string;
  value?: number | null;
  votes?: number | null;
  url?: string | null;
}

/** Réponse MDBList → pastilles connues (les sources inconnues ou sans note sont écartées). */
export function mapMdbList(
  json: { ratings?: MdbListEntry[] } | null | undefined,
): ExternalRating[] {
  const out: ExternalRating[] = [];
  for (const e of json?.ratings ?? []) {
    const source = (e.source ?? "").toLowerCase() as RatingSource;
    if (!(source in RATING_SOURCES)) continue;
    if (typeof e.value !== "number" || !Number.isFinite(e.value) || e.value <= 0) continue;
    out.push({ source, value: e.value, votes: e.votes ?? undefined, url: e.url ?? undefined });
  }
  return sortRatings(out);
}

async function fromMdbList(media: TmdbMedia, id: number): Promise<ExternalRating[]> {
  const key = process.env.MDBLIST_API_KEY?.trim();
  if (!key) return [];
  const url = `https://api.mdblist.com/tmdb/${media === "tv" ? "show" : "movie"}/${id}?apikey=${encodeURIComponent(key)}`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    return mapMdbList((await res.json()) as { ratings?: MdbListEntry[] });
  } catch {
    return [];
  }
}

async function fromLetterboxd(id: number): Promise<ExternalRating | null> {
  const res = await fetchJina(`https://letterboxd.com/tmdb/${id}/`, {
    format: "html",
    timeoutMs: 25_000,
    retries: 1,
  }).catch(() => null);
  if (!res) return null;
  const lb = parseLetterboxdHtml(res.text);
  return lb.value ? { source: "letterboxd", value: lb.value, votes: lb.votes, url: lb.url } : null;
}

export async function getTitleRatings(media: TmdbMedia, id: number): Promise<ExternalRating[]> {
  if (!Number.isInteger(id) || id < 1) return [];
  return cached<ExternalRating[]>(
    `ratings:${media}:${id}`,
    (value) => (value.length > 1 ? TTL_DAY : 30 * 60_000),
    async () => {
      // Sans MDBList, la note Letterboxd est lue en même temps que la fiche TMDB.
      const mdbEnabled = Boolean(process.env.MDBLIST_API_KEY?.trim());
      const early = media === "movie" && !mdbEnabled ? fromLetterboxd(id) : null;
      const [meta, mdb] = await Promise.all([
        getTmdbMeta(media, id).catch(() => null),
        fromMdbList(media, id),
      ]);
      const list = [...mdb];
      if (meta?.rating && !list.some((r) => r.source === "tmdb")) {
        list.push({
          source: "tmdb",
          value: meta.rating * 10,
          votes: meta.voteCount,
          url: `https://www.themoviedb.org/${media}/${id}`,
        });
      }
      // Letterboxd ne recense que les films.
      if (media === "movie" && !list.some((r) => r.source === "letterboxd")) {
        const lb = await (early ?? fromLetterboxd(id));
        if (lb) list.push(lb);
      }
      return sortRatings(list);
    },
  );
}
