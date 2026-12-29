/** Types et classement TMDB sans dépendance serveur (utilisable côté client). */

export type TmdbMedia = "movie" | "tv";
export type TmdbVideoLang = "VF" | "VOST" | "VO" | "AUTRE";
export type TmdbVideoType =
  "Trailer" | "Teaser" | "Clip" | "Featurette" | "Behind the Scenes" | "Other";

export interface TmdbCast {
  /** Identifiant TMDB de la personne : ouvre sa page /person/$id. */
  id?: number;
  name: string;
  character?: string;
  profile?: string;
}

export interface TmdbCrew {
  name: string;
  job: string;
}

export interface TmdbVideo {
  key: string;
  title: string;
  lang: TmdbVideoLang;
  type: TmdbVideoType;
  site: string;
  official?: boolean;
}

export interface TmdbMeta {
  id: number;
  media: TmdbMedia;
  title?: string;
  originalTitle?: string;
  year?: number;
  overview?: string;
  tagline?: string;
  genres: string[];
  runtime?: number;
  rating?: number;
  voteCount?: number;
  certification?: string;
  poster?: string;
  backdrop?: string;
  logo?: string;
  cast: TmdbCast[];
  crew: TmdbCrew[];
  videos: TmdbVideo[];
  countries?: string[];
  originalLanguage?: string;
  status?: string;
}

export interface TmdbExtras {
  tmdbId: number | null;
  meta: TmdbMeta | null;
  logo: string | null;
}

export interface TmdbSearchResult {
  id: number;
  media: TmdbMedia;
  title: string;
  originalTitle?: string;
  year?: number;
  date?: string;
  overview?: string;
  poster?: string;
}

const TYPE_SCORE: Record<TmdbVideoType, number> = {
  Trailer: 1000,
  Teaser: 300,
  Clip: 120,
  Featurette: 60,
  "Behind the Scenes": 45,
  Other: 10,
};

const LANG_SCORE: Record<TmdbVideoLang, number> = {
  VF: 320,
  VOST: 220,
  AUTRE: 160,
  VO: 100,
};

export function videoScore(video: TmdbVideo): number {
  let score = TYPE_SCORE[video.type] + LANG_SCORE[video.lang];
  if (video.official) score += 25;
  if (/officiel/i.test(video.title)) score += 15;
  return score;
}

export function rankVideos(videos: TmdbVideo[]): TmdbVideo[] {
  return [...videos].sort((a, b) => videoScore(b) - videoScore(a));
}

/** Meilleure bande-annonce : VF d'abord, puis VOST, puis VO ; à défaut teaser / extrait. */
export function bestTrailer(videos: TmdbVideo[]): TmdbVideo | undefined {
  const ranked = rankVideos(videos);
  return ranked.find((v) => v.type === "Trailer") ?? ranked[0];
}

export interface TmdbPersonCredit {
  id: number;
  media: TmdbMedia;
  title: string;
  year?: number;
  /** Rôle joué ; « Self » (apparition en son nom) est filtré en amont. */
  role?: string;
  /** Rôle de voix (doublage, animation, narration). */
  voice: boolean;
  poster?: string;
  episodes?: number;
  /** Popularité (nombre de votes) pour classer « Connu pour ». */
  votes?: number;
}

export interface TmdbPerson {
  id: number;
  name: string;
  photo?: string;
  bio?: string;
  birthday?: string;
  deathday?: string;
  birthplace?: string;
  department?: string;
  credits: TmdbPersonCredit[];
}

/** Rôle de voix d'après le texte du rôle TMDB : « (voice) », « (voix) », « voice ». */
export function isVoiceRole(role: string | undefined): boolean {
  return !!role && /\((?:voice|voix)[^)]*\)|\bvoix\b|\bvoice\b/i.test(role);
}

/* ─────────── Notes externes (pastilles comme Lume et mlsTV) ─────────── */

export type RatingSource = "imdb" | "tomatoes" | "popcorn" | "metacritic" | "trakt" | "letterboxd" | "tmdb";

/** Nom affiché et barème de chaque source, dans l'ordre d'affichage (les plus connues d'abord). */
export const RATING_SOURCES: Record<RatingSource, { label: string; scale: number }> = {
  imdb: { label: "IMDb", scale: 10 },
  tomatoes: { label: "Rotten Tomatoes", scale: 100 },
  popcorn: { label: "Public RT", scale: 100 },
  metacritic: { label: "Metacritic", scale: 100 },
  trakt: { label: "Trakt", scale: 100 },
  letterboxd: { label: "Letterboxd", scale: 5 },
  tmdb: { label: "TMDB", scale: 100 },
};

export interface ExternalRating {
  source: RatingSource;
  /** Note sur le barème de la source (10, 5 ou 100). */
  value: number;
  votes?: number;
  url?: string;
}

const ORDER = Object.keys(RATING_SOURCES) as RatingSource[];

export function sortRatings(ratings: ExternalRating[]): ExternalRating[] {
  const seen = new Set<RatingSource>();
  return ratings
    .filter((r) => Number.isFinite(r.value) && r.value > 0 && !seen.has(r.source) && seen.add(r.source))
    .sort((a, b) => ORDER.indexOf(a.source) - ORDER.indexOf(b.source));
}

/** La note comme sa source l'écrit : « 7,6/10 », « 4,4/5 » ou « 85 % ». */
export function formatRating(r: ExternalRating): string {
  const scale = RATING_SOURCES[r.source].scale;
  if (scale === 100) return `${Math.round(r.value)} %`;
  return `${r.value.toFixed(1).replace(".", ",")}/${scale}`;
}

/** Verdict de la source, sur son propre barème : 75 % et plus = bon, 50 % et plus = mitigé. */
export function ratingTone(r: ExternalRating): "good" | "mixed" | "low" {
  const ratio = r.value / RATING_SOURCES[r.source].scale;
  return ratio >= 0.75 ? "good" : ratio >= 0.5 ? "mixed" : "low";
}

/* ─────────── Titres TMDB ouverts avant d'être retrouvés dans le catalogue ─────────── */

/** `tmdb:movie-123` : fiche à résoudre vers le catalogue des sources à l'ouverture. */
export function tmdbRef(media: TmdbMedia, id: number): string {
  return `tmdb:${media}-${id}`;
}

export function parseTmdbRef(id: string): { media: TmdbMedia; id: number } | null {
  const m = /^tmdb:(movie|tv)-(\d+)$/.exec(id);
  return m ? { media: m[1] as TmdbMedia, id: Number(m[2]) } : null;
}

export const isTmdbRef = (id: string) => id.startsWith("tmdb:");
