import type { CatalogItem, Ref, SeasonInfo, StreamResult } from "@/lib/sources/aggregate";

/** Carte générique réutilisée par les composants : `slug` est l'identifiant composite du titre. */
export interface AnimeCard {
  slug: string;
  title: string;
  image: string;
  banner: string;
  /** Identifiant de la source principale. */
  source?: string;
  /** Sous-titre court sous le titre (ex. « 2024 · Film »). */
  caption?: string;
  /** Logo officiel du titre (typographie de l'affiche), quand TMDB en publie un. */
  logo?: string;
  year?: number;
  kind?: "movie" | "series" | "anime" | "scan";
  /** Identifiant TMDB quand la source le fournit (fiche, casting, bandes-annonces). */
  tmdbId?: number;
}

export interface Season extends SeasonInfo {
  kind: "video" | "scan";
}

export interface ScanChapter {
  number: number;
  pages: number;
}

export interface ScanBook {
  name: string;
  folder: string;
  chapters: ScanChapter[];
  pageUrlTemplate: string;
  provider: string;
}

export interface AnimeDetails extends AnimeCard {
  description: string;
  seasons: Season[];
  siblings: CatalogItem[];
  sources: Ref[];
}

export interface Episode {
  /** Identifiant stable, décodable par parseEpisodeId. */
  id: string;
  number: number;
  label: string;
  title: string;
  sub: boolean;
  dub: boolean;
}

export interface HomeSection {
  id: string;
  title: string;
  items: AnimeCard[];
}

export type Lang = "sub" | "dub";

export interface StreamSource {
  kind: "mp4" | "hls" | "iframe";
  /** mp4/hls : proxy du site ; iframe : page de l'hébergeur. */
  url: string;
  host: string;
  lang: Lang;
  referer?: string;
  provider?: string;
  providerName?: string;
  label?: string;
  proxyUrl?: string;
}

export type StreamWithMeta = StreamResult & { proxyUrl: string };

export interface CatalogueFilters {
  kind?: "movie" | "series" | "anime" | "scan";
  source?: string;
}

export type CatalogueType = "Film" | "Série" | "Anime" | "Scans" | "TV";
export type CatalogueSort = "pertinence" | "titre" | "recent";

export interface CataloguePage {
  items: AnimeCard[];
  page: number;
  hasMore: boolean;
}

export interface PlanningItem {
  slug: string;
  title: string;
  image: string;
  time: string;
  label: string;
  lang: Lang;
}

export interface PlanningDay {
  name: string;
  date: string;
  today: boolean;
  items: PlanningItem[];
}

/** Chaîne TV en direct (playlists M3U). */
export interface TvChannel {
  name: string;
  url: string;
  logo?: string;
  group?: string;
  tvgId?: string;
}

export type { CatalogItem, Ref, SeasonInfo, StreamResult };
