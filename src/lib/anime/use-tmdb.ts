import { useQuery } from "@tanstack/react-query";
import {
  fetchRatings,
  fetchTmdbExtras,
  fetchTmdbPerson,
  fetchTrending,
  searchPeople,
} from "./functions";
import {
  tmdbRef,
  type ExternalRating,
  type TmdbExtras,
  type TmdbMedia,
  type TmdbPerson,
} from "@/lib/sources/tmdb-shared";
import type { AnimeCard } from "./types";

/** Type TMDB d'un titre selon sa nature dans le catalogue. */
export function tmdbMediaFor(kind?: string): TmdbMedia {
  return kind === "movie" ? "movie" : "tv";
}

export interface TmdbExtrasQuery {
  tmdbId?: number;
  type?: TmdbMedia;
  title?: string;
  year?: number;
  /** Met la requête en pause (ex. diapositive inactive du carrousel). */
  enabled?: boolean;
}

/**
 * Métadonnées enrichies TMDB (casting, synopsis, vrai trailer VF, affiche) chargées
 * après le rendu. Le cache client et serveur garde les fiches 24 h.
 */
export function useTmdbExtras({
  tmdbId,
  type = "movie",
  title,
  year,
  enabled = true,
}: TmdbExtrasQuery) {
  const canQuery = Boolean(tmdbId || (title && title.trim().length > 1));
  return useQuery<TmdbExtras>({
    queryKey: ["tmdb-extras", type, tmdbId ?? null, title ?? "", year ?? null],
    queryFn: () =>
      fetchTmdbExtras({
        data: {
          tmdbId,
          type,
          title: title?.trim() || undefined,
          year,
        },
      }),
    enabled: enabled && canQuery,
    staleTime: 24 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: 0,
  });
}

/** Durée lisible : « 2h 45 » ou « 47 min ». */
export function runtimeLabel(minutes?: number): string {
  if (!minutes || minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h}h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
  return `${m} min`;
}

/** Note sur 10 arrondie à une décimale. */
export function ratingLabel(rating?: number): string {
  return rating && rating > 0 ? rating.toFixed(1) : "";
}

/** Biographie et filmographie d'une personne, chargées après le rendu. */
export function useTmdbPerson(id: number) {
  return useQuery<TmdbPerson | null>({
    queryKey: ["tmdb-person", id],
    queryFn: () => fetchTmdbPerson({ data: { id } }),
    enabled: Number.isInteger(id) && id > 0,
    staleTime: 24 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: 0,
  });
}

/** Notes externes (TMDB, Letterboxd, et IMDb / Rotten Tomatoes / Metacritic avec MDBList). */
export function useTitleRatings(tmdbId: number | null | undefined, type: TmdbMedia) {
  return useQuery<ExternalRating[]>({
    queryKey: ["ratings", type, tmdbId ?? null],
    queryFn: () => fetchRatings({ data: { tmdbId: tmdbId!, type } }),
    enabled: Boolean(tmdbId && tmdbId > 0),
    staleTime: 24 * 60 * 60_000,
    gcTime: 24 * 60 * 60_000,
    retry: 0,
  });
}

type TrendItems = Awaited<ReturnType<typeof fetchTrending>>;

/** Tendances → cartes. Fonction de module : React Query ne la relance pas à chaque rendu. */
function selectTrending(items: TrendItems): {
  movies: AnimeCard[];
  series: AnimeCard[];
  ids: number[];
} {
  const toCard = (t: TrendItems[number]): AnimeCard => ({
    slug: tmdbRef(t.media, t.id),
    title: t.title,
    image: t.poster ?? "",
    banner: t.backdrop ?? t.poster ?? "",
    source: "tmdb",
    year: t.year,
    kind: t.media === "movie" ? "movie" : "series",
    tmdbId: t.id,
    caption: t.year ? String(t.year) : undefined,
  });
  const withPoster = items.filter((t) => t.poster);
  return {
    movies: withPoster.filter((t) => t.media === "movie").map(toCard),
    series: withPoster.filter((t) => t.media === "tv").map(toCard),
    ids: items.map((t) => t.id),
  };
}

/** Tendances du jour TMDB (films et séries), en cartes prêtes à afficher. */
export function useTrending() {
  return useQuery({
    queryKey: ["tmdb-trending"],
    queryFn: () => fetchTrending(),
    staleTime: 60 * 60_000,
    retry: 0,
    select: selectTrending,
  });
}

/** Personnes TMDB pour une recherche (acteurs, réalisateurs). */
export function usePeopleSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["tmdb-people", q.toLowerCase()],
    queryFn: () => searchPeople({ data: { query: q } }),
    enabled: q.length >= 3,
    staleTime: 24 * 60 * 60_000,
    retry: 0,
  });
}
